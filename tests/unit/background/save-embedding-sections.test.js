// Unit test for the saveVideo embedding fixes (tasks/EMBEDDING-RECOVERY.md).
//
// Drives the REAL background.js message router (case 'save-video') on a bare
// Object.create(YouTubeCollectionsBackground.prototype) instance with real
// VideoEntryRepository/CollectionRepository on the mock IndexedDB
// (tests/mocks/idb-mock.js) — the proven bare-instance pattern from
// tests/unit/background/execute-chat.test.js and
// tests/integration/sidepanel-save-roundtrip.test.js.
//
// Locks in two behaviours:
// (A) Error visibility: when the embeddings endpoint fails, the save error names
//     the real cause (EmbeddingService.lastError) instead of the downstream
//     normalize(null) 'Embedding must be array or Float32Array' message.
// (B) Sections safety net: a save payload with a summary + non-empty transcript
//     but no RS sections re-derives the leaves once via
//     summarizer.generateSummary; if the fallback yields nothing the save still
//     succeeds with sections [] (the safety net itself never fails the save).

import { YouTubeCollectionsBackground } from '../../../background.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';
import { CollectionRepository } from '../../../models/CollectionRepository.js';
import {
  saveActiveProfile,
  resetProviderSettings,
} from '../../../services/ProviderProfile.js';
import { setupMockIDB } from '../../mocks/idb-mock.js';
import assert from 'node:assert';

// Deterministic offline embedding vector (the real generateEmbedding needs a
// configured endpoint). Non-zero so the real normalize() accepts it.
function fakeEmbedding() {
  return new Float32Array([0.1, 0.2, 0.3, 0.4]);
}

// Payload shaped like the sidepanel save flow produces (PreviewDataTransformer
// input): summary present, sections null, non-empty transcript.
function buildSavePayload({ youtubeId, title, collectionIds, summary }) {
  return {
    metadata: {
      youtubeId,
      canonicalUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      title,
      channelTitle: 'Test Channel',
      publishedAt: '2025-01-15T10:00:00Z',
      durationSeconds: 612,
      thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg`,
      transcript: [
        { start: 0, end: 5.2, text: 'Welcome to the video.' },
        { start: 5.2, end: 11.0, text: 'Today we cover the topic in depth.' },
      ],
      chapters: null,
    },
    userInputs: {
      collections: [...collectionIds],
      tags: [],
      notes: '',
    },
    aiInsights: {
      summary,
      sections: null,
      suggestedCategory: null,
      generatedTags: [],
      directionalSummaries: {
        technical: null,
        educational: null,
        business: null,
        research: null,
        personal: null,
        creative: null,
      },
      confidence: 0.9,
      processingStatus: 'complete',
      lastProcessed: '2025-01-15T10:05:00Z',
      ollamaModel: null,
      promptVersion: null,
      errorMessage: null,
    },
  };
}

class SaveEmbeddingSectionsTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Save Embedding Sections & Errors';

    // Mock IndexedDB (Node has no native IDB) before constructing the repos.
    setupMockIDB();

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). Only the deps the save-video case touches.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.videoRepo = new VideoEntryRepository();
    bg.collectionRepo = new CollectionRepository();
    bg.repositoryInitPromise = null; // repos are already constructed
    bg._runConnectionsDiscovery = async () => {}; // silence fire-and-forget discovery
    this.bg = bg;

    // Drive the REAL message router, same shape as chrome.runtime.sendMessage.
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });

    this.collectionId = null;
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

  // Seed the default collections so save payloads carry a real collection id.
  async seedCollection() {
    const res = await this.send('get-collections', {});
    assert.strictEqual(res.success, true, `get-collections failed: ${res.error}`);
    this.collectionId = res.data.collections[0].id;
  }

  // (a) Safety net fires: summary + transcript + sections null → the RS leaves
  // are re-derived via the full pipeline exactly once and persisted WITH L2
  // embeddings on the stored entry.
  async testSectionsFallbackDerivesAndEmbedsLeaves() {
    const originalGenerate = EmbeddingService.generateEmbedding;
    const originalLastError = EmbeddingService.lastError;
    EmbeddingService.generateEmbedding = async () => fakeEmbedding();
    EmbeddingService.lastError = null;

    const summarizerCalls = [];
    this.bg.summarizer = {
      generateSummary: async (videoData, options) => {
        summarizerCalls.push({ videoData, options });
        return {
          summary: 'S',
          sections: [
            { title: 't1', text: 'text one', chapterIndex: 0 },
            { title: 't2', text: 'text two', chapterIndex: 1 },
          ],
        };
      },
    };

    try {
      const res = await this.send(
        'save-video',
        buildSavePayload({
          youtubeId: 'abc12345678',
          title: 'Fallback Video',
          collectionIds: [this.collectionId],
          summary: 'A summary that arrived without sections',
        }),
      );

      assert.strictEqual(res.success, true, `save-video failed: ${res.error}`);
      assert.strictEqual(
        summarizerCalls.length,
        1,
        'safety net must run the full pipeline exactly once',
      );
      assert.ok(
        Array.isArray(summarizerCalls[0].videoData.transcript) &&
          summarizerCalls[0].videoData.transcript.length > 0,
        'safety net must pass the transcript to the summarizer',
      );

      const stored = await this.bg.videoRepo.findById(res.data.video.videoEntryId);
      assert.ok(stored, 'stored entry must be readable via videoRepo');
      assert.strictEqual(
        stored.sections.length,
        2,
        'stored entry must carry the 2 re-derived sections',
      );
      assert.strictEqual(stored.sections[0].title, 't1', 'first re-derived section persisted');
      assert.strictEqual(stored.sections[1].title, 't2', 'second re-derived section persisted');
      for (const section of stored.sections) {
        assert.ok(
          section.embedding instanceof Float32Array,
          'each re-derived section must carry an embedding',
        );
        assert.ok(section.embedding.length > 0, 'section embedding must be non-empty');
      }

      // Same entry through the router's video.get case.
      const got = await this.send('video.get', { videoId: res.data.video.videoEntryId });
      assert.strictEqual(got.success, true, `video.get failed: ${got.error}`);
      assert.strictEqual(got.data.sections.length, 2, 'video.get must return the 2 sections');
    } finally {
      EmbeddingService.generateEmbedding = originalGenerate;
      EmbeddingService.lastError = originalLastError;
      delete this.bg.summarizer;
    }
  }

  // (b) Safety net degrades: the fallback returns no sections → the save still
  // succeeds and the entry keeps sections [] (no throw from the safety net).
  async testSectionsFallbackDegradesWithoutFailingSave() {
    const originalGenerate = EmbeddingService.generateEmbedding;
    EmbeddingService.generateEmbedding = async () => fakeEmbedding();

    this.bg.summarizer = {
      generateSummary: async () => ({ summary: 'S', sections: [] }),
    };

    try {
      const res = await this.send(
        'save-video',
        buildSavePayload({
          youtubeId: 'def12345678',
          title: 'Degraded Fallback Video',
          collectionIds: [this.collectionId],
          summary: 'A summary whose fallback yields nothing',
        }),
      );

      assert.strictEqual(res.success, true, `save-video must still succeed: ${res.error}`);

      const stored = await this.bg.videoRepo.findById(res.data.video.videoEntryId);
      assert.ok(stored, 'stored entry must be readable via videoRepo');
      assert.deepStrictEqual(
        stored.sections,
        [],
        'stored entry keeps sections [] when the fallback yields none',
      );
    } finally {
      EmbeddingService.generateEmbedding = originalGenerate;
      delete this.bg.summarizer;
    }
  }

  // (c) Error visibility: generateEmbedding returns null with lastError set → the
  // save fails with an error naming the REAL cause, not the downstream
  // normalize(null) 'Embedding must be array or Float32Array' message.
  async testEmbeddingFailureSurfacesRealCause() {
    const originalGenerate = EmbeddingService.generateEmbedding;
    const originalLastError = EmbeddingService.lastError;
    EmbeddingService.generateEmbedding = async () => null;
    EmbeddingService.lastError = new Error('HTTP 404: no router for requested model');

    this.bg.summarizer = {
      generateSummary: async () => ({
        summary: 'S',
        sections: [{ title: 't1', text: 'text one', chapterIndex: 0 }],
      }),
    };

    try {
      const res = await this.send(
        'save-video',
        buildSavePayload({
          youtubeId: 'ghi12345678',
          title: 'Embedding Failure Video',
          collectionIds: [this.collectionId],
          summary: 'A summary whose embedding fails',
        }),
      );

      assert.strictEqual(res.success, false, 'save must fail when the summary embedding fails');
      assert.ok(
        res.error.includes('HTTP 404'),
        `save error must name the real cause, got: ${res.error}`,
      );
      assert.ok(
        !res.error.includes('must be array or Float32Array'),
        `save error must not be the downstream normalize(null) message, got: ${res.error}`,
      );
      assert.strictEqual(
        await this.bg.videoRepo.findByYoutubeId('ghi12345678'),
        null,
        'failed save must not persist an entry (atomic save)',
      );
    } finally {
      EmbeddingService.generateEmbedding = originalGenerate;
      EmbeddingService.lastError = originalLastError;
      delete this.bg.summarizer;
    }
  }

  // (d) EmbeddingService.generateEmbedding itself: an endpoint that rejects →
  // returns null (return-null contract kept) and records the underlying error on
  // EmbeddingService.lastError. Runs the REAL generateEmbedding against a stubbed
  // fetch and an in-memory provider profile (storage() falls back to in-memory
  // under Node).
  async testGenerateEmbeddingRecordsLastError() {
    await saveActiveProfile({
      baseUrl: 'http://127.0.0.1:9',
      model: 'test-model',
      embedModel: 'test-embed-model',
    });

    const originalFetch = globalThis.fetch;
    const originalLastError = EmbeddingService.lastError;
    globalThis.fetch = async () => {
      throw new Error('HTTP 404 no router');
    };
    EmbeddingService.cache.clear(); // deterministic: no cache hit for 'hello'
    EmbeddingService.lastError = null;

    try {
      const embedding = await EmbeddingService.generateEmbedding('hello');
      assert.strictEqual(embedding, null, 'generateEmbedding keeps its return-null contract');
      assert.ok(EmbeddingService.lastError, 'lastError must record the underlying failure');
      assert.ok(
        EmbeddingService.lastError.message.includes('HTTP 404'),
        `lastError must carry the real cause, got: ${EmbeddingService.lastError.message}`,
      );
    } finally {
      globalThis.fetch = originalFetch;
      EmbeddingService.lastError = originalLastError;
      await resetProviderSettings();
    }
  }

  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    await this.seedCollection();
    await this.runTest(
      'safety net re-derives RS sections from the transcript and stores them with embeddings',
      this.testSectionsFallbackDerivesAndEmbedsLeaves,
    );
    await this.runTest(
      'safety net degrades to sections [] without failing the save',
      this.testSectionsFallbackDegradesWithoutFailingSave,
    );
    await this.runTest(
      'embedding failure save error names the real cause (not normalize(null))',
      this.testEmbeddingFailureSurfacesRealCause,
    );
    await this.runTest(
      'generateEmbedding returns null and records lastError on endpoint failure',
      this.testGenerateEmbeddingRecordsLastError,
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
  new SaveEmbeddingSectionsTestSuite()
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

export { SaveEmbeddingSectionsTestSuite };
