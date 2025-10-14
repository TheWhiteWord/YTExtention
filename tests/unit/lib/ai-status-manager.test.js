import { AIStatusManager } from '../../../lib/AIStatusManager.js';

class AIStatusManagerTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error?.message || 'Unknown error');
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed += 1;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed += 1;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  async testInstantiation() {
    const manager = new AIStatusManager({
      enableRuntimeBridge: false,
      enableDomBridge: false,
      autoCleanup: false
    });

    const snapshot = manager.getSnapshot();
    if (!snapshot || typeof snapshot !== 'object') {
      throw new Error('Snapshot not returned');
    }

    if (snapshot.summary.activeCount !== 0) {
      throw new Error('Expected zero active tasks on new instance');
    }

    if (snapshot.ollama.connected !== null) {
      throw new Error('Expected null connected state before updates');
    }

    manager.destroy();
  }

  async testProcessingLifecycle() {
    const manager = new AIStatusManager({
      enableRuntimeBridge: false,
      enableDomBridge: false,
      autoCleanup: false
    });

    manager.handleProcessingUpdate({
      processingId: 'test-processing',
      status: 'processing',
      progress: 0.5,
      currentTask: 'generateInsights',
      videoEntryId: 'video-001'
    });

    const state = manager.getProcessingState('test-processing');
    if (!state) {
      throw new Error('Processing state missing after update');
    }

    if (state.status !== 'processing') {
      throw new Error(`Expected status processing, received ${state.status}`);
    }

    if (state.progress !== 50) {
      throw new Error(`Expected progress 50, received ${state.progress}`);
    }

    if (!state.message || !state.message.includes('progress')) {
      throw new Error('Friendly progress message missing');
    }

    manager.handleProcessingUpdate({
      processingId: 'test-processing',
      status: 'complete',
      results: { summary: 'ok' }
    });

    const completedState = manager.getProcessingState('test-processing');
    if (completedState.status !== 'complete') {
      throw new Error('Completion status not recorded');
    }

    if (!completedState.completedAt) {
      throw new Error('Completion timestamp missing');
    }

    const snapshot = manager.getSnapshot();
    if (snapshot.summary.activeCount !== 0) {
      throw new Error('Active count should be zero after completion');
    }

    manager.destroy();
  }

  async testOllamaStatusTracking() {
    const manager = new AIStatusManager({
      enableRuntimeBridge: false,
      enableDomBridge: false,
      autoCleanup: false
    });

    manager.updateOllamaStatus({
      connected: true,
      latency: 120,
      models: ['qwen3:4b', 'qwen3:8b'],
      message: 'AI connected'
    });

    let snapshot = manager.getSnapshot();
    if (!snapshot.ollama.connected) {
      throw new Error('Ollama connection not registered');
    }

    if (snapshot.ollama.models.length !== 2) {
      throw new Error('Ollama models not tracked');
    }

    manager.updateOllamaStatus({
      connected: false,
      degraded: true,
      message: 'AI offline'
    });

    snapshot = manager.getSnapshot();
    if (snapshot.ollama.connected !== false) {
      throw new Error('Ollama disconnection not captured');
    }

    if (!snapshot.ollama.degraded) {
      throw new Error('Degraded state not flagged');
    }

    manager.destroy();
  }

  async testSubscriptionNotifications() {
    const manager = new AIStatusManager({
      enableRuntimeBridge: false,
      enableDomBridge: false,
      autoCleanup: false
    });

    let notificationCount = 0;
    let lastPayload = null;

    const unsubscribe = manager.subscribe(payload => {
      notificationCount += 1;
      lastPayload = payload;
    }, { immediate: true });

    if (notificationCount !== 1) {
      throw new Error('Expected immediate snapshot notification');
    }

    manager.handleProcessingUpdate({
      processingId: 'notify',
      status: 'processing',
      progress: 75
    });

    if (notificationCount < 2) {
      throw new Error('Update notification not delivered');
    }

    if (!lastPayload || lastPayload.processingId !== 'notify') {
      throw new Error('Payload missing processing identifier');
    }

    unsubscribe();

    manager.handleProcessingUpdate({
      processingId: 'notify',
      status: 'complete'
    });

    if (notificationCount !== 2) {
      throw new Error('Unsubscribe should stop further notifications');
    }

    manager.destroy();
  }

  async testSnapshotSynchronization() {
    const sourceManager = new AIStatusManager({
      enableRuntimeBridge: false,
      enableDomBridge: false,
      autoCleanup: false
    });

    sourceManager.handleProcessingUpdate({
      processingId: 'sync-123',
      status: 'processing',
      progress: 25,
      currentTask: 'prepareSummary',
      message: 'Preparing AI summary'
    });

    sourceManager.updateOllamaStatus({
      connected: true,
      latency: 42,
      models: ['qwen3:4B']
    });

    const snapshot = sourceManager.getSnapshot();

    const targetManager = new AIStatusManager({
      enableRuntimeBridge: false,
      enableDomBridge: false,
      autoCleanup: false
    });

    targetManager.applySnapshot(snapshot);

    const mirroredState = targetManager.getProcessingState('sync-123');
    if (!mirroredState || mirroredState.status !== 'processing') {
      throw new Error('Snapshot processing state not synchronized');
    }

    if (!targetManager.getSnapshot().ollama.connected) {
      throw new Error('Ollama status not synchronized via snapshot');
    }

    sourceManager.destroy();
    targetManager.destroy();
  }

  async runAllTests() {
    console.log('\n🧪 AI Status Manager Tests');
    console.log('='.repeat(50));

    await this.runTest('Instantiation produces empty snapshot', () => this.testInstantiation());
    await this.runTest('Processing lifecycle updates state', () => this.testProcessingLifecycle());
    await this.runTest('Ollama status tracking stays in sync', () => this.testOllamaStatusTracking());
    await this.runTest('Subscribers receive status updates', () => this.testSubscriptionNotifications());
    await this.runTest('Snapshots synchronize state between managers', () => this.testSnapshotSynchronization());

    const duration = Math.round((Date.now() - this.startTime) / 1000);
    const total = this.results.length;
    const successRate = total > 0 ? this.passed / total : 1;

    return {
      category: 'AI Status Manager Tests',
      total,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate,
      results: this.results
    };
  }
}

export { AIStatusManagerTestSuite };