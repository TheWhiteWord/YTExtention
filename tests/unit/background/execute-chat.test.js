// Unit test for the execute-chat background handler (design/018 live chat slice).
//
// Drives the REAL background.js message router (case 'execute-chat') on a bare
// Object.create(YouTubeCollectionsBackground.prototype) instance with a stubbed
// pipelineOrchestrator — the proven bare-instance pattern from
// tests/unit/background/studies-update.test.js.
//
// Locks in the response envelope decided for the extension bridge: the case
// responds { success: true, result, data: { result } } — `result` for the legacy
// sidepanel consumer, `data.result` for the bridge's request() which reads
// record.data — and streams onStream chunks via chrome.runtime.sendMessage with
// { kind: 'chat-stream-chunk', payload: { chunk } }.

import { YouTubeCollectionsBackground } from '../../../background.js';
import assert from 'node:assert';

class ExecuteChatTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Execute Chat Handler';

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). Only the dep the execute-chat case touches.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    this.receivedMessage = null;
    this.receivedContext = null;
    bg.pipelineOrchestrator = {
      executeChat: async (message, context, onStream) => {
        this.receivedMessage = message;
        this.receivedContext = context;
        onStream('Hello ');
        onStream('world');
        return {
          type: 'conversation',
          message: 'Hello world',
          cards: [{ title: 'Src', youtubeId: 'abc12345678' }],
        };
      },
    };
    this.bg = bg;

    // Capture the stream notifications the case emits via chrome.runtime.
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
    const res = await this.send('execute-chat', {
      message: 'What do my videos say?',
      context: { items: [{ id: 'X5pKRuzYG_Y', type: 'video' }], messages: [] },
    });

    assert.strictEqual(res.success, true, `execute-chat failed: ${res.error}`);
    assert.strictEqual(res.result.type, 'conversation', 'result carries the chat result type');
    assert.strictEqual(res.result.message, 'Hello world', 'result carries the chat message');
    assert.deepStrictEqual(
      res.result.cards,
      [{ title: 'Src', youtubeId: 'abc12345678' }],
      'result carries the source cards',
    );
    // The bridge reads record.data, so data.result must mirror result exactly.
    assert.ok(res.data && res.data.result, 'response wraps the result in data.result');
    assert.deepStrictEqual(res.data.result, res.result, 'data.result mirrors result');
  }

  // (b) Streaming: onStream chunks are emitted as chat-stream-chunk messages.
  async testStreamChunksAreEmittedViaRuntimeSendMessage() {
    this.sentMessages.length = 0;

    const res = await this.send('execute-chat', {
      message: 'Hello',
      context: { items: [], messages: [] },
    });

    assert.strictEqual(res.success, true, `execute-chat failed: ${res.error}`);
    const chunks = this.sentMessages
      .filter((message) => message?.kind === 'chat-stream-chunk')
      .map((message) => message.payload?.chunk);
    assert.deepStrictEqual(chunks, ['Hello ', 'world'], 'both stream chunks were emitted in order');
  }

  // (c) The payload message and context reach pipelineOrchestrator.executeChat.
  async testPayloadReachesTheOrchestrator() {
    const context = {
      items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
      messages: [{ role: 'user', content: 'Earlier question' }],
    };

    const res = await this.send('execute-chat', { message: 'Summarize this', context });

    assert.strictEqual(res.success, true, `execute-chat failed: ${res.error}`);
    assert.strictEqual(this.receivedMessage, 'Summarize this', 'message passed through');
    assert.deepStrictEqual(this.receivedContext, context, 'context passed through');
  }

  // (d) Missing pipelineOrchestrator -> honest failure envelope from the router catch.
  async testMissingOrchestratorFailsHonestly() {
    const bare = Object.create(YouTubeCollectionsBackground.prototype);
    const res = await new Promise((resolve) => {
      bare.handleMessage(
        { kind: 'execute-chat', payload: { message: 'Hi', context: { items: [], messages: [] } } },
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
        'onStream chunks are emitted as chat-stream-chunk runtime messages in order',
        this.testStreamChunksAreEmittedViaRuntimeSendMessage,
      );
      await this.runTest(
        'payload message and context reach pipelineOrchestrator.executeChat',
        this.testPayloadReachesTheOrchestrator,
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
  new ExecuteChatTestSuite()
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

export { ExecuteChatTestSuite };
