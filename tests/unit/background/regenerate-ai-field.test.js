// Unit test for the regenerate-ai-field handler logic (Spec 013 P4).
//
// Exercises the REAL background.js method YouTubeCollectionsBackground.prototype.regenerateAIField
// without constructing the full service worker (which spins up AIStatusManager timers). We build a
// bare instance off the class prototype and inject stub dependencies, so the test runs under Node
// with no browser/endpoint. This closes the gap the Task-031 repo test left open: it only covered
// VideoEntryRepository.updateAIInsights in isolation, never the regenerate handler wiring.

import { YouTubeCollectionsBackground } from '../../../background.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';
import { PromptTemplates } from '../../../services/PromptTemplates.js';
import assert from 'node:assert';

class RegenerateAIFieldTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.passed++;
      this.results.push({ testName, passed: true });
      console.log(`   ✅ ${testName}`);
    } catch (error) {
      this.failed++;
      this.results.push({ testName, passed: false, message: error.message });
      console.log(`   ❌ ${testName}: ${error.message}`);
    }
  }

  // Build a bare instance off the prototype (skips the constructor's AIStatusManager timers).
  makeInstance(overrides = {}) {
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.resolveModel = async () => 'test-model'; // injectable model resolution
    bg.summarizer = overrides.summarizer || {
      model: null,
      generateSummary: async () => ({ summary: 'S', summaryConfidence: 0.9 }),
      // Regen (Step-3 replay from saved leaves) — mirrors the new Summarizer.regenerateFromLeaves
      // contract: (sections, feedback, chapters) => revised string.
      regenerateFromLeaves: async (sections, feedback) => `REGEN:${feedback || ''}`,
    };
    const defaultEntry = {
      videoEntryId: 'v1',
      title: 'T',
      channelTitle: 'C',
      transcript: [{ start: 0, end: 5, text: 'hello world' }],
      chapters: [],
      aiInsights: {
        summary: 'old',
        suggestedCategoryId: 'cat-1',
        generatedTags: ['a'],
        sections: [{ chapterTitle: 'S', chapterIndex: 0, text: 'leaf' }],
      },
    };
    bg.videoRepo = {
      findById: async (id) => (id === 'missing' ? null : overrides.entry || defaultEntry),
      // Mirrors the real repo: `suggestedCategory`/`generatedTags` arrive as NAMES and are
      // RESOLVED to stored IDs before persisting (VideoEntryRepository._resolveRefToId), so a
      // name must never survive into suggestedCategoryId. Fake resolution as name -> "id-<name>".
      updateAIInsights: async (id, partial) => ({
        videoEntryId: id,
        aiInsights: {
          summary: 'old',
          suggestedCategoryId: 'cat-1',
          suggestedTagIds: ['tag-a'],
          ...partial,
          suggestedCategoryId:
            partial.suggestedCategory !== undefined ? `id-${partial.suggestedCategory}` : 'cat-1',
          suggestedTagIds:
            partial.generatedTags !== undefined
              ? partial.generatedTags.map((t) => `id-${t}`)
              : ['tag-a'],
        },
        uiMetadata: {},
      }),
    };
    bg.categoryRepo = { getAll: async () => [{ name: 'Programming' }] };
    bg.tagRepo = { getAll: async () => [{ name: 'js' }] };
    bg.promptTemplates = {
      generateAiEditPrompt: (field, video, current, instruction, context = {}) =>
        `AI EDIT ${field} ${instruction || ''} ${current} ${context.summary || ''}`,
      generateCategoryPrompt: () => 'cat-prompt',
      parseCategoryResponse: () => 'Programming',
      generateTagsPrompt: () => 'tag-prompt',
      parseTagsResponse: () => ['js', 'web'],
    };
    bg.aiClient = { generate: async () => ({ content: 'ok' }) };
    return Object.assign(bg, overrides);
  }

  // Stub the deps the REAL generate-preview-insights handler touches and drive it through
  // handleMessage. Returns the captured generateSummary options, the category/tags prompt
  // contexts, and the resolved bridge response.
  async driveGeneratePreviewInsights(bg, payload) {
    const prevChrome = globalThis.chrome;
    // The handler calls chrome.runtime.sendMessage for progress; stub it so it runs under Node.
    globalThis.chrome = { runtime: { sendMessage: async () => ({}) } };
    const captured = { summaryOpts: null, categoryCtx: null, tagsCtx: null, resolved: null };
    bg.getOllamaModels = async () => ['m'];
    bg.summarizer.generateSummary = async (vd, opts) => {
      captured.summaryOpts = opts;
      return { summary: 'S', summaryConfidence: 0.9, sections: null, metadata: {} };
    };
    bg.promptTemplates.generateCategoryPrompt = (vd, ctx) => {
      captured.categoryCtx = ctx;
      return 'cat';
    };
    bg.promptTemplates.generateTagsPrompt = (vd, ctx) => {
      captured.tagsCtx = ctx;
      return 'tags';
    };
    bg.promptTemplates.parseCategoryResponse = () => 'Programming';
    bg.promptTemplates.parseTagsResponse = () => ['js'];
    bg.aiClient.generate = async () => ({ content: 'ok' });
    bg.summarizer.model = 'test-model';
    try {
      await bg.handleMessage({ kind: 'generate-preview-insights', payload }, {}, (r) => {
        captured.resolved = r;
      });
    } finally {
      globalThis.chrome = prevChrome;
    }
    return captured;
  }

  async testSummaryRegenCallsUpdate() {
    const calls = [];
    const bg = this.makeInstance({
      videoRepo: {
        findById: async () => ({ videoEntryId: 'v1', transcript: [{ text: 'x' }], aiInsights: {} }),
        updateAIInsights: async (id, p) => {
          calls.push(p);
          return { videoEntryId: id, aiInsights: p, uiMetadata: {} };
        },
      },
    });
    const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'summary' });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.field, 'summary');
    assert.strictEqual(res.data.newValue, 'S');
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].summary, 'S');
    assert.strictEqual(calls[0].processingStatus, 'complete');
  }

  async testSummaryPassesTranscriptNotDescription() {
    let seen = null;
    const bg = this.makeInstance({
      // First generation: no prior summary → full pipeline via generateSummary (transcript path).
      entry: {
        videoEntryId: 'v1',
        title: 'T',
        channelTitle: 'C',
        transcript: [{ start: 0, end: 5, text: 'hello world' }],
        chapters: [],
        aiInsights: { suggestedCategoryId: 'cat-1', generatedTags: ['a'] },
      },
      summarizer: {
        model: null,
        generateSummary: async (vd) => {
          seen = vd;
          return { summary: 'S', summaryConfidence: 1 };
        },
      },
    });
    await bg.regenerateAIField({ videoEntryId: 'v1', field: 'summary' });
    assert.ok(
      seen && seen.transcript && seen.transcript.length > 0,
      'transcript must reach Summarizer',
    );
    assert.ok(!('description' in seen), 'description must NOT be passed (Spec 012)');
  }

  async testCategoryRegen() {
    const bg = this.makeInstance();
    const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'category' });
    assert.strictEqual(res.success, true);
    // newValue is the human-readable NAME (what the UI shows for the regenerated field)
    assert.strictEqual(res.data.newValue, 'Programming');
    // ...but the PERSISTED field must hold the resolved ID, never the raw name.
    const persisted = res.data.updatedEntry.aiInsights.suggestedCategoryId;
    assert.strictEqual(persisted, 'id-Programming');
    assert.notStrictEqual(
      persisted,
      'Programming',
      'suggestedCategoryId must be a resolved ID, not the category name',
    );
  }

  async testTagsRegen() {
    const bg = this.makeInstance();
    const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'tags' });
    assert.strictEqual(res.success, true);
    assert.deepStrictEqual(res.data.newValue, ['js', 'web']);
  }

  async testNoModelConfigured() {
    const bg = this.makeInstance({ resolveModel: async () => null });
    const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'summary' });
    assert.strictEqual(res.success, false);
    assert.match(res.error, /no AI model configured/);
  }

  async testMissingEntry() {
    const bg = this.makeInstance();
    let caught = null;
    try {
      await bg.regenerateAIField({ videoEntryId: 'missing', field: 'summary' });
    } catch (e) {
      caught = e;
    }
    assert.ok(caught, 'should throw');
    assert.match(caught.message, /not found/);
  }

  async testInvalidField() {
    const bg = this.makeInstance();
    let caught = null;
    try {
      await bg.regenerateAIField({ videoEntryId: 'v1', field: 'bogus' });
    } catch (e) {
      caught = e;
    }
    assert.ok(caught, 'should throw');
    assert.match(caught.message, /Invalid field/);
  }

  async testSetsModel() {
    const bg = this.makeInstance();
    await bg.regenerateAIField({ videoEntryId: 'v1', field: 'category' });
    assert.strictEqual(bg.summarizer.model, 'test-model');
  }

  // Regression: regen must read saved leaves from the top-level entry.sections (persisted
  // embedding-independently) even when embeddings are absent/broken — spec 014 fix.
  async testRegenReadsLeavesWithoutEmbedding() {
    let capturedSections = null;
    const leaves = [
      { chapterTitle: 'A', chapterIndex: 0, text: 'leaf A', embedding: null },
      { chapterTitle: 'B', chapterIndex: 1, text: 'leaf B', embedding: null },
    ];
    const bg = this.makeInstance({
      entry: {
        videoEntryId: 'v1',
        title: 'T',
        channelTitle: 'C',
        transcript: [{ start: 0, text: 'x' }],
        chapters: [],
        sections: leaves, // top-level entry.sections — the real persisted location (NOT aiInsights.sections)
        aiInsights: { summary: 'old', suggestedCategoryId: 'cat-1', generatedTags: ['a'] },
      },
      summarizer: {
        model: null,
        generateSummary: async () => ({ summary: 'S', summaryConfidence: 0.9 }),
        regenerateFromLeaves: async (sections, feedback) => {
          capturedSections = sections;
          return `REGEN:${feedback || ''}`;
        },
      },
    });
    const res = await bg.regenerateAIField({
      videoEntryId: 'v1',
      field: 'summary',
      feedback: 'focus on A',
    });
    assert.strictEqual(res.success, true, 'regen should succeed with raw leaves (no embedding)');
    assert.ok(
      Array.isArray(capturedSections) && capturedSections.length === 2,
      'regen must receive the saved leaves (embedding-independent)',
    );
    assert.strictEqual(
      capturedSections[0].text,
      'leaf A',
      'leaves must be the persisted RS leaves',
    );
  }

  // Regression: when an existing summary is present BUT no RS leaves were persisted (e.g. entry saved
  // before sections became embedding-independent, or embeddings were down at save), regen must fall
  // back to the full transcript pipeline — NOT throw "requires saved sections". Restores pre-014
  // robustness (regen worked as long as the transcript existed in the DB).
  async testRegenFallsBackToTranscriptWhenNoLeaves() {
    let usedRegen = false,
      usedFullPipeline = false,
      seenTranscript = null;
    const bg = this.makeInstance({
      entry: {
        videoEntryId: 'v1',
        title: 'T',
        channelTitle: 'C',
        transcript: [{ start: 0, text: 'x' }],
        chapters: [],
        // summary present, but NO top-level sections (leaves never persisted)
        aiInsights: { summary: 'old', suggestedCategoryId: 'cat-1', generatedTags: ['a'] },
      },
      summarizer: {
        model: null,
        generateSummary: async (vd) => {
          usedFullPipeline = true;
          seenTranscript = vd.transcript;
          return { summary: 'S', summaryConfidence: 0.9 };
        },
        regenerateFromLeaves: async () => {
          usedRegen = true;
          return 'REGEN';
        },
      },
    });
    const res = await bg.regenerateAIField({
      videoEntryId: 'v1',
      field: 'summary',
      feedback: 'focus',
    });
    assert.strictEqual(res.success, true, 'regen must succeed via transcript fallback');
    assert.strictEqual(usedRegen, false, 'must NOT call regenerateFromLeaves when leaves absent');
    assert.strictEqual(usedFullPipeline, true, 'must fall back to full pipeline from transcript');
    assert.ok(
      seenTranscript && seenTranscript.length > 0,
      'transcript must reach the fallback pipeline',
    );
  }

  async testSharedCoreSummary() {
    const bg = this.makeInstance();
    const { partial, value } = await bg._generateSingleField(
      { transcript: [{ text: 'a' }], chapters: [], aiInsights: {} },
      { field: 'summary', feedback: null, model: 'test-model' },
    );
    assert.strictEqual(value, 'S');
    assert.strictEqual(partial.summary, 'S');
    assert.strictEqual(partial.processingStatus, 'complete');
  }

  async testSharedCoreCategory() {
    const bg = this.makeInstance();
    const { partial, value } = await bg._generateSingleField(
      { transcript: [], chapters: [], aiInsights: { summary: 'old' } },
      { field: 'category', feedback: null, model: 'test-model' },
    );
    assert.strictEqual(value, 'Programming');
    assert.strictEqual(partial.suggestedCategory, 'Programming');
  }

  async testSharedCoreTags() {
    const bg = this.makeInstance();
    const { partial, value } = await bg._generateSingleField(
      { transcript: [], chapters: [], aiInsights: { summary: 'old' } },
      { field: 'tags', feedback: null, model: 'test-model' },
    );
    assert.deepStrictEqual(value, ['js', 'web']);
    assert.deepStrictEqual(partial.generatedTags, ['js', 'web']);
  }

  // Content-hash staleness (spec 015 D5): when summary regen changes the text,
  // the L1 embedding must be re-generated and contentHash updated.
  async testSummaryRegenReembedsWhenContentChanged() {
    const calls = [];
    const bg = this.makeInstance({
      videoRepo: {
        findById: async () => ({
          videoEntryId: 'v1',
          transcript: [{ text: 'x' }],
          aiInsights: { summary: 'old summary' },
          contentHash: 'stale-hash', // different from what regen produces
        }),
        updateAIInsights: async (id, p) => {
          calls.push(p);
          return { videoEntryId: id, aiInsights: p, uiMetadata: {} };
        },
        update: async (id, updates) => {
          calls.push(updates);
          return { videoEntryId: id, ...updates };
        },
      },
      summarizer: {
        model: null,
        generateSummary: async () => ({ summary: 'new summary', summaryConfidence: 0.9 }),
      },
    });
    // Stub embedding generation so the test runs without an endpoint.
    const origGenerate = EmbeddingService.generateEmbedding;
    const origNormalize = EmbeddingService.normalize;
    EmbeddingService.generateEmbedding = async () => new Float32Array([0.5, 0.5, 0.5, 0.5]);
    EmbeddingService.normalize = (v) => v;
    try {
      const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'summary' });
      assert.strictEqual(res.success, true);
      // Should have called updateAIInsights AND update (for embedding)
      const hasEmbeddingUpdate = calls.some((u) => u && u.contentHash !== undefined);
      assert.ok(hasEmbeddingUpdate, 'should update contentHash when summary content changes');
    } finally {
      EmbeddingService.generateEmbedding = origGenerate;
      EmbeddingService.normalize = origNormalize;
    }
  }

  // Content-hash staleness (spec 015 D5): when summary regen produces the same text,
  // the L1 embedding must NOT be re-generated.
  async testSummaryRegenSkipsReembedWhenContentUnchanged() {
    const calls = [];
    const bg = this.makeInstance({
      videoRepo: {
        findById: async () => ({
          videoEntryId: 'v1',
          transcript: [{ text: 'x' }],
          aiInsights: { summary: 'same summary' },
          contentHash: EmbeddingService.hashText('same summary'), // matches regen output
        }),
        updateAIInsights: async (id, p) => {
          calls.push(p);
          return { videoEntryId: id, aiInsights: p, uiMetadata: {} };
        },
        update: async (id, updates) => {
          calls.push(updates);
          return { videoEntryId: id, ...updates };
        },
      },
      summarizer: {
        model: null,
        generateSummary: async () => ({ summary: 'same summary', summaryConfidence: 0.9 }),
      },
    });
    // Stub embedding generation so the test runs without an endpoint.
    const origGenerate = EmbeddingService.generateEmbedding;
    const origNormalize = EmbeddingService.normalize;
    EmbeddingService.generateEmbedding = async () => new Float32Array([0.5, 0.5, 0.5, 0.5]);
    EmbeddingService.normalize = (v) => v;
    try {
      const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'summary' });
      assert.strictEqual(res.success, true);
      // Should only have updateAIInsights call, no embedding update
      const embeddingUpdates = calls.filter((u) => u && u.contentHash !== undefined);
      assert.strictEqual(embeddingUpdates.length, 0, 'should NOT re-embed when content unchanged');
    } finally {
      EmbeddingService.generateEmbedding = origGenerate;
      EmbeddingService.normalize = origNormalize;
    }
  }

  async testFeedbackReachesCategoryPrompt() {
    const bg = this.makeInstance();
    let captured = null;
    bg.promptTemplates.generateRegenerationPrompt = (field, vd, cur, fb) => {
      captured = { field, fb };
      return 'cat-regen-prompt';
    };
    await bg._generateSingleField(
      {
        transcript: [],
        chapters: [],
        aiInsights: { summary: 'old', suggestedCategory: 'Programming' },
      },
      { field: 'category', feedback: 'make it about history', model: 'test-model' },
    );
    assert.ok(captured, 'generateRegenerationPrompt should be used when feedback present');
    assert.strictEqual(captured.field, 'category');
    assert.strictEqual(captured.fb, 'make it about history');
  }

  async testFeedbackReachesTagsPrompt() {
    const bg = this.makeInstance();
    let captured = null;
    bg.promptTemplates.generateRegenerationPrompt = (field, vd, cur, fb) => {
      captured = { field, fb };
      return 'tag-regen-prompt';
    };
    await bg._generateSingleField(
      { transcript: [], chapters: [], aiInsights: { summary: 'old', generatedTags: ['a'] } },
      { field: 'tags', feedback: 'fewer, broader tags', model: 'test-model' },
    );
    assert.ok(captured, 'generateRegenerationPrompt should be used when feedback present');
    assert.strictEqual(captured.field, 'tags');
    assert.strictEqual(captured.fb, 'fewer, broader tags');
  }

  async testFeedbackReachesSummaryRefinement() {
    const bg = this.makeInstance({
      summarizer: {
        model: null,
        generateSummary: async (vd, opts) => {
          // capture whether feedback was forwarded into the summary pipeline
          return {
            summary: opts.feedback ? `REFINED:${opts.feedback}` : 'S',
            summaryConfidence: 0.9,
          };
        },
      },
    });
    const { value } = await bg._generateSingleField(
      { transcript: [{ text: 'a' }], chapters: [], aiInsights: {} },
      { field: 'summary', feedback: 'make it shorter', model: 'test-model' },
    );
    assert.strictEqual(value, 'REFINED:make it shorter');
  }

  async testNoFeedbackUsesStandardPrompts() {
    const bg = this.makeInstance();
    let regenUsed = false;
    bg.promptTemplates.generateRegenerationPrompt = () => {
      regenUsed = true;
      return 'x';
    };
    await bg._generateSingleField(
      { transcript: [], chapters: [], aiInsights: { summary: 'old' } },
      { field: 'category', feedback: null, model: 'test-model' },
    );
    assert.strictEqual(regenUsed, false, 'feedback-aware prompt must NOT be used when no feedback');
  }

  // Initial "AI guidance (optional)" field (userContext.naturalInput) must reach the SUMMARY
  // generation only — never the category/tags prompts. Drives the real generate-preview-insights
  // handler via handleMessage with stubbed deps.
  async testInitialGuidanceReachesSummaryOnly() {
    const bg = this.makeInstance();
    // The generate-preview-insights handler calls chrome.runtime.sendMessage for progress;
    // stub it so the handler runs under Node.
    const prevChrome = globalThis.chrome;
    globalThis.chrome = { runtime: { sendMessage: async () => ({}) } };
    let summaryOpts = null;
    let categoryArgs = null;
    let tagsArgs = null;
    bg.getOllamaModels = async () => ['m'];
    bg._fetchTranscriptFromTab = async () => [{ text: 't' }];
    bg.summarizer.generateSummary = async (vd, opts) => {
      summaryOpts = opts;
      return { summary: 'S', summaryConfidence: 0.9 };
    };
    bg.promptTemplates.generateCategoryPrompt = (vd, ctx) => {
      categoryArgs = ctx;
      return 'cat';
    };
    bg.promptTemplates.generateTagsPrompt = (vd, ctx) => {
      tagsArgs = ctx;
      return 'tags';
    };
    bg.promptTemplates.parseCategoryResponse = () => 'Programming';
    bg.promptTemplates.parseTagsResponse = () => ['js'];
    bg.aiClient.generate = async () => ({ content: 'ok' });
    bg.summarizer.model = 'test-model';

    let resolved = null;
    await bg.handleMessage(
      {
        kind: 'generate-preview-insights',
        payload: {
          videoMetadata: { youtubeId: 'y1', title: 'T' },
          userContext: { naturalInput: 'focus on technical details' },
        },
      },
      {},
      (r) => {
        resolved = r;
      },
    );

    assert.ok(resolved && resolved.success, 'handler should succeed');
    assert.ok(summaryOpts, 'generateSummary should have been called');
    assert.strictEqual(
      summaryOpts.feedback,
      'focus on technical details',
      'initial guidance must reach summary as feedback',
    );
    assert.strictEqual(
      summaryOpts.depth,
      'standard',
      'legacy path (no options) normalizes depth to standard',
    );
    assert.strictEqual(
      summaryOpts.direction,
      null,
      'legacy path (no options) passes no direction',
    );
    assert.ok(categoryArgs, 'category prompt should be built');
    assert.strictEqual(
      categoryArgs.feedback,
      undefined,
      'category prompt must NOT receive guidance',
    );
    assert.ok(tagsArgs, 'tags prompt should be built');
    assert.strictEqual(tagsArgs.feedback, undefined, 'tags prompt must NOT receive guidance');
    globalThis.chrome = prevChrome;
  }

  // design/018: the unified pre-save options { depth, direction, instructions } compose into
  // ONE directive (direction line first, then instructions, blank-line joined) passed as
  // feedback, with depth/direction traveling alongside. Category/tags still never see the
  // raw guidance — the summary is their only context.
  async testGeneratePreviewInsightsThreadsPreSaveOptions() {
    const bg = this.makeInstance();
    const captured = await this.driveGeneratePreviewInsights(bg, {
      videoMetadata: { youtubeId: 'y1', title: 'T', transcript: [{ start: 0, text: 't' }] },
      userContext: { naturalInput: 'legacy guidance' },
      options: { depth: 'deep', direction: 'beginners', instructions: 'Focus on practical steps' },
    });

    assert.ok(captured.resolved && captured.resolved.success, 'handler should succeed');
    assert.ok(captured.summaryOpts, 'generateSummary should have been called');
    assert.strictEqual(captured.summaryOpts.depth, 'deep', 'depth threads through');
    assert.strictEqual(captured.summaryOpts.direction, 'beginners', 'direction threads through');
    assert.strictEqual(
      captured.summaryOpts.feedback,
      'Perspective: write this summary for a beginners audience — emphasize what matters to that audience.' +
        '\n\nFocus on practical steps',
      'feedback is the composed directive (direction line first, blank-line joined)',
    );
    // Options present => the legacy naturalInput is NOT used as instructions (backward-compat
    // fallback applies only when the options object is absent).
    assert.ok(
      !captured.summaryOpts.feedback.includes('legacy guidance'),
      'options present => naturalInput is not the instructions',
    );
    // Category/tags receive the summary as context only — never the raw guidance.
    assert.ok(captured.categoryCtx, 'category prompt should be built');
    assert.strictEqual(captured.categoryCtx.summary, 'S', 'category context is the summary');
    assert.strictEqual(captured.categoryCtx.feedback, undefined, 'category gets no guidance');
    assert.ok(
      !JSON.stringify(captured.categoryCtx).includes('Focus on practical steps'),
      'raw instructions must not leak into the category context',
    );
    assert.ok(captured.tagsCtx, 'tags prompt should be built');
    assert.strictEqual(captured.tagsCtx.feedback, undefined, 'tags get no guidance');
    assert.ok(
      !JSON.stringify(captured.tagsCtx).includes('Focus on practical steps'),
      'raw instructions must not leak into the tags context',
    );
  }

  // design/018 normalization: depth outside quick|standard|deep -> 'standard'; non-string
  // direction -> null; non-string instructions -> ''. (The options-absent naturalInput
  // fallback is covered by testInitialGuidanceReachesSummaryOnly.)
  async testGeneratePreviewInsightsNormalizesOptions() {
    const bg = this.makeInstance();
    const captured = await this.driveGeneratePreviewInsights(bg, {
      videoMetadata: { youtubeId: 'y1', title: 'T', transcript: [{ start: 0, text: 't' }] },
      userContext: { naturalInput: 'legacy guidance' },
      options: { depth: 'bogus', direction: 42, instructions: null },
    });

    assert.ok(captured.resolved && captured.resolved.success, 'handler should succeed');
    assert.strictEqual(
      captured.summaryOpts.depth,
      'standard',
      'invalid depth normalizes to standard',
    );
    assert.strictEqual(
      captured.summaryOpts.direction,
      null,
      'non-string direction normalizes to null',
    );
    assert.strictEqual(
      captured.summaryOpts.feedback,
      null,
      'no direction + no instructions => no feedback directive',
    );
  }

  // design/018: previewRegenerateNewAll threads the pre-save options into the summary
  // regeneration (via generateSummary directly, so the RS sections refresh too) and returns
  // the refreshed sections in newValues. Category/tags still regenerate off the new summary.
  async testPreviewRegenerateNewAllThreadsOptionsAndReturnsSections() {
    let summaryArgs = null;
    const sections = [
      { chapterIndex: 0, title: 'Intro', text: 'TOPIC: Intro', entities: [], keyPoints: ['k1'] },
    ];
    const bg = this.makeInstance({
      summarizer: {
        model: null,
        generateSummary: async (videoData, opts) => {
          summaryArgs = { videoData, opts };
          return { summary: 'NEW summary', summaryConfidence: 0.9, sections };
        },
      },
    });

    const res = await bg.previewRegenerateNewAll({
      metadata: {
        youtubeId: 'y1',
        title: 'T',
        channelName: 'C',
        transcript: [{ start: 0, text: 'x' }],
        chapters: [],
      },
      options: { depth: 'quick', direction: 'executives', instructions: 'Lead with the decision' },
    });

    assert.strictEqual(res.success, true, `previewRegenerateNewAll failed: ${res.error}`);
    assert.ok(summaryArgs, 'generateSummary should have been called for the summary');
    assert.strictEqual(summaryArgs.opts.depth, 'quick', 'depth threads into the regeneration');
    assert.strictEqual(summaryArgs.opts.direction, 'executives', 'direction threads through');
    assert.strictEqual(
      summaryArgs.opts.feedback,
      'Perspective: write this summary for a executives audience — emphasize what matters to that audience.' +
        '\n\nLead with the decision',
      'composed directive threads into the summary regeneration',
    );
    assert.strictEqual(res.data.newValues.summary, 'NEW summary');
    assert.deepStrictEqual(
      res.data.newValues.sections,
      sections,
      'refreshed RS sections travel back in newValues',
    );
    assert.strictEqual(res.data.persisted, false, 'never persists');
    // Category/tags still regenerate through the shared core off the NEW summary.
    assert.strictEqual(res.data.newValues.category, 'Programming');
    assert.deepStrictEqual(res.data.newValues.tags, ['js', 'web']);
    assert.deepStrictEqual(res.data.errors, {});
  }

  // design/018: previewRegenerateNewField threads optional pre-save options into the summary
  // field the same way (composed directive + depth + direction); parts are normalized/trimmed.
  async testPreviewRegenerateNewFieldThreadsOptionsIntoSummary() {
    let summaryArgs = null;
    const bg = this.makeInstance({
      summarizer: {
        model: null,
        generateSummary: async (videoData, opts) => {
          summaryArgs = { videoData, opts };
          return { summary: 'FIELD summary', summaryConfidence: 0.9, sections: [] };
        },
      },
    });

    const res = await bg.previewRegenerateNewField({
      metadata: {
        youtubeId: 'y1',
        title: 'T',
        channelName: 'C',
        transcript: [{ start: 0, text: 'x' }],
        chapters: [],
      },
      field: 'summary',
      options: { depth: 'deep', direction: '  beginners  ', instructions: '  Add a TL;DR  ' },
    });

    assert.strictEqual(res.success, true, `previewRegenerateNewField failed: ${res.error}`);
    assert.strictEqual(res.data.newValue, 'FIELD summary');
    assert.strictEqual(res.data.persisted, false, 'never persists');
    assert.ok(summaryArgs, 'generateSummary should have been called for the summary field');
    assert.strictEqual(summaryArgs.opts.depth, 'deep');
    assert.strictEqual(summaryArgs.opts.direction, 'beginners', 'direction is trimmed');
    assert.strictEqual(
      summaryArgs.opts.feedback,
      'Perspective: write this summary for a beginners audience — emphasize what matters to that audience.' +
        '\n\nAdd a TL;DR',
      'composed directive (trimmed parts) threads into the summary field',
    );
  }

  // Staleness: regenerating summary must trigger connection invalidation
  async testSummaryRegenTriggersConnectionInvalidation() {
    let discoveryCalled = false;
    const bg = this.makeInstance({
      _runConnectionsDiscovery: async () => {
        discoveryCalled = true;
      },
    });
    const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'summary' });
    assert.strictEqual(res.success, true);
    assert.ok(discoveryCalled, 'regenerating summary must trigger _runConnectionsDiscovery');
  }

  // Staleness: regenerating tags must trigger connection invalidation
  async testTagsRegenTriggersConnectionInvalidation() {
    let discoveryCalled = false;
    const bg = this.makeInstance({
      _runConnectionsDiscovery: async () => {
        discoveryCalled = true;
      },
    });
    const res = await bg.regenerateAIField({ videoEntryId: 'v1', field: 'tags' });
    assert.strictEqual(res.success, true);
    assert.ok(discoveryCalled, 'regenerating tags must trigger _runConnectionsDiscovery');
  }

  // Preview regeneration must never persist: it returns a candidate for a saved entry.
  async testPreviewRegenerationDoesNotPersist() {
    let updateCalls = 0;
    const bg = this.makeInstance({
      videoRepo: {
        findById: async () => ({
          videoEntryId: 'v1',
          transcript: [{ text: 'x' }],
          chapters: [],
          aiInsights: {
            summary: 'old',
            sections: [{ chapterTitle: 'S', chapterIndex: 0, text: 'leaf' }],
          },
        }),
        updateAIInsights: async () => {
          updateCalls += 1;
          return { videoEntryId: 'v1', aiInsights: {}, uiMetadata: {} };
        },
      },
    });

    const res = await bg.previewRegenerateAIField({ videoEntryId: 'v1', field: 'summary' });

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.persisted, false);
    assert.strictEqual(updateCalls, 0, 'preview regeneration must not write the entry');
  }

  // Preview regenerate-all must thread the new summary into category/tags and never persist.
  async testPreviewRegenerateAllUsesNewSummaryAndDoesNotPersist() {
    let updateCalls = 0;
    const sources = [];
    const bg = this.makeInstance({
      videoRepo: {
        findById: async () => ({
          videoEntryId: 'v1',
          transcript: [{ text: 'x' }],
          chapters: [],
          aiInsights: {
            summary: 'old summary',
            suggestedCategoryId: 'cat-1',
            generatedTags: ['old-tag'],
            sections: [{ chapterTitle: 'S', chapterIndex: 0, text: 'leaf' }],
          },
        }),
        updateAIInsights: async () => {
          updateCalls += 1;
          return { videoEntryId: 'v1', aiInsights: {}, uiMetadata: {} };
        },
      },
      _generateSingleField: async (source, options) => {
        sources.push({
          field: options.field,
          summary: source.aiInsights?.summary,
          suggestedCategory: source.aiInsights?.suggestedCategory,
        });
        if (options.field === 'summary') {
          return {
            partial: { summary: 'NEW summary', summaryConfidence: 0.9 },
            value: 'NEW summary',
          };
        }
        if (options.field === 'category') {
          return {
            partial: { suggestedCategory: 'Programming' },
            value: 'Programming',
          };
        }
        return {
          partial: { generatedTags: ['js', 'web'] },
          value: ['js', 'web'],
        };
      },
    });

    const res = await bg.previewRegenerateAll({
      videoEntryId: 'v1',
      feedback: 'Make it shorter',
    });

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.persisted, false);
    assert.deepStrictEqual(res.data.newValues, {
      summary: 'NEW summary',
      category: 'Programming',
      tags: ['js', 'web'],
    });
    assert.deepStrictEqual(res.data.errors, {});
    assert.deepStrictEqual(
      sources.map((source) => source.field),
      ['summary', 'category', 'tags'],
    );
    assert.equal(sources[1].summary, 'NEW summary');
    assert.equal(sources[2].summary, 'NEW summary');
    assert.equal(sources[2].suggestedCategory, 'Programming');
    assert.strictEqual(updateCalls, 0, 'preview regenerate-all must not write the entry');
  }

  // Preview AI edits must never persist and must not receive transcript context.
  async testPreviewAiEditDoesNotPersistOrUseTranscript() {
    let updateCalls = 0;
    let seenPrompt = '';
    const bg = this.makeInstance({
      videoRepo: {
        findById: async () => ({
          videoEntryId: 'v1',
          title: 'T',
          channelTitle: 'C',
          transcript: [{ text: 'secret transcript' }],
          aiInsights: {
            summary: 'old summary',
            suggestedCategoryId: 'cat-1',
            generatedTags: ['a'],
          },
        }),
        updateAIInsights: async () => {
          updateCalls += 1;
          return { videoEntryId: 'v1', aiInsights: {}, uiMetadata: {} };
        },
      },
      promptTemplates: new PromptTemplates(),
      aiClient: {
        generate: async (_model, prompt) => {
          seenPrompt = prompt;
          return { content: 'Edited summary' };
        },
      },
    });

    const res = await bg.previewAiEditField({
      videoEntryId: 'v1',
      field: 'summary',
      instruction: 'Make it shorter',
    });

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.newValue, 'Edited summary');
    assert.strictEqual(res.data.persisted, false);
    assert.strictEqual(updateCalls, 0, 'preview AI edit must not write the entry');
    assert.ok(seenPrompt.includes('Make it shorter'));
    assert.ok(seenPrompt.includes('old summary'));
    assert.ok(!seenPrompt.includes('secret transcript'));
  }

  // The router must have cases for the new-entry preview commands: without them the
  // bridge request falls through to 'Unknown message kind' even though the methods exist.
  async testRouterHandlesPreviewRegenerateNewCases() {
    const bg = this.makeInstance({
      summarizer: {
        model: null,
        generateSummary: async () => ({ summary: 'S', summaryConfidence: 0.9, sections: [] }),
      },
    });
    bg.resolveModel = async () => 'test-model';
    bg._generateSingleField = async () => ({ value: 'V' });

    const fieldRes = await new Promise((resolve) =>
      bg.handleMessage(
        {
          kind: 'preview-regenerate-new-field',
          payload: { metadata: { youtubeId: 'y1' }, field: 'summary', feedback: '' },
        },
        {},
        resolve,
      ),
    );
    assert.ok(
      fieldRes && fieldRes.success === true,
      `preview-regenerate-new-field must route to the handler, got: ${JSON.stringify(fieldRes)}`,
    );

    const allRes = await new Promise((resolve) =>
      bg.handleMessage(
        {
          kind: 'preview-regenerate-new-all',
          payload: { metadata: { youtubeId: 'y1', transcript: [] }, feedback: '' },
        },
        {},
        resolve,
      ),
    );
    assert.ok(
      allRes && allRes.success === true,
      `preview-regenerate-new-all must route to the handler, got: ${JSON.stringify(allRes)}`,
    );
  }

  async runAllTests() {
    console.log('🔬 Testing: regenerateAIField handler (background.js)');
    await this.runTest('summary regen: calls updateAIInsights with transcript-only summary', () =>
      this.testSummaryRegenCallsUpdate(),
    );
    await this.runTest('summary regen: passes transcript, not description', () =>
      this.testSummaryPassesTranscriptNotDescription(),
    );
    await this.runTest('category regen: returns suggested category', () =>
      this.testCategoryRegen(),
    );
    await this.runTest('tags regen: returns generated tags', () => this.testTagsRegen());
    await this.runTest('no model configured: friendly failure (no throw)', () =>
      this.testNoModelConfigured(),
    );
    await this.runTest('missing entry: throws not-found', () => this.testMissingEntry());
    await this.runTest('invalid field: throws', () => this.testInvalidField());
    await this.runTest('sets this.summarizer.model from resolved model', () =>
      this.testSetsModel(),
    );
    await this.runTest('regen reads saved leaves even without embeddings (014 fix)', () =>
      this.testRegenReadsLeavesWithoutEmbedding(),
    );
    await this.runTest('regen falls back to transcript when leaves absent (014 fix)', () =>
      this.testRegenFallsBackToTranscriptWhenNoLeaves(),
    );
    await this.runTest('shared core: summary generation', () => this.testSharedCoreSummary());
    await this.runTest('shared core: category generation', () => this.testSharedCoreCategory());
    await this.runTest('shared core: tags generation', () => this.testSharedCoreTags());
    await this.runTest('summary regen re-embeds L1 when content changed (D5)', () =>
      this.testSummaryRegenReembedsWhenContentChanged(),
    );
    await this.runTest('summary regen skips L1 re-embed when content unchanged (D5)', () =>
      this.testSummaryRegenSkipsReembedWhenContentUnchanged(),
    );
    await this.runTest('feedback reaches category regeneration prompt', () =>
      this.testFeedbackReachesCategoryPrompt(),
    );
    await this.runTest('feedback reaches tags regeneration prompt', () =>
      this.testFeedbackReachesTagsPrompt(),
    );
    await this.runTest('feedback reaches summary refinement', () =>
      this.testFeedbackReachesSummaryRefinement(),
    );
    await this.runTest('no feedback uses standard prompts (no regen path)', () =>
      this.testNoFeedbackUsesStandardPrompts(),
    );
    await this.runTest('initial AI guidance reaches summary only (not category/tags)', () =>
      this.testInitialGuidanceReachesSummaryOnly(),
    );
    await this.runTest(
      'pre-save options: composed directive + depth/direction reach summary only',
      () => this.testGeneratePreviewInsightsThreadsPreSaveOptions(),
    );
    await this.runTest('pre-save options: normalization (depth/direction/instructions)', () =>
      this.testGeneratePreviewInsightsNormalizesOptions(),
    );
    await this.runTest(
      'preview regenerate-new-all: options thread into summary and sections return in newValues',
      () => this.testPreviewRegenerateNewAllThreadsOptionsAndReturnsSections(),
    );
    await this.runTest(
      'preview regenerate-new-field: options thread into the summary field',
      () => this.testPreviewRegenerateNewFieldThreadsOptionsIntoSummary(),
    );
    await this.runTest('staleness: summary regen triggers connection invalidation', () =>
      this.testSummaryRegenTriggersConnectionInvalidation(),
    );
    await this.runTest('staleness: tags regen triggers connection invalidation', () =>
      this.testTagsRegenTriggersConnectionInvalidation(),
    );
    await this.runTest('preview regen: never persists the saved entry', () =>
      this.testPreviewRegenerationDoesNotPersist(),
    );
    await this.runTest(
      'preview regenerate-all: threads new summary into category/tags and never persists',
      () => this.testPreviewRegenerateAllUsesNewSummaryAndDoesNotPersist(),
    );
    await this.runTest('preview AI edit: never persists and stays transcript-free', () =>
      this.testPreviewAiEditDoesNotPersistOrUseTranscript(),
    );
    await this.runTest('router: preview-regenerate-new-field/-all cases exist', () =>
      this.testRouterHandlesPreviewRegenerateNewCases(),
    );
    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'Regenerate AI Field Handler',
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
  new RegenerateAIFieldTestSuite()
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

export { RegenerateAIFieldTestSuite };
