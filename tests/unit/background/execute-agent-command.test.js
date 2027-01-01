// Unit test for the execute-agent-command background handler (design/018 agent
// action bar slice).
//
// Drives the REAL background.js message router (case 'execute-agent-command') on
// a bare Object.create(YouTubeCollectionsBackground.prototype) instance with a
// stubbed pipelineOrchestrator — the proven bare-instance pattern from
// tests/unit/background/execute-chat.test.js.
//
// Locks in the response envelope decided for the extension bridge: the case
// responds { success: true, result, data: { result } } — `result` for the legacy
// sidepanel consumer, `data.result` for the bridge's request() which reads
// record.data — and streams onProgress updates via chrome.runtime.sendMessage
// with { kind: 'agent-progress', payload: progress }.

import { YouTubeCollectionsBackground } from '../../../background.js';
import assert from 'node:assert';

class ExecuteAgentCommandTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Execute Agent Command Handler';

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). Only the dep the execute-agent-command case touches.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    this.receivedCommand = null;
    bg.pipelineOrchestrator = {
      executeAgent: async (command, onProgress) => {
        this.receivedCommand = command;
        onProgress({ message: 'Broad Retrieval', progress: 0 });
        onProgress({ message: 'Synthesis', progress: 0.5 });
        return {
          type: 'analysis',
          status: 'completed',
          result: { title: 'Analysis: transformers', content: 'Body', tags: ['ai'] },
        };
      },
    };
    this.bg = bg;

    // Capture the progress notifications the case emits via chrome.runtime.
    // Set AFTER the background.js import so the module-level `new
    // YouTubeCollectionsBackground()` still sees no chrome and skips wiring.
    this.sentMessages = [];
    globalThis.chrome = {
      runtime: {
        sendMessage: (message) => {
          this.sentMessages.push(message);
          return Promise.resolve();
        },
      },
    };

    // Drive the REAL message router, same shape as chrome.runtime.sendMessage.
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction.call(this);
      this.passed++;
      this.results.push({ testName, passed: true });
      console.log(`   ✅ ${testName}`);
    } catch (error) {
      this.failed++;
      this.results.push({ testName, passed: false, message: error.message });
      console.log(`   ❌ ${testName}: ${error.message}`);
    }
  }

  // (a) Success envelope: { success: true, result, data: { result } }.
  async testSuccessEnvelopeCarriesResultInBothPlaces() {
    const res = await this.send('execute-agent-command', {
      command: '/analyze entry-1 "How transformers work" --depth=standard',
      context: { items: [{ id: 'entry-1', type: 'video' }], messages: [] },
    });

    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(res.result.status, 'completed', 'result carries the agent status');
    assert.strictEqual(
      res.result.result.title,
      'Analysis: transformers',
      'result carries the nested analysis payload',
    );
    // The bridge reads record.data, so data.result must mirror result exactly.
    assert.ok(res.data && res.data.result, 'response wraps the result in data.result');
    assert.deepStrictEqual(res.data.result, res.result, 'data.result mirrors result');
  }

  // (b) Progress: onProgress updates are emitted as agent-progress messages.
  async testProgressUpdatesAreEmittedViaRuntimeSendMessage() {
    this.sentMessages.length = 0;

    const res = await this.send('execute-agent-command', {
      command: '/analyze entry-1 "T" --depth=quick',
      context: { items: [], messages: [] },
    });

    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    const progressMessages = this.sentMessages.filter(
      (message) => message?.kind === 'agent-progress',
    );
    assert.deepStrictEqual(
      progressMessages.map((message) => message.payload),
      [
        { message: 'Broad Retrieval', progress: 0 },
        { message: 'Synthesis', progress: 0.5 },
      ],
      'both progress updates were emitted in order',
    );
  }

  // (c) The payload command string reaches pipelineOrchestrator.executeAgent.
  async testCommandStringReachesTheOrchestrator() {
    const res = await this.send('execute-agent-command', {
      command: '/gaps "machine learning" --depth=deep',
      context: { items: [], messages: [] },
    });

    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(
      this.receivedCommand,
      '/gaps "machine learning" --depth=deep',
      'command string passed through unchanged',
    );
  }

  // (d) A failed agent result still responds success with the failure payload
  // (the orchestrator returns { status: 'failed', error } rather than throwing).
  async testFailedAgentResultPassesThroughTheEnvelope() {
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.pipelineOrchestrator = {
      executeAgent: async () => ({
        status: 'failed',
        error: { code: 'NO_VIDEOS_FOUND', message: 'No videos found.', recoverable: true },
      }),
    };

    const res = await new Promise((resolve) => {
      bg.handleMessage(
        { kind: 'execute-agent-command', payload: { command: '/analyze x "T" --depth=standard' } },
        {},
        resolve,
      );
    });

    assert.strictEqual(res.success, true, 'the router still answers the request');
    assert.strictEqual(res.result.status, 'failed', 'the failure status reaches the caller');
    assert.strictEqual(res.result.error.code, 'NO_VIDEOS_FOUND', 'the error code reaches the caller');
    assert.deepStrictEqual(res.data.result, res.result, 'data.result mirrors result');
  }

  // (e) Missing pipelineOrchestrator -> honest failure envelope from the router catch.
  async testMissingOrchestratorFailsHonestly() {
    const bare = Object.create(YouTubeCollectionsBackground.prototype);
    const res = await new Promise((resolve) => {
      bare.handleMessage(
        { kind: 'execute-agent-command', payload: { command: '/analyze x "T" --depth=standard' } },
        {},
        resolve,
      );
    });

    // The router's outer catch responds { error } without a success flag.
    assert.notStrictEqual(res.success, true, 'missing orchestrator must not succeed');
    assert.match(res.error, /PipelineOrchestrator not initialized/);
  }

  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    try {
      await this.runTest(
        'success envelope is { success:true, result, data:{ result } } with data.result mirroring result',
        this.testSuccessEnvelopeCarriesResultInBothPlaces,
      );
      await this.runTest(
        'onProgress updates are emitted as agent-progress runtime messages in order',
        this.testProgressUpdatesAreEmittedViaRuntimeSendMessage,
      );
      await this.runTest(
        'payload command string reaches pipelineOrchestrator.executeAgent unchanged',
        this.testCommandStringReachesTheOrchestrator,
      );
      await this.runTest(
        'a failed agent result passes through the same envelope',
        this.testFailedAgentResultPassesThroughTheEnvelope,
      );
      await this.runTest(
        'missing pipelineOrchestrator responds with an honest failure',
        this.testMissingOrchestratorFailsHonestly,
      );
    } finally {
      delete globalThis.chrome;
    }

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: this.category,
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed || 1),
      results: this.results,
    };
  }
}

// Self-executing runner: importing background.js alone does not call process.exit, so a bare
// `node <file>` run would hang with the event loop alive. This makes the test bounded.
if (import.meta.url === `file://${process.argv[1]}`) {
  new ExecuteAgentCommandTestSuite()
    .runAllTests()
    .then((summary) => {
      console.log(
        `\n📊 ${summary.passed}/${summary.total} passed (${Math.round(summary.successRate * 100)}%)`,
      );
      process.exit(summary.failed > 0 ? 1 : 0);
    })
    .catch((e) => {
      console.error('Test runner crashed:', e);
      process.exit(1);
    });
}

export { ExecuteAgentCommandTestSuite };
