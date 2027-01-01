/**
 * Sidepanel Save Round-Trip Test Suite
 * =======================================================================
 * Drives the REAL background.js message router (handleMessage → saveVideo →
 * repositories) end-to-end against real repositories on an in-memory
 * IndexedDB (tests/mocks/idb-mock.js). No mocked bridge, no re-implemented
 * pipeline — this closes the "unverified save path" risk for the sidepanel
 * save flow in an environment with no Chrome binary.
 *
 * Coverage:
 * - Test 1: get-collections seeds the 3 default collections on an empty store
 * - Test 2: create-collection + get-collections reflects it
 * - Test 3: save-video (valid sidepanel payload, with summary) persists
 * - Test 4: library.list returns the saved video with its collection
 * - Test 5: video.get returns the entry with the summary intact
 * - Test 6: check-video-saved reports saved=true with the entryId
 * - Test 7: duplicate save-video updates in place (no duplicate entry)
 * - Test 8: save-video with empty collections is rejected
 * - Test 9: second video into the created collection; library.list totals 2
 * - Test 10: save-video with aiInsights.sections (3 RS leaves) persists
 *   entry.sections with L2 embeddings (Float32Array, dim, contentHash) + L1
 * - Test 11: video.delete (the bridge kind the new video entry page sends)
 *   removes a saved entry; library.list total drops, video.get and
 *   check-video-saved confirm the removal
 * - Test 12: video.delete with an unknown id / missing payload is rejected
 *
 * Test-only stubs (restored after the run):
 * - EmbeddingService statics (generateEmbedding/normalize/hashText/
 *   generateSectionEmbeddings) — the real ones hit the network; fakes are
 *   deterministic per-text vectors so category/tag semantic dedup (cosine
 *   threshold 0.93) never false-matches distinct names.
 * - bg._runConnectionsDiscovery — fire-and-forget, silenced.
 */

import { YouTubeCollectionsBackground } from '../../background.js';
import { EmbeddingService } from '../../services/EmbeddingService.js';
import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { CollectionRepository } from '../../models/CollectionRepository.js';
import { KnowledgeConnectionRepository } from '../../models/KnowledgeConnectionRepository.js';
import { StudyRepository } from '../../models/StudyRepository.js';
import { setupMockIDB } from '../mocks/idb-mock.js';

// --- Deterministic offline embedding fakes (test-only) ---------------------

const FAKE_EMBEDDING_DIM = 64;

function fakeHash(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// mulberry32 PRNG seeded by the text hash — same text always yields the same
// vector, different texts land far apart (worst pairwise |cos| ≈ 0.32 for the
// strings this suite embeds, well under the 0.93 tag dedup threshold).
function fakeEmbedding(text) {
  const vec = new Float32Array(FAKE_EMBEDDING_DIM);
  let seed = fakeHash(text) || 1;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < FAKE_EMBEDDING_DIM; i++) {
    vec[i] = rand() * 2 - 1;
  }
  return vec;
}

// Must return a Float32Array: the Category/Tag model factories reject any other
// embedding type, and getAllWithEmbeddings filters on `instanceof Float32Array`.
function fakeNormalize(embedding) {
  let sumSquares = 0;
  for (let i = 0; i < embedding.length; i++) {
    sumSquares += embedding[i] * embedding[i];
  }
  const magnitude = Math.sqrt(sumSquares);
  if (magnitude === 0 || !isFinite(magnitude)) {
    throw new Error('Zero vector cannot be normalized');
  }
  const normalized = new Float32Array(embedding.length);
  for (let i = 0; i < embedding.length; i++) {
    normalized[i] = embedding[i] / magnitude;
  }
  return normalized;
}

// Payload shaped exactly like src/features/video/api/newVideo.ts
// buildNewVideoSaveData() produces for the sidepanel save flow.
function buildSavePayload({
  youtubeId,
  title,
  collectionIds,
  tags = [],
  notes = '',
  summary = null,
  category = null,
  sections = null,
  channelTitle = 'Test Channel'
}) {
  return {
    metadata: {
      youtubeId,
      canonicalUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      title,
      channelTitle,
      publishedAt: '2025-01-15T10:00:00Z',
      durationSeconds: 612,
      thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg`,
      transcript: [
        { start: 0, end: 5.2, text: 'Welcome to the video.' },
        { start: 5.2, end: 11.0, text: 'Today we cover the topic in depth.' }
      ],
      chapters: null
    },
    userInputs: {
      collections: [...collectionIds],
      tags: [...tags],
      notes
    },
    aiInsights: {
      summary,
      sections,
      suggestedCategory: category,
      generatedTags: [...tags],
      directionalSummaries: {
        technical: null,
        educational: null,
        business: null,
        research: null,
        personal: null,
        creative: null
      },
      confidence: summary ? 0.9 : 0,
      processingStatus: summary ? 'complete' : 'offline',
      lastProcessed: summary ? '2025-01-15T10:05:00Z' : null,
      ollamaModel: null,
      promptVersion: null,
      errorMessage: null
    }
  };
}

class SidepanelSaveRoundtripTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Sidepanel Save Round-Trip';

    // Initialize mock IndexedDB (Node has no native IDB) before constructing repos.
    setupMockIDB();

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). init() early-returns under Node regardless.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.videoRepo = new VideoEntryRepository();
    bg.collectionRepo = new CollectionRepository();
    bg.repositoryInitPromise = null; // repos are already constructed
    bg._runConnectionsDiscovery = async () => {}; // silence fire-and-forget discovery
    // Real connection repo on the same mock IDB — the video.delete path
    // cascades through it (deleteConnectionsForVideo); its store auto-creates
    // in the mock, so no stub is needed.
    bg.knowledgeConnRepo = new KnowledgeConnectionRepository();
    bg.studyRepo = new StudyRepository();
    // save-study routes through the orchestrator; bind the REAL saveStudy to a
    // minimal facade with the real repos so the study is genuinely persisted.
    bg.pipelineOrchestrator = {
      videoEntryRepo: bg.videoRepo,
      studyRepo: bg.studyRepo,
      saveStudy: (data) =>
        PipelineOrchestrator.prototype.saveStudy.call({ studyRepo: bg.studyRepo }, data)
    };
    this.bg = bg;

    // Drive the REAL message router, same shape as chrome.runtime.sendMessage.
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });

    // State shared across tests (tests run in order against one store).
    this.defaultCollectionId = null;
    this.researchCollectionId = null;
    this.videoAId = null;
    this.videoBId = null;
    this.youtubeIdA = 'dQw4w9WgXcQ';
    this.summaryA = 'A practical guide to testing JavaScript applications with modern tooling.';
    this.summaryB = 'Research methods for longitudinal studies in cognitive science.';
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      await testFunction.call(this);
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  check(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  /**
   * Test 1: get-collections on an empty store seeds the 3 default collections.
   */
  async testGetCollectionsSeedsDefaults() {
    const res = await this.send('get-collections', {});
    this.check(res.success === true, `get-collections failed: ${res.error}`);

    const collections = res.data.collections;
    this.check(Array.isArray(collections), 'collections should be an array');
    this.check(collections.length === 3, `expected 3 default collections, got ${collections.length}`);

    for (const c of collections) {
      this.check(typeof c.id === 'string' && c.id.length > 0, 'collection id should be a non-empty string');
      this.check(typeof c.name === 'string', 'collection name should be a string');
    }

    for (const expected of ['Watch Later', 'Learning', 'Favorites']) {
      this.check(
        collections.some((c) => c.name.includes(expected)),
        `missing default collection containing "${expected}"`
      );
    }

    this.defaultCollectionId = collections.find((c) => c.name.includes('Watch Later')).id;
    console.log(`     ✓ Seeded defaults: ${collections.map((c) => c.name).join(', ')}`);
  }

  /**
   * Test 2: create-collection adds "Research"; get-collections then returns 4.
   */
  async testCreateCollection() {
    const res = await this.send('create-collection', { name: 'Research' });
    this.check(res.success === true, `create-collection failed: ${res.error}`);
    this.check(res.data.collection.name === 'Research', 'created collection name mismatch');
    this.check(
      typeof res.data.collection.id === 'string' && res.data.collection.id.length > 0,
      'created collection should have an id'
    );
    this.researchCollectionId = res.data.collection.id;

    const list = await this.send('get-collections', {});
    this.check(list.success === true, `get-collections failed: ${list.error}`);
    this.check(list.data.collections.length === 4, `expected 4 collections, got ${list.data.collections.length}`);
    this.check(
      list.data.collections.some((c) => c.id === this.researchCollectionId),
      'created collection missing from get-collections'
    );
    console.log(`     ✓ Research collection created: ${this.researchCollectionId}`);
  }

  /**
   * Test 3: save-video with a valid sidepanel payload (summary present, so the
   * embedding path runs against the stubbed EmbeddingService) persists an entry.
   */
  async testSaveVideoHappyPath() {
    const payload = buildSavePayload({
      youtubeId: this.youtubeIdA,
      title: 'Original Title',
      collectionIds: [this.defaultCollectionId],
      tags: ['javascript', 'testing'],
      notes: 'First save',
      summary: this.summaryA,
      category: 'Technology'
    });

    const res = await this.send('save-video', payload);
    this.check(res.success === true, `save-video failed: ${res.error}`);

    const video = res.data.video;
    this.check(video && typeof video.videoEntryId === 'string', 'save response missing video.videoEntryId');
    this.videoAId = video.videoEntryId;

    // Proves the stubbed embedding path ran (real service would need network).
    this.check(video.embeddingDim === FAKE_EMBEDDING_DIM, `expected stubbed embedding dim ${FAKE_EMBEDDING_DIM}, got ${video.embeddingDim}`);
    this.check(
      Array.isArray(video.collections) && video.collections.includes(this.defaultCollectionId),
      'saved entry missing the default collection id'
    );
    console.log(`     ✓ Saved videoEntryId: ${this.videoAId} (embeddingDim ${video.embeddingDim})`);
  }

  /**
   * Test 4: library.list returns total 1 with the saved video and its collection.
   */
  async testLibraryListAfterSave() {
    const res = await this.send('library.list', {});
    this.check(res.success === true, `library.list failed: ${res.error}`);
    this.check(res.data.total === 1, `expected total 1, got ${res.data.total}`);

    const item = res.data.items[0];
    this.check(item.videoEntryId === this.videoAId, 'library item videoEntryId mismatch');
    this.check(item.youtubeId === this.youtubeIdA, 'library item youtubeId mismatch');
    this.check(
      Array.isArray(item.collections) && item.collections.includes(this.defaultCollectionId),
      'library item missing the saved collection id'
    );
    console.log(`     ✓ library.list total 1, collections: ${JSON.stringify(item.collections)}`);
  }

  /**
   * Test 5: video.get returns the entry with the summary intact.
   * NOTE: the router reads payload.videoId (background.js case 'video.get').
   */
  async testVideoGetReturnsEntry() {
    const res = await this.send('video.get', { videoId: this.videoAId });
    this.check(res.success === true, `video.get failed: ${res.error}`);
    this.check(res.data.videoEntryId === this.videoAId, 'video.get returned wrong entry');
    this.check(
      res.data.aiInsights && res.data.aiInsights.summary === this.summaryA,
      'summary not intact on fetched entry'
    );
    console.log(`     ✓ video.get returned entry with summary intact`);
  }

  /**
   * Test 6: check-video-saved reports saved=true with the entryId.
   */
  async testCheckVideoSaved() {
    const res = await this.send('check-video-saved', { videoId: this.youtubeIdA });
    this.check(res.success === true, `check-video-saved failed: ${res.error}`);
    this.check(res.data.saved === true, 'expected data.saved === true');
    this.check(res.data.entryId === this.videoAId, `expected entryId ${this.videoAId}, got ${res.data.entryId}`);
    console.log(`     ✓ check-video-saved: saved=true, entryId=${res.data.entryId}`);
  }

  /**
   * Test 7: duplicate save-video (same youtubeId, different title) updates the
   * existing entry in place — no duplicate row.
   */
  async testDuplicateSaveUpdatesInPlace() {
    const payload = buildSavePayload({
      youtubeId: this.youtubeIdA,
      title: 'Updated Title',
      collectionIds: [this.defaultCollectionId],
      tags: ['javascript', 'testing'],
      notes: 'Second save (update)',
      summary: this.summaryA,
      category: 'Technology'
    });

    const res = await this.send('save-video', payload);
    this.check(res.success === true, `duplicate save-video failed: ${res.error}`);
    this.check(
      res.data.video.videoEntryId === this.videoAId,
      `update path should reuse videoEntryId ${this.videoAId}, got ${res.data.video.videoEntryId}`
    );

    const list = await this.send('library.list', {});
    this.check(list.data.total === 1, `expected total still 1, got ${list.data.total}`);

    const got = await this.send('video.get', { videoId: this.videoAId });
    this.check(got.success === true, `video.get failed: ${got.error}`);
    this.check(got.data.title === 'Updated Title', `expected updated title, got "${got.data.title}"`);
    console.log(`     ✓ Duplicate save updated in place (total still 1, title "${got.data.title}")`);
  }

  /**
   * Test 8: save-video with userInputs.collections = [] is rejected.
   */
  async testSaveVideoRejectsEmptyCollections() {
    const payload = buildSavePayload({
      youtubeId: 'kJ8pQ2mN7xR',
      title: 'No Collection Video',
      collectionIds: [],
      summary: null
    });

    const res = await this.send('save-video', payload);
    this.check(res.success === false, 'expected success:false for empty collections');
    this.check(
      typeof res.error === 'string' && res.error.toLowerCase().includes('collections'),
      `error should mention collections, got: ${res.error}`
    );

    // Rejected save must not have persisted anything.
    const list = await this.send('library.list', {});
    this.check(list.data.total === 1, `rejected save changed library total (got ${list.data.total})`);
    console.log(`     ✓ Rejected with: ${res.error}`);
  }

  /**
   * Test 9: a second, different video saves into the created "Research"
   * collection; library.list totals 2 and each item's collections match.
   */
  async testSecondVideoIntoResearchCollection() {
    const payload = buildSavePayload({
      youtubeId: 'Zp3vL9qW2sD',
      title: 'Second Video',
      collectionIds: [this.researchCollectionId],
      tags: ['research', 'methods'],
      notes: 'Saved into Research',
      summary: this.summaryB,
      category: 'Science'
    });

    const res = await this.send('save-video', payload);
    this.check(res.success === true, `second save-video failed: ${res.error}`);
    this.videoBId = res.data.video.videoEntryId;
    this.check(this.videoBId !== this.videoAId, 'second video should get its own videoEntryId');

    const list = await this.send('library.list', {});
    this.check(list.success === true, `library.list failed: ${list.error}`);
    this.check(list.data.total === 2, `expected total 2, got ${list.data.total}`);

    const itemA = list.data.items.find((i) => i.videoEntryId === this.videoAId);
    const itemB = list.data.items.find((i) => i.videoEntryId === this.videoBId);
    this.check(itemA && itemB, 'library.list missing one of the saved videos');
    this.check(
      JSON.stringify(itemA.collections) === JSON.stringify([this.defaultCollectionId]),
      `video A collections mismatch: ${JSON.stringify(itemA.collections)}`
    );
    this.check(
      JSON.stringify(itemB.collections) === JSON.stringify([this.researchCollectionId]),
      `video B collections mismatch: ${JSON.stringify(itemB.collections)}`
    );
    console.log(`     ✓ library.list total 2; A→default, B→Research (${this.researchCollectionId})`);
  }

  /**
   * Test 10: save-video whose aiInsights.sections carries 3 RS leaf-shaped
   * sections (the shape newVideo.ts buildNewVideoSaveData now forwards) persists
   * them to entry.sections with L2 embeddings attached, plus the L1 top-level
   * embedding — the embedding workstream's regen source.
   */
  async testSaveVideoWithSectionsPersistsL2Embeddings() {
    const sections = [
      {
        chapterTitle: 'Introduction',
        chapterIndex: 0,
        title: 'Introduction',
        text: 'Welcome and overview of the topic.',
        entities: ['javascript'],
        keyPoints: ['testing matters'],
        segStart: 0,
        segEnd: 30
      },
      {
        chapterTitle: 'Introduction',
        chapterIndex: 0,
        title: 'Core mechanism',
        text: 'Deep dive into the core mechanism.',
        entities: [],
        keyPoints: [],
        segStart: 30,
        segEnd: 90
      },
      {
        chapterTitle: null,
        chapterIndex: 1,
        title: null,
        text: 'Closing thoughts and next steps.'
      }
    ];

    const payload = buildSavePayload({
      youtubeId: 'L2sections1',
      title: 'Video With Sections',
      collectionIds: [this.defaultCollectionId],
      tags: ['sections'],
      summary: 'A summary whose leaves carry L2 embeddings.',
      category: 'Technology',
      sections
    });

    const res = await this.send('save-video', payload);
    this.check(res.success === true, `save-video with sections failed: ${res.error}`);
    const videoId = res.data.video.videoEntryId;

    const got = await this.send('video.get', { videoId });
    this.check(got.success === true, `video.get failed: ${got.error}`);
    const entry = got.data;

    this.check(
      Array.isArray(entry.sections) && entry.sections.length === 3,
      `expected 3 persisted sections, got ${Array.isArray(entry.sections) ? entry.sections.length : typeof entry.sections}`
    );
    entry.sections.forEach((section, i) => {
      this.check(
        section.embedding instanceof Float32Array,
        `section ${i} embedding should be a Float32Array, got ${section.embedding?.constructor?.name}`
      );
      this.check(
        section.embedding.length === FAKE_EMBEDDING_DIM,
        `section ${i} embedding dim ${section.embedding.length}, expected ${FAKE_EMBEDDING_DIM}`
      );
      this.check(
        section.embeddingDim === FAKE_EMBEDDING_DIM,
        `section ${i} embeddingDim ${section.embeddingDim}, expected ${FAKE_EMBEDDING_DIM}`
      );
      this.check(
        typeof section.contentHash === 'string' && section.contentHash.length > 0,
        `section ${i} contentHash should be a non-empty string, got ${typeof section.contentHash}`
      );
      this.check(
        typeof section.text === 'string' && section.text.length > 0,
        `section ${i} lost its text`
      );
    });

    // L1 top-level summary embedding must exist alongside the L2 leaves.
    this.check(
      entry.embedding instanceof Float32Array && entry.embedding.length === FAKE_EMBEDDING_DIM,
      'L1 top-level embedding missing or wrong dim'
    );
    console.log(`     ✓ 3 sections persisted with L2 embeddings (dim ${FAKE_EMBEDDING_DIM}) + L1 embedding`);
  }

  /**
   * Test 11: video.delete — the bridge kind src/features/video/api/video.ts
   * deleteVideoDetail sends from the new video entry page — removes a saved
   * entry end-to-end: save → delete → library.list total drops by 1, and
   * video.get / check-video-saved confirm the removal.
   */
  async testVideoDeleteRoundTrip() {
    const youtubeId = 'Del3t3R0und';
    const payload = buildSavePayload({
      youtubeId,
      title: 'Delete Round-Trip Video',
      collectionIds: [this.defaultCollectionId],
      tags: ['delete-me'],
      notes: 'Saved then deleted in Test 11',
      summary: 'A video saved only to be deleted by the round-trip test.',
      category: 'Technology'
    });

    const saved = await this.send('save-video', payload);
    this.check(saved.success === true, `save-video failed: ${saved.error}`);
    const entryId = saved.data.video.videoEntryId;

    const before = await this.send('library.list', {});
    this.check(before.success === true, `library.list failed: ${before.error}`);

    const res = await this.send('video.delete', { videoId: entryId });
    this.check(res.success === true, `video.delete failed: ${res.error}`);
    this.check(
      res.data && res.data.videoId === entryId,
      `video.delete data.videoId mismatch: ${JSON.stringify(res.data)}`
    );
    this.check(res.data.deleted === true, `expected data.deleted === true, got ${res.data && res.data.deleted}`);

    const after = await this.send('library.list', {});
    this.check(after.success === true, `library.list failed: ${after.error}`);
    this.check(
      after.data.total === before.data.total - 1,
      `expected total ${before.data.total - 1} after delete, got ${after.data.total}`
    );

    const got = await this.send('video.get', { videoId: entryId });
    this.check(got.success === false, `video.get should fail after delete, got success:${got.success}`);

    const savedCheck = await this.send('check-video-saved', { videoId: youtubeId });
    this.check(savedCheck.success === true, `check-video-saved failed: ${savedCheck.error}`);
    this.check(
      savedCheck.data.saved === false,
      `expected data.saved === false after delete, got ${savedCheck.data.saved}`
    );
    console.log(`     ✓ video.delete removed ${entryId}; library total ${before.data.total} → ${after.data.total}`);
  }

  /**
   * Test 12: video.delete rejects an unknown videoId (not found) and a
   * missing payload, both with success:false.
   */
  async testVideoDeleteRejectsUnknownAndMissing() {
    const unknown = await this.send('video.delete', { videoId: 'no-such-entry-id' });
    this.check(unknown.success === false, `expected success:false for unknown id, got ${unknown.success}`);
    this.check(
      typeof unknown.error === 'string' && unknown.error.toLowerCase().includes('not found'),
      `error should mention not found, got: ${unknown.error}`
    );

    const missing = await this.send('video.delete');
    this.check(missing.success === false, `expected success:false for missing payload, got ${missing.success}`);
    this.check(
      typeof missing.error === 'string' && missing.error.length > 0,
      `expected an error message for missing payload, got: ${missing.error}`
    );
    console.log(`     ✓ Unknown id rejected with: "${unknown.error}"; missing payload rejected with: "${missing.error}"`);
  }

  // --- EmbeddingService static patching (test-only, restored after run) -----

  _patchEmbeddingStatics() {
    this._originalStatics = {
      generateEmbedding: EmbeddingService.generateEmbedding,
      normalize: EmbeddingService.normalize,
      hashText: EmbeddingService.hashText,
      generateSectionEmbeddings: EmbeddingService.generateSectionEmbeddings
    };
    EmbeddingService.generateEmbedding = async (text) => fakeEmbedding(text);
    EmbeddingService.normalize = (embedding) => fakeNormalize(embedding);
    EmbeddingService.hashText = (text) => fakeHash(text).toString(16);
    EmbeddingService.generateSectionEmbeddings = async (sections) =>
      sections.map((section) => fakeNormalize(fakeEmbedding(section.text)));
  }

  _restoreEmbeddingStatics() {
    Object.assign(EmbeddingService, this._originalStatics);
  }

  /**
   * Test runner
   */
  /**
   * Test 13: save-study accepts entry UUIDs AND raw youtubeIds as sources,
   * answers with the bridge `data` envelope, and persists youtubeIds.
   */
  async testSaveStudyResolvesSourceIdsAndEnvelope() {
    const res = await this.send('save-study', {
      title: 'Study from two videos',
      content: 'Synthesis of both sources.',
      sourceVideoIds: [this.videoAId, 'Zp3vL9qW2sD', 'no-such-id']
    });
    this.check(res.success === true, `save-study failed: ${res.error || res.message}`);
    this.check(
      typeof res.data?.studyId === 'string' && res.data.studyId.length > 0,
      `expected data.studyId, got ${JSON.stringify(res.data)}`
    );
    const study = await this.bg.studyRepo.get(res.data.studyId);
    this.check(study, 'study should be persisted');
    this.check(
      JSON.stringify(study.sourceVideoIds) === JSON.stringify([this.youtubeIdA, 'Zp3vL9qW2sD']),
      `expected sourceVideoIds [${this.youtubeIdA}, Zp3vL9qW2sD], got ${JSON.stringify(study.sourceVideoIds)}`
    );

    const bad = await this.send('save-study', { title: 'No content' });
    this.check(bad.success === false, `expected success:false without content, got ${bad.success}`);
    this.check(
      typeof bad.error === 'string' && bad.error.length > 0,
      `expected an error message on failure, got: ${bad.error}`
    );
  }

  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    // Deterministic offline fakes for the network-bound embedding statics.
    this._patchEmbeddingStatics();
    try {
      await this.runTest('Test 1: get-collections seeds 3 default collections on empty store', this.testGetCollectionsSeedsDefaults);
      await this.runTest('Test 2: create-collection adds Research; get-collections returns 4', this.testCreateCollection);
      await this.runTest('Test 3: save-video persists entry via real router (stubbed embeddings)', this.testSaveVideoHappyPath);
      await this.runTest('Test 4: library.list returns the saved video with its collection', this.testLibraryListAfterSave);
      await this.runTest('Test 5: video.get returns the entry with summary intact', this.testVideoGetReturnsEntry);
      await this.runTest('Test 6: check-video-saved reports saved=true with entryId', this.testCheckVideoSaved);
      await this.runTest('Test 7: duplicate save-video updates in place (no duplicate)', this.testDuplicateSaveUpdatesInPlace);
      await this.runTest('Test 8: save-video with empty collections is rejected', this.testSaveVideoRejectsEmptyCollections);
      await this.runTest('Test 9: second video into Research collection; library.list totals 2', this.testSecondVideoIntoResearchCollection);
      await this.runTest('Test 10: save-video with aiInsights.sections persists L2 section embeddings + L1', this.testSaveVideoWithSectionsPersistsL2Embeddings);
      await this.runTest('Test 11: video.delete removes a saved entry (delete round-trip)', this.testVideoDeleteRoundTrip);
      await this.runTest('Test 12: video.delete rejects unknown id and missing payload', this.testVideoDeleteRejectsUnknownAndMissing);
      await this.runTest('Test 13: save-study resolves entry UUIDs + raw youtubeIds and answers with the data envelope', this.testSaveStudyResolvesSourceIdsAndEnvelope);
    } finally {
      this._restoreEmbeddingStatics();
    }

    return this.getSummary();
  }

  getSummary() {
    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
    const successRate = this.results.length > 0 ? this.passed / this.results.length : 0;

    console.log('\n' + '='.repeat(50));
    console.log(`📊 ${this.category} Summary`);
    console.log(`Total: ${this.results.length} | Passed: ${this.passed} | Failed: ${this.failed}`);
    console.log(`Success Rate: ${Math.round(successRate * 100)}%`);
    console.log(`Duration: ${duration}s`);

    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.results
        .filter(r => !r.passed)
        .forEach(r => console.log(`   - ${r.testName}: ${r.message}`));
    }

    return {
      category: this.category,
      total: this.results.length,
      passed: this.passed,
      failed: this.failed,
      duration: parseFloat(duration),
      successRate,
      results: this.results
    };
  }
}

// Export for test runner
export { SidepanelSaveRoundtripTestSuite };

// CLI execution
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('sidepanel-save-roundtrip.test.js')) {
  const suite = new SidepanelSaveRoundtripTestSuite();
  suite.runAllTests().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(error => {
    console.error('❌ Test suite crashed:', error);
    process.exit(1);
  });
}
