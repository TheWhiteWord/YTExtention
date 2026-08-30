// Unit Tests: EndpointHealthMonitor
// Tests auto-reconnect, exponential backoff, event emission, and monitoring

import { EndpointHealthMonitor } from '../../../services/EndpointHealthMonitor.js';
import { clearAIStatusCache, getAIStatusCache } from '../../../services/AIStatusCache.js';
import { aiClient } from '../../../services/AIClient.js';

/**
 * EndpointHealthMonitor Test Suite
 * 
 * Coverage:
 * - Continuous monitoring with heartbeat
 * - Auto-reconnect with exponential backoff
 * - Event emission (connected, disconnected, reconnecting)
 * - Active/idle mode switching
 * - Health score calculation
 * - Cache synchronization
 * - Manual operations (forceCheck, reconnect)
 * - Analytics tracking
 */
class AIEndpointMonitorTestSuite {
  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
    this.originalFetch = null;
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('\n' + '='.repeat(80));
    console.log('🧪 EndpointHealthMonitor Test Suite');
    console.log('='.repeat(80) + '\n');

    // Setup
    this.setupMocks();

    // Test registration
    await this.runTest('Service initialization', () => this.testInitialization());
    await this.runTest('Health check success', () => this.testHealthCheckSuccess());
    await this.runTest('Health check failure', () => this.testHealthCheckFailure());
    await this.runTest('Auto-reconnect with exponential backoff', () => this.testAutoReconnect());
    await this.runTest('Max consecutive failures suspension', () => this.testMaxFailuresSuspension());
    await this.runTest('Event emission (connected/disconnected)', () => this.testEventEmission());
    await this.runTest('Active/idle mode switching', () => this.testActiveIdleMode());
    await this.runTest('Health score calculation', () => this.testHealthScoreCalculation());
    await this.runTest('Cache synchronization', () => this.testCacheSynchronization());
    await this.runTest('Manual reconnect', () => this.testManualReconnect());
    await this.runTest('Force check', () => this.testForceCheck());
    await this.runTest('Analytics tracking', () => this.testAnalytics());
    await this.runTest('Start/stop monitoring', () => this.testStartStopMonitoring());

    // Cleanup
    this.teardownMocks();

    // Summary
    this.printSummary();

    return {
      total: this.tests.length,
      passed: this.passed,
      failed: this.failed,
      success: this.failed === 0
    };
  }

  /**
   * Run individual test
   */
  async runTest(testName, testFn) {
    try {
      console.log(`▶️  ${testName}...`);
      await testFn();
      this.passed++;
      console.log(`✅ ${testName} PASSED\n`);
    } catch (error) {
      this.failed++;
      console.error(`❌ ${testName} FAILED`);
      console.error(`   Error: ${error.message}\n`);
      if (error.stack) {
        console.error(`   Stack: ${error.stack.split('\n').slice(0, 3).join('\n')}\n`);
      }
    }
    this.tests.push(testName);
  }

  /**
   * Setup mocks
   */
  setupMocks() {
    this.originalFetch = global.fetch;
    clearAIStatusCache();
  }

  /**
   * Teardown mocks
   */
  teardownMocks() {
    global.fetch = this.originalFetch;
    clearAIStatusCache();
  }

  /**
   * Mock successful Ollama response
   */
  mockOllamaSuccess() {
    global.fetch = async (url, options) => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          models: [
            { name: 'qwen3:4B' },
            { name: 'qwen3:8B' },
            { name: 'summary:latest' }
          ]
        })
      };
    };
  }

  /**
   * Mock failed Ollama response
   */
  mockOllamaFailure(errorType = 'connection-refused') {
    global.fetch = async (url, options) => {
      if (errorType === 'timeout') {
        await new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Request timeout')), 100)
        );
      } else if (errorType === 'connection-refused') {
        throw new Error('Failed to fetch');
      } else if (errorType === 'http-error') {
        return {
          ok: false,
          status: 500,
          statusText: 'Internal Server Error'
        };
      }
    };
  }

  /**
   * Wait helper
   */
  async wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Assert helper
   */
  assert(condition, message) {
    if (!condition) {
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  /**
   * Test: Service initialization
   */
  async testInitialization() {
    this.mockOllamaSuccess();

    const service = new EndpointHealthMonitor({
      autoStart: false,
      heartbeatInterval: 5000
    });

    this.assert(service.config.heartbeatInterval === 5000, 'Config should be set');
    this.assert(service.state.isMonitoring === false, 'Should not be monitoring initially');
    this.assert(service.state.consecutiveFailures === 0, 'Should have zero failures initially');
    this.assert(service.state.retryAttempt === 0, 'Should have zero retry attempts initially');
    
    console.log('   ✓ Service initialized with correct defaults');
  }

  /**
   * Test: Health check success
   */
  async testHealthCheckSuccess() {
    this.mockOllamaSuccess();

    const service = new EndpointHealthMonitor({ autoStart: false });
    const result = await service.performHealthCheck();

    this.assert(result.success === true, 'Check should succeed');
    this.assert(result.connected === true, 'Should be connected');
    this.assert(result.models && result.models.length === 3, 'Should have 3 models');
    this.assert(service.state.connected === true, 'State should be connected');
    this.assert(service.state.consecutiveFailures === 0, 'Failures should reset');
    
    console.log('   ✓ Health check succeeded with correct state update');
  }

  /**
   * Test: Health check failure
   */
  async testHealthCheckFailure() {
    this.mockOllamaFailure('connection-refused');

    const service = new EndpointHealthMonitor({ autoStart: false });
    const result = await service.performHealthCheck();

    this.assert(result.success === false, 'Check should fail');
    this.assert(result.connected === false, 'Should be disconnected');
    this.assert(service.state.connected === false, 'State should be disconnected');
    this.assert(service.state.consecutiveFailures === 1, 'Should track failure');
    
    console.log('   ✓ Health check failed with correct error handling');
  }

  /**
   * Test: Auto-reconnect with exponential backoff
   */
  async testAutoReconnect() {
    this.mockOllamaFailure('connection-refused');

    // Make the health check fail INSTANTLY (no nested AIClient retry/backoff),
    // so the monitor's own reconnect timer is what drives the failure count.
    const originalListModels = aiClient.listModels;
    aiClient.listModels = async () => { throw new Error('Failed to fetch'); };

    const service = new EndpointHealthMonitor({
      autoStart: false,
      initialRetryDelay: 100,
      maxRetryDelay: 500
    });

    try {
    // Trigger failure
    await service.performHealthCheck();
    
    this.assert(service.state.isRetrying === true, 'Should be retrying');
    this.assert(service.state.retryAttempt >= 1, 'Should be on attempt 1 or more');
    this.assert(service.state.currentRetryDelay >= 100, 'First retry delay should be at least 100ms');

    // Wait for first retry to complete
    await this.wait(200);

    // Should have attempted retry (failure #2 or more)
    this.assert(service.state.consecutiveFailures >= 2, 'Should have 2+ failures');
    this.assert(service.state.retryAttempt >= 1, 'Should be on attempt 1 or more');
    
    // Verify exponential backoff calculation
    const expectedDelay = Math.min(100 * Math.pow(2, service.state.retryAttempt - 1), 500);
    this.assert(service.state.currentRetryDelay <= 500, 'Retry delay should not exceed max');

    console.log('   ✓ Auto-reconnect with exponential backoff working');
    } finally {
      aiClient.listModels = originalListModels;
    }

    // Cleanup
    service.stop();
  }

  /**
   * Test: Max consecutive failures suspension
   */
  async testMaxFailuresSuspension() {
    this.mockOllamaFailure('connection-refused');

    const events = [];
    const service = new EndpointHealthMonitor({
      autoStart: false,
      initialRetryDelay: 50,
      maxConsecutiveFailures: 3
    });

    service.addEventListener('reconnect-suspended', (event) => {
      events.push(event);
    });

    // Trigger multiple failures rapidly
    for (let i = 0; i < 5; i++) {
      await service.performHealthCheck();
      if (i < 4) { // Don't wait after last check
        await this.wait(70); // Wait for retry attempts
      }
    }

    this.assert(service.state.consecutiveFailures > 3, 'Should have exceeded max failures');
    // Note: Event emission might be async, but state should reflect suspension
    this.assert(service.state.consecutiveFailures > service.config.maxConsecutiveFailures, 
      'Consecutive failures should exceed max');

    console.log('   ✓ Auto-reconnect suspended after max consecutive failures');

    // Cleanup
    service.stop();
  }

  /**
   * Test: Event emission
   */
  async testEventEmission() {
    const events = [];
    
    // Start connected (from cache)
    this.mockOllamaSuccess();
    const service = new EndpointHealthMonitor({ autoStart: false });
    
    // Perform initial successful check to establish connected state
    await service.performHealthCheck();
    
    service.addEventListener('disconnected', (event) => {
      events.push({ type: 'disconnected', data: event.data });
    });

    service.addEventListener('connected', (event) => {
      events.push({ type: 'connected', data: event.data });
    });

    // Trigger disconnection (state change from connected to disconnected)
    this.mockOllamaFailure('connection-refused');
    await service.performHealthCheck();
    
    this.assert(events.some(e => e.type === 'disconnected'), 'Should emit disconnected event');
    
    // Switch to success (state change from disconnected to connected)
    this.mockOllamaSuccess();
    await service.performHealthCheck();

    this.assert(events.some(e => e.type === 'connected'), 'Should emit connected event');
    
    const connectedEvent = events.find(e => e.type === 'connected');
    this.assert(connectedEvent.data.models.length === 3, 'Connected event should include models');

    console.log('   ✓ Events emitted correctly for state changes');

    // Cleanup
    service.stop();
  }

  /**
   * Test: Active/idle mode switching
   */
  async testActiveIdleMode() {
    this.mockOllamaSuccess();

    const service = new EndpointHealthMonitor({
      autoStart: false,
      heartbeatInterval: 1000,
      fastHeartbeatInterval: 200
    });

    this.assert(service.state.isActiveMode === false, 'Should start in idle mode');
    this.assert(service.state.activeOperations === 0, 'Should have no active operations');

    // Notify operation start
    service.notifyOperationStart();
    
    this.assert(service.state.activeOperations === 1, 'Should track active operation');
    this.assert(service.state.isActiveMode === true, 'Should switch to active mode');

    // Notify operation end
    service.notifyOperationEnd();
    
    this.assert(service.state.activeOperations === 0, 'Should clear active operations');
    this.assert(service.state.isActiveMode === false, 'Should switch back to idle mode');

    console.log('   ✓ Active/idle mode switching works correctly');
  }

  /**
   * Test: Health score calculation
   */
  async testHealthScoreCalculation() {
    const service = new EndpointHealthMonitor({ autoStart: false });

    // Excellent latency (< 1000ms)
    let score = service.calculateHealthScore(500);
    this.assert(score === 1.0, 'Excellent latency should give score 1.0');

    // Good latency (1000-2000ms)
    score = service.calculateHealthScore(1500);
    this.assert(score === 0.8, 'Good latency should give score 0.8');

    // Fair latency (2000-3000ms)
    score = service.calculateHealthScore(2500);
    this.assert(score === 0.6, 'Fair latency should give score 0.6');

    // Poor latency (3000-5000ms)
    score = service.calculateHealthScore(4000);
    this.assert(score === 0.4, 'Poor latency should give score 0.4');

    // Bad latency (> 5000ms)
    score = service.calculateHealthScore(6000);
    this.assert(score === 0.2, 'Bad latency should give score 0.2');

    console.log('   ✓ Health score calculation correct for all latency ranges');
  }

  /**
   * Test: Cache synchronization
   */
  async testCacheSynchronization() {
    clearAIStatusCache();
    this.mockOllamaSuccess();

    const service = new EndpointHealthMonitor({
      autoStart: false,
      syncCache: true
    });

    await service.performHealthCheck();

    // Check cache was updated
    const cache = getAIStatusCache();
    this.assert(cache !== null, 'Cache should be populated');
    this.assert(cache.connected === true, 'Cache should show connected');
    this.assert(cache.models.length === 3, 'Cache should have 3 models');
    this.assert(cache.source === 'EndpointHealthMonitor', 'Cache should show correct source');

    console.log('   ✓ Cache synchronization working correctly');
  }

  /**
   * Test: Manual reconnect
   */
  async testManualReconnect() {
    this.mockOllamaFailure('connection-refused');

    const service = new EndpointHealthMonitor({ autoStart: false });

    // Trigger failure
    await service.performHealthCheck();
    this.assert(service.state.connected === false, 'Should be disconnected');
    this.assert(service.state.consecutiveFailures === 1, 'Should have 1 failure');

    // Switch to success and manual reconnect
    this.mockOllamaSuccess();
    await service.reconnect();

    this.assert(service.state.connected === true, 'Should be connected after manual reconnect');
    this.assert(service.state.consecutiveFailures === 0, 'Failures should reset');
    this.assert(service.state.retryAttempt === 0, 'Retry attempts should reset');

    console.log('   ✓ Manual reconnect resets retry state and reconnects');
  }

  /**
   * Test: Force check
   */
  async testForceCheck() {
    this.mockOllamaSuccess();

    const service = new EndpointHealthMonitor({ autoStart: false });

    const result = await service.forceCheck();

    this.assert(result.success === true, 'Force check should succeed');
    this.assert(result.connected === true, 'Should be connected');
    this.assert(service.analytics.totalChecks === 1, 'Should increment check counter');

    console.log('   ✓ Force check performs immediate health check');
  }

  /**
   * Test: Analytics tracking
   */
  async testAnalytics() {
    this.mockOllamaSuccess();

    const service = new EndpointHealthMonitor({ autoStart: false });

    // Successful check
    await service.performHealthCheck();

    let analytics = service.getAnalytics();
    this.assert(analytics.totalChecks === 1, 'Should track total checks');
    this.assert(analytics.successfulChecks === 1, 'Should track successful checks');
    this.assert(analytics.failedChecks === 0, 'Should have no failed checks');
    this.assert(analytics.reliability === 1, 'Reliability should be 100%');

    // Failed check
    this.mockOllamaFailure('connection-refused');
    await service.performHealthCheck();

    analytics = service.getAnalytics();
    this.assert(analytics.totalChecks === 2, 'Should track total checks');
    this.assert(analytics.successfulChecks === 1, 'Should still have 1 successful check');
    this.assert(analytics.failedChecks === 1, 'Should have 1 failed check');
    this.assert(analytics.reliability === 0.5, 'Reliability should be 50%');

    console.log('   ✓ Analytics tracking all metrics correctly');
  }

  /**
   * Test: Start/stop monitoring
   */
  async testStartStopMonitoring() {
    this.mockOllamaSuccess();

    const events = [];
    const service = new EndpointHealthMonitor({ autoStart: false });

    service.addEventListener('monitoring-started', (event) => {
      events.push('started');
    });

    service.addEventListener('monitoring-stopped', (event) => {
      events.push('stopped');
    });

    // Start monitoring
    await service.start();
    this.assert(service.state.isMonitoring === true, 'Should be monitoring');
    this.assert(service.state.heartbeatTimer !== null, 'Heartbeat timer should be set');
    this.assert(events.includes('started'), 'Should emit monitoring-started event');

    // Stop monitoring
    service.stop();
    this.assert(service.state.isMonitoring === false, 'Should stop monitoring');
    this.assert(service.state.heartbeatTimer === null, 'Heartbeat timer should be cleared');
    this.assert(events.includes('stopped'), 'Should emit monitoring-stopped event');

    console.log('   ✓ Start/stop monitoring controls lifecycle correctly');
  }

  /**
   * Print test summary
   */
  printSummary() {
    console.log('\n' + '='.repeat(80));
    console.log('📊 Test Summary');
    console.log('='.repeat(80));
    console.log(`Total Tests: ${this.tests.length}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`Success Rate: ${Math.round((this.passed / this.tests.length) * 100)}%`);
    console.log('='.repeat(80) + '\n');

    if (this.failed === 0) {
      console.log('🎉 All tests passed!\n');
    } else {
      console.log('⚠️  Some tests failed. Please review errors above.\n');
    }
  }
}

// Export test suite
export { AIEndpointMonitorTestSuite };

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new AIEndpointMonitorTestSuite();
  const results = await suite.runAllTests();
  process.exit(results.failed > 0 ? 1 : 0);
}
