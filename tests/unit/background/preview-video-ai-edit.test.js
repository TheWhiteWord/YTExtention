// Unit test for the preview-video-ai-edit background handler (design/018 unsaved-video preview).
//
// Drives the REAL background.js message router (case 'preview-video-ai-edit') on a bare
// Object.create(YouTubeCollectionsBackground.prototype) instance with a stubbed aiClient —
// the proven bare-instance pattern from tests/unit/background/preview-study-ai-edit.test.js.
//
// Locks in the contract decided for the unsaved-video preview's 'AI edit' action: the
// CURRENT draft summary markdown is revised in place per the user's instruction and returned
// as { success: true, data: { content } } — candidate only, NEVER persisted (videoRepo is
// wired as a throwing proxy below; any touch would fail the success case).

import { YouTubeCollectionsBackground } from '../../../background.js';
import assert from 'node:assert';

class PreviewVideoAiEditTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Preview Video AI Edit Handler';

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). Only the deps the preview-video-ai-edit case touches.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.resolveModel = async () => 'test-model'; // injectable model resolution
    bg.summarizer = { model: null };
    this.capturedPrompt = null;
    this.capturedModel = null;
    this.capturedOptions = null;
    this.aiBehavior = async () => ({ content: 'REVISED' });
    bg.aiClient = {
      generate: async (model, prompt, options) => {
        this.capturedModel = model;
        this.capturedPrompt = prompt;
        this.capturedOptions = options;
        return this.aiBehavior(model, prompt, options);
      },
    };
    // Candidate-only guarantee: any repository touch throws. The success case
    // asserting success:true therefore proves videoRepo is never called.
    bg.videoRepo = new Proxy(
      {},
      {
        get: () => {
          throw new Error('videoRepo must not be touched by preview-video-ai-edit');
        },
      },
    );
    this.bg = bg;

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

  // (a) Success: bridge envelope { success:true, data:{ content } }, prompt carries
  // both the original content and the instruction, and videoRepo is never touched
  // (it is a throwing proxy — success:true proves it stayed untouched).
  async testSuccessRevisesDraftWithoutPersisting() {
    const content = '# Summary\n\nOriginal draft summary markdown.';
    const instruction = 'Make the intro punchier';

    const res = await this.send('preview-video-ai-edit', { content, instruction });

    assert.strictEqual(res.success, true, `preview-video-ai-edit failed: ${res.error}`);
    assert.deepStrictEqual(
      res.data,
      { content: 'REVISED' },
      'response wraps the revised markdown in data.content',
    );
    assert.ok(
      this.capturedPrompt.includes(content),
      'prompt includes the original summary content',
    );
    assert.ok(
      this.capturedPrompt.includes(instruction),
      'prompt includes the user instruction',
    );
    assert.strictEqual(this.capturedModel, 'test-model', 'resolved model passed to aiClient');
    assert.deepStrictEqual(
      this.capturedOptions,
      { maxTokens: 8000 },
      'generate called with the 8000 maxTokens budget',
    );
    assert.strictEqual(
      this.bg.summarizer.model,
      'test-model',
      'resolved model set on the summarizer (same path as preview regenerate)',
    );
  }

  // (b) Missing content -> honest failure envelope.
  async testMissingContentFails() {
    const res = await this.send('preview-video-ai-edit', {
      instruction: 'Make it punchier',
    });

    assert.strictEqual(res.success, false, 'missing content must not succeed');
    assert.strictEqual(res.error, 'Missing content/instruction for preview-video-ai-edit');
  }

  // (c) Missing/blank instruction -> honest failure envelope.
  async testMissingOrBlankInstructionFails() {
    const missing = await this.send('preview-video-ai-edit', { content: '# Summary' });
    assert.strictEqual(missing.success, false, 'missing instruction must not succeed');
    assert.strictEqual(
      missing.error,
      'Missing content/instruction for preview-video-ai-edit',
    );

    const blank = await this.send('preview-video-ai-edit', {
      content: '# Summary',
      instruction: '   ',
    });
    assert.strictEqual(blank.success, false, 'blank instruction must not succeed');
    assert.strictEqual(blank.error, 'Missing content/instruction for preview-video-ai-edit');
  }

  // (d) aiClient.generate throws -> failure envelope carries the message.
  async testAiClientFailureSurfacesMessage() {
    this.aiBehavior = async () => {
      throw new Error('endpoint unreachable');
    };

    const res = await this.send('preview-video-ai-edit', {
      content: '# Summary',
      instruction: 'Shorten it',
    });

    assert.strictEqual(res.success, false, 'AI failure must not succeed');
    assert.strictEqual(res.error, 'endpoint unreachable', 'error message passes through');
  }

  // (e) Empty/whitespace LLM output -> 'empty revision' failure envelope.
  async testEmptyLlmOutputFails() {
    this.aiBehavior = async () => ({ content: '   \n  ' });

    const res = await this.send('preview-video-ai-edit', {
      content: '# Summary',
      instruction: 'Shorten it',
    });

    assert.strictEqual(res.success, false, 'empty revision must not succeed');
    assert.strictEqual(res.error, 'The AI returned an empty revision.');
  }

  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    await this.runTest(
      'success returns { success:true, data:{ content } }, prompt carries content+instruction, videoRepo untouched',
      this.testSuccessRevisesDraftWithoutPersisting,
    );
    await this.runTest('missing content responds success:false', this.testMissingContentFails);
    await this.runTest(
      'missing/blank instruction responds success:false',
      this.testMissingOrBlankInstructionFails,
    );
    await this.runTest(
      'aiClient.generate throw responds success:false with the message',
      this.testAiClientFailureSurfacesMessage,
    );
    await this.runTest(
      'empty LLM output responds success:false empty revision',
      this.testEmptyLlmOutputFails,
    );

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
  new PreviewVideoAiEditTestSuite()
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

export { PreviewVideoAiEditTestSuite };
