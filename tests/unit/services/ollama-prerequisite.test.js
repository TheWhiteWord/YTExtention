/**
 * Unit Tests: OllamaPrerequisiteChecker Service
 * 
 * Tests the prerequisite detection service for Ollama availability,
 * auto-reconnect logic, setup guidance, and status management.
 */

import { OllamaPrerequisiteChecker } from '../../../services/OllamaPrerequisiteChecker.js';
import { clearOllamaStatusCache } from '../../../services/OllamaStatusCache.js';

class OllamaPrerequisiteTestSuite {
  constructor() {
    this.tests = [];
    this.results = [];
    this.mockFetch = null;
    this.originalFetch = null;
  }

  /**
   * Setup mock fetch for testing
   */
  setupMockFetch(responseConfig) {
    this.originalFetch = global.fetch;
    
    this.mockFetch = async (url, options) => {
      // Simulate network delay
      await new Promise(resolve => setTimeout(resolve, 10));
      
      if (responseConfig.shouldTimeout) {
        throw new Error('AbortError: timeout');
      }
      
      if (responseConfig.shouldFail) {
        throw new Error('Failed to fetch');
      }
      
      return {
        ok: responseConfig.ok !== false,
        status: responseConfig.status || 200,
        statusText: responseConfig.statusText || 'OK',
        json: async () => responseConfig.data || { models: [] }
      };
    };
    
    global.fetch = this.mockFetch;
  }

  /**
   * Restore original fetch
   */
  restoreFetch() {
    if (this.originalFetch) {
      global.fetch = this.originalFetch;
    }
  }

  /**
   * Setup before each test
   */
  beforeEach() {
    clearOllamaStatusCache();
    this.restoreFetch();
  }

  /**
   * Teardown after each test
   */
  afterEach() {
    this.restoreFetch();
  }

  // ========== TEST CASES ==========

  async testConstructorDefaults() {
    const checker = new OllamaPrerequisiteChecker({ autoStart: false });
    
    const assertions = [
      { condition: checker.config.baseUrl === 'http://127.0.0.1:11434', message: 'Default base URL set' },
      { condition: checker.config.timeout === 3000, message: 'Default timeout 3000ms' },
      { condition: checker.config.retryAttempts === 3, message: 'Default retry attempts 3' },
      { condition: checker.config.reconnectEnabled === true, message: 'Reconnect enabled by default' },
      { condition: checker.config.reconnectBaseDelay === 5000, message: 'Base reconnect delay 5s' },
      { condition: checker.config.reconnectMaxDelay === 60000, message: 'Max reconnect delay 60s' },
      { condition: checker.state.status === 'unknown', message: 'Initial status unknown' },
      { condition: checker.state.connected === null, message: 'Initial connected state null' }
    ];
    
    return this.assert(assertions, 'Constructor initializes with correct defaults');
  }

  async testCheckAvailabilitySuccess() {
    this.setupMockFetch({
      ok: true,
      data: {
        models: [
          { name: 'qwen3:4B' },
          { name: 'qwen3:8B' }
        ]
      }
    });
    
    const checker = new OllamaPrerequisiteChecker({ autoStart: false });
    const available = await checker.checkAvailability();
    const status = checker.getStatus();
    
    const assertions = [
      { condition: available === true, message: 'checkAvailability returns true' },
      { condition: status.connected === true, message: 'Status shows connected' },
      { condition: status.status === 'connected', message: 'Status is "connected"' },
      { condition: status.models.length === 2, message: 'Models array populated' },
      { condition: status.hasCompatibleModels === true, message: 'Compatible models detected' },
      { condition: status.lastChecked !== null, message: 'Last checked timestamp set' },
      { condition: status.lastError === null, message: 'No error recorded' }
    ];
    
    return this.assert(assertions, 'Check availability succeeds with Ollama running');
  }

  async testCheckAvailabilityFailure() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectEnabled: false // Disable reconnect for cleaner test
    });
    const available = await checker.checkAvailability();
    const status = checker.getStatus();
    
    const assertions = [
      { condition: available === false, message: 'checkAvailability returns false' },
      { condition: status.connected === false, message: 'Status shows disconnected' },
      { condition: status.status === 'disconnected', message: 'Status is "disconnected"' },
      { condition: status.models.length === 0, message: 'Models array empty' },
      { condition: status.hasCompatibleModels === false, message: 'No compatible models' },
      { condition: status.lastError !== null, message: 'Error message recorded' },
      { condition: status.lastError.includes('Connection refused'), message: 'Error message informative' }
    ];
    
    return this.assert(assertions, 'Check availability fails when Ollama offline');
  }

  async testCheckAvailabilityTimeout() {
    this.setupMockFetch({
      shouldTimeout: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      timeout: 100 // Short timeout for test
    });
    
    const available = await checker.checkAvailability();
    const status = checker.getStatus();
    
    const assertions = [
      { condition: available === false, message: 'checkAvailability returns false on timeout' },
      { condition: status.connected === false, message: 'Status shows disconnected' },
      { condition: status.lastError.includes('timeout'), message: 'Error indicates timeout' }
    ];
    
    return this.assert(assertions, 'Check availability handles timeout gracefully');
  }

  async testIsAvailableSynchronous() {
    this.setupMockFetch({
      ok: true,
      data: { models: [{ name: 'qwen3:4B' }] }
    });
    
    const checker = new OllamaPrerequisiteChecker({ autoStart: false });
    
    // Before check
    const availableBefore = checker.isAvailable();
    
    // After successful check
    await checker.checkAvailability();
    const availableAfter = checker.isAvailable();
    
    const assertions = [
      { condition: availableBefore === false, message: 'Not available before check' },
      { condition: availableAfter === true, message: 'Available after successful check' }
    ];
    
    return this.assert(assertions, 'isAvailable() provides synchronous status');
  }

  async testNeedsSetup() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectEnabled: false
    });
    
    // Before check
    const needsSetupBefore = checker.needsSetup();
    
    // After failed check
    await checker.checkAvailability();
    
    // Wait a tick for state to settle
    await new Promise(resolve => setTimeout(resolve, 10));
    
    const needsSetupAfter = checker.needsSetup();
    const status = checker.getStatus();
    
    const assertions = [
      { condition: needsSetupBefore === false, message: 'Setup not needed before check (unknown state)' },
      { condition: status.status === 'disconnected', message: 'Status is disconnected after check' },
      { condition: needsSetupAfter === true, message: 'Setup needed after disconnected check' }
    ];
    
    return this.assert(assertions, 'needsSetup() detects when setup required');
  }

  async testEventListeners() {
    this.setupMockFetch({
      ok: true,
      data: { models: [{ name: 'qwen3:4B' }] }
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectEnabled: false
    });
    
    let statusChangedFired = false;
    let connectedFired = false;
    let eventData = null;
    
    checker.addEventListener('status-changed', (event) => {
      statusChangedFired = true;
      eventData = event.data;
    });
    
    checker.addEventListener('connected', (event) => {
      connectedFired = true;
    });
    
    await checker.checkAvailability();
    
    // Wait a tick for events to fire
    await new Promise(resolve => setTimeout(resolve, 10));
    
    const assertions = [
      { condition: statusChangedFired === true, message: 'status-changed event fired' },
      { condition: connectedFired === true, message: 'connected event fired' },
      { condition: eventData !== null, message: 'Event data provided' },
      { condition: eventData.connected === true, message: 'Event data shows connected' }
    ];
    
    return this.assert(assertions, 'Event listeners receive status updates');
  }

  async testAutoReconnectStart() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectEnabled: true,
      reconnectBaseDelay: 100 // Short delay for test
    });
    
    let reconnectingFired = false;
    checker.addEventListener('reconnecting', () => {
      reconnectingFired = true;
    });
    
    await checker.checkAvailability();
    
    // Wait briefly for reconnect to start
    await new Promise(resolve => setTimeout(resolve, 50));
    
    const status = checker.getStatus();
    
    const assertions = [
      { condition: reconnectingFired === true, message: 'Reconnecting event fired' },
      { condition: status.isReconnecting === true, message: 'Status shows reconnecting' },
      { condition: status.reconnectAttempt > 0, message: 'Reconnect attempt counter incremented' }
    ];
    
    checker.stopReconnect();
    
    return this.assert(assertions, 'Auto-reconnect starts after disconnection');
  }

  async testAutoReconnectExponentialBackoff() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectBaseDelay: 100,
      reconnectMaxDelay: 1000,
      reconnectEnabled: true
    });
    
    await checker.checkAvailability();
    
    // Wait for first reconnect attempt to start
    await new Promise(resolve => setTimeout(resolve, 120));
    const delayAfterFirst = checker.state.reconnectDelay;
    
    // Wait for second reconnect attempt
    await new Promise(resolve => setTimeout(resolve, 120));
    const delayAfterSecond = checker.state.reconnectDelay;
    
    const assertions = [
      { condition: delayAfterFirst > 100, message: 'Delay increased after first attempt' },
      { condition: delayAfterSecond > delayAfterFirst, message: 'Delay increases exponentially' },
      { condition: delayAfterSecond <= 1000, message: 'Delay capped at max delay' }
    ];
    
    checker.stopReconnect();
    checker.destroy();
    
    return this.assert(assertions, 'Reconnect uses exponential backoff');
  }

  async testAutoReconnectSuccess() {
    // Start with failure
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectBaseDelay: 50 // Very short for test
    });
    
    let reconnectedFired = false;
    checker.addEventListener('reconnected', () => {
      reconnectedFired = true;
    });
    
    await checker.checkAvailability();
    
    // Change mock to succeed
    this.setupMockFetch({
      ok: true,
      data: { models: [{ name: 'qwen3:4B' }] }
    });
    
    // Wait for reconnect to succeed
    await new Promise(resolve => setTimeout(resolve, 200));
    
    const status = checker.getStatus();
    
    const assertions = [
      { condition: reconnectedFired === true, message: 'Reconnected event fired' },
      { condition: status.connected === true, message: 'Status shows connected after reconnect' },
      { condition: status.isReconnecting === false, message: 'No longer reconnecting' },
      { condition: status.reconnectAttempt === 0, message: 'Reconnect counter reset' }
    ];
    
    return this.assert(assertions, 'Reconnect succeeds when Ollama comes online');
  }

  async testAutoReconnectMaxAttempts() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectBaseDelay: 20, // Very short for test
      reconnectMaxAttempts: 2
    });
    
    let reconnectFailedFired = false;
    checker.addEventListener('reconnect-failed', () => {
      reconnectFailedFired = true;
    });
    
    await checker.checkAvailability();
    
    // Wait for max attempts to be reached (2 attempts * 20ms + buffer)
    await new Promise(resolve => setTimeout(resolve, 200));
    
    const status = checker.getStatus();
    
    const assertions = [
      { condition: reconnectFailedFired === true, message: 'reconnect-failed event fired' },
      { condition: status.reconnectAttempt >= 2, message: 'Reached max attempts' }
    ];
    
    checker.destroy();
    
    return this.assert(assertions, 'Reconnect gives up after max attempts');
  }

  async testStopReconnect() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectBaseDelay: 100
    });
    
    await checker.checkAvailability();
    
    // Wait for reconnect to start
    await new Promise(resolve => setTimeout(resolve, 50));
    
    const wasReconnecting = checker.getStatus().isReconnecting;
    
    checker.stopReconnect();
    
    // Wait a tick for state to update
    await new Promise(resolve => setTimeout(resolve, 10));
    
    const nowReconnecting = checker.getStatus().isReconnecting;
    const hasTimeout = checker.state.reconnectTimeout !== null;
    
    const assertions = [
      { condition: wasReconnecting === true, message: 'Was reconnecting before stop' },
      { condition: nowReconnecting === false, message: 'Status shows not reconnecting' },
      { condition: hasTimeout === false, message: 'Timeout cleared' }
    ];
    
    checker.destroy();
    
    return this.assert(assertions, 'stopReconnect() cancels reconnection');
  }

  async testGetSetupInstructions() {
    const checker = new OllamaPrerequisiteChecker({ autoStart: false });
    const instructions = checker.getSetupInstructions();
    
    const assertions = [
      { condition: instructions.title !== undefined, message: 'Instructions have title' },
      { condition: instructions.description !== undefined, message: 'Instructions have description' },
      { condition: Array.isArray(instructions.steps), message: 'Steps is an array' },
      { condition: instructions.steps.length === 4, message: 'Four setup steps provided' },
      { condition: instructions.steps[0].number === 1, message: 'Steps numbered correctly' },
      { condition: instructions.steps[0].title.includes('Install'), message: 'First step is install' },
      { condition: Array.isArray(instructions.troubleshooting), message: 'Troubleshooting tips provided' },
      { condition: instructions.troubleshooting.length > 0, message: 'At least one troubleshooting tip' }
    ];
    
    return this.assert(assertions, 'Setup instructions provide comprehensive guidance');
  }

  async testCallbackIntegration() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    let statusChangeCallbackFired = false;
    let setupRequiredCallbackFired = false;
    let callbackData = null;
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectEnabled: false,
      onStatusChange: (data) => {
        statusChangeCallbackFired = true;
        callbackData = data;
      },
      onSetupRequired: (data) => {
        setupRequiredCallbackFired = true;
      }
    });
    
    await checker.checkAvailability();
    
    // Wait a tick for callbacks to fire
    await new Promise(resolve => setTimeout(resolve, 10));
    
    const assertions = [
      { condition: statusChangeCallbackFired === true, message: 'onStatusChange callback fired' },
      { condition: setupRequiredCallbackFired === true, message: 'onSetupRequired callback fired' },
      { condition: callbackData !== null, message: 'Callback received data' },
      { condition: callbackData.connected === false, message: 'Callback data shows disconnected' }
    ];
    
    return this.assert(assertions, 'Configuration callbacks invoked correctly');
  }

  async testModelCompatibilityDetection() {
    this.setupMockFetch({
      ok: true,
      data: {
        models: [
          { name: 'qwen3:4B' },
          { name: 'llama3:8B' },
          { name: 'unknown-model:1B' }
        ]
      }
    });
    
    const checker = new OllamaPrerequisiteChecker({ autoStart: false });
    await checker.checkAvailability();
    const status = checker.getStatus();
    
    const assertions = [
      { condition: status.models.length === 3, message: 'All models listed' },
      { condition: status.hasCompatibleModels === true, message: 'Compatible models detected (qwen3, llama3)' }
    ];
    
    return this.assert(assertions, 'Detects compatible models correctly');
  }

  async testNoCompatibleModels() {
    this.setupMockFetch({
      ok: true,
      data: {
        models: [
          { name: 'unknown-model-1:1B' },
          { name: 'unknown-model-2:2B' }
        ]
      }
    });
    
    const checker = new OllamaPrerequisiteChecker({ autoStart: false });
    await checker.checkAvailability();
    const status = checker.getStatus();
    
    const assertions = [
      { condition: status.models.length === 2, message: 'All models listed' },
      { condition: status.hasCompatibleModels === false, message: 'No compatible models detected' }
    ];
    
    return this.assert(assertions, 'Detects when no compatible models available');
  }

  async testCacheHydration() {
    // First checker writes to cache
    this.setupMockFetch({
      ok: true,
      data: { models: [{ name: 'qwen3:4B' }] }
    });
    
    const checker1 = new OllamaPrerequisiteChecker({ autoStart: false });
    await checker1.checkAvailability();
    
    // Second checker should hydrate from cache
    const checker2 = new OllamaPrerequisiteChecker({ autoStart: false });
    const status = checker2.getStatus();
    
    const assertions = [
      { condition: status.connected === true, message: 'Hydrated connected state from cache' },
      { condition: status.models.length === 1, message: 'Hydrated models from cache' }
    ];
    
    return this.assert(assertions, 'Hydrates state from cache on initialization');
  }

  async testRetryLogic() {
    let attemptCount = 0;
    
    this.originalFetch = global.fetch;
    global.fetch = async () => {
      attemptCount++;
      await new Promise(resolve => setTimeout(resolve, 10)); // Simulate delay
      if (attemptCount < 2) { // Fail first attempt, succeed on second
        throw new Error('Failed to fetch');
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ models: [{ name: 'qwen3:4B' }] })
      };
    };
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      retryAttempts: 3,
      reconnectEnabled: false
    });
    
    const available = await checker.checkAvailability();
    
    const assertions = [
      { condition: attemptCount === 2, message: 'Retried until success (2 attempts)' },
      { condition: available === true, message: 'Eventually succeeded after retry' }
    ];
    
    return this.assert(assertions, 'Retry logic attempts multiple times before failing');
  }

  async testDestroy() {
    this.setupMockFetch({
      shouldFail: true
    });
    
    const checker = new OllamaPrerequisiteChecker({ 
      autoStart: false,
      reconnectBaseDelay: 100
    });
    
    await checker.checkAvailability();
    
    // Wait for reconnect to start
    await new Promise(resolve => setTimeout(resolve, 50));
    
    const wasReconnecting = checker.getStatus().isReconnecting;
    
    checker.destroy();
    
    const assertions = [
      { condition: wasReconnecting === true, message: 'Was reconnecting before destroy' },
      { condition: checker.listeners.size === 0, message: 'All listeners removed' }
    ];
    
    return this.assert(assertions, 'destroy() cleans up resources');
  }

  // ========== TEST RUNNER ==========

  async runAllTests() {
    console.log('\n🧪 Running OllamaPrerequisiteChecker Tests...\n');
    
    const testMethods = [
      'testConstructorDefaults',
      'testCheckAvailabilitySuccess',
      'testCheckAvailabilityFailure',
      'testCheckAvailabilityTimeout',
      'testIsAvailableSynchronous',
      'testNeedsSetup',
      'testEventListeners',
      'testAutoReconnectStart',
      'testAutoReconnectExponentialBackoff',
      'testAutoReconnectSuccess',
      'testAutoReconnectMaxAttempts',
      'testStopReconnect',
      'testGetSetupInstructions',
      'testCallbackIntegration',
      'testModelCompatibilityDetection',
      'testNoCompatibleModels',
      'testCacheHydration',
      'testRetryLogic',
      'testDestroy'
    ];
    
    for (const methodName of testMethods) {
      this.beforeEach();
      
      try {
        const result = await this[methodName]();
        this.results.push(result);
      } catch (error) {
        this.results.push({
          testName: methodName,
          passed: false,
          message: `Test threw error: ${error.message}`
        });
      }
      
      this.afterEach();
    }
    
    return this.getSummary();
  }

  assert(assertions, testName) {
    const failed = assertions.filter(a => !a.condition);
    const passed = failed.length === 0;
    
    const status = passed ? '✅' : '❌';
    console.log(`${status} ${testName}`);
    
    if (!passed) {
      failed.forEach(f => console.log(`   ❌ ${f.message}`));
    }
    
    return {
      testName,
      passed,
      message: passed ? 'All assertions passed' : failed.map(f => f.message).join(', '),
      assertions: assertions.length,
      failed: failed.length
    };
  }

  getSummary() {
    const passed = this.results.filter(r => r.passed).length;
    const failed = this.results.filter(r => !r.passed).length;
    const total = this.results.length;
    const successRate = total > 0 ? passed / total : 0;
    
    console.log('\n📊 Test Summary:');
    console.log(`   Total: ${total}`);
    console.log(`   Passed: ${passed}`);
    console.log(`   Failed: ${failed}`);
    console.log(`   Success Rate: ${Math.round(successRate * 100)}%\n`);
    
    return {
      category: 'OllamaPrerequisiteChecker',
      total,
      passed,
      failed,
      successRate,
      duration: 0,
      results: this.results
    };
  }
}

// Export for test runner
export { OllamaPrerequisiteTestSuite };

// Allow direct execution
if (process.argv[1]?.endsWith('ollama-prerequisite.test.js')) {
  const suite = new OllamaPrerequisiteTestSuite();
  suite.runAllTests().then(summary => {
    process.exit(summary.failed > 0 ? 1 : 0);
  });
}
