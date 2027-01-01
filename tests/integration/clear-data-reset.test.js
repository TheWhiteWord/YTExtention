/**
 * Clear Data & Settings Reset Test Suite
 * =======================================================================
 * Drives the REAL background.js message router (handleMessage → clearData /
 * resetProviderSettings → repositories) end-to-end against real repositories
 * on an in-memory IndexedDB (tests/mocks/idb-mock.js) — the same shape as
 * sidepanel-save-roundtrip.test.js.
 *
 * Coverage:
 * - Test 1: clear-data { everything:false } empties every data store
 *   (videoEntries/collections/categories/tags/knowledgeConnections/
 *   transcriptChunks/userQueries) while studies/conversations/messages/
 *   preferences/uiState keep their rows; counts match the pre-clear data;
 *   EmbeddingService.cache + lastError are reset (no stale vectors).
 * - Test 2: get-collections after a clear re-seeds the 3 default collections.
 * - Test 3: clear-data { everything:true } also empties studies/
 *   conversations/messages; preferences + uiState still survive.
 * - Test 4: settings.reset clears BOTH saved-endpoint keys (current
 *   'aiSavedEndpoints' and legacy 'aiSavedEndPoints') and restores the
 *   blank custom profile.
 * - Test 5: clear-data clears an UNKNOWN leftover object store (old schema
 *   versions) — the mock handle's createObjectStore adds a real store, so
 *   this exercises the iterate-objectStoreNames implementation for real.
 * - Test 6 (regression): IDBDatabaseWrapper proxies objectStoreNames and
 *   _clearStore works through the wrapper — the production clear-data bug
 *   ("Cannot read properties of undefined (reading 'contains')") came from
 *   the wrapper not exposing objectStoreNames. Wrapping the mock's raw
 *   inner handle reproduces that exact code path in Node.
 *
 * Environment notes:
 * - Under setupMockIDB() the repositories get the mock handle directly (it
 *   has objectStoreNames), so the pre-fix failure mode here was a HANG
 *   (the mock's plain-object transaction never fires oncomplete), not the
 *   browser TypeError — Test 6 covers the wrapper path that production uses.
 * - ProviderProfile storage() falls back to the module-level in-memory store
 *   under Node (chrome is undefined in this process), which Test 4 uses.
 *
 * Test-only stubs (restored after the run):
 * - EmbeddingService statics (generateEmbedding/normalize/hashText/
 *   generateSectionEmbeddings) — the real ones hit the network; fakes are
 *   deterministic per-text vectors.
 * - bg._runConnectionsDiscovery — fire-and-forget, silenced.
 */

import { YouTubeCollectionsBackground, getEmbeddingCacheStats } from '../../background.js';
import { EmbeddingService } from '../../services/EmbeddingService.js';
import { IDBDatabaseWrapper } from '../../lib/idb-compat.js';
import {
  getActiveProfile,
  saveActiveProfile,
  saveCustomEndpoint,
  __testing__,
} from '../../services/ProviderProfile.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { CollectionRepository } from '../../models/CollectionRepository.js';
import { CategoryRepository } from '../../models/CategoryRepository.js';
import { TagRepository } from '../../models/TagRepository.js';
import { StudyRepository } from '../../models/StudyRepository.js';
import { KnowledgeConnectionRepository } from '../../models/KnowledgeConnectionRepository.js';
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
// vector, different texts land far apart.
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
// embedding type, and study validation requires an L2-normalized vector.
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

// Stores a clear must empty vs. stores a clear must preserve.
const DATA_STORES = [
  'videoEntries',
  'collections',
  'categories',
  'tags',
  'knowledgeConnections',
  'transcriptChunks',
  'userQueries'
];
const ALWAYS_KEPT_STORES = ['preferences', 'uiState'];
const EVERYTHING_KEPT_STORES = ['studies', 'conversations', 'messages'];

class ClearDataResetTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Clear Data & Settings Reset';

    // Initialize mock IndexedDB (Node has no native IDB) before constructing repos.
    setupMockIDB();

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). init() early-returns under Node regardless.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.videoRepo = new VideoEntryRepository();
    bg.collectionRepo = new CollectionRepository();
    bg.categoryRepo = new CategoryRepository();
    bg.tagRepo = new TagRepository();
    bg.studyRepo = new StudyRepository();
    bg.knowledgeConnectionRepo = new KnowledgeConnectionRepository();
    bg.knowledgeConnRepo = bg.knowledgeConnectionRepo; // legacy alias some paths read
    bg.repositoryInitPromise = null; // repos are already constructed
    bg._runConnectionsDiscovery = async () => {}; // silence fire-and-forget discovery
    this.bg = bg;

    // Drive the REAL message router, same shape as chrome.runtime.sendMessage.
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });

    // State shared across tests (tests run in order against one store).
    this.youtubeIdA = 'dQw4w9WgXcQ';
    this.youtubeIdB = 'Zp3vL9qW2sD';
    this.summaryA = 'A practical guide to testing JavaScript applications with modern tooling.';
    this.keepCountsBefore = {};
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

  /** Row counts for the given stores, keyed by store name. */
  async storeCounts(db, storeNames) {
    const counts = {};
    for (const name of storeNames) {
      if (!db.objectStoreNames.contains(name)) continue;
      counts[name] = (await db.getAll(name)).length;
    }
    return counts;
  }

  /**
   * Test 1: clear-data { everything:false } empties every data store —
   * including any store not on the old hardcoded list — while the keep-list
   * stores keep their rows, and both embedding caches are reset.
   */
  async testClearDataEverythingFalse() {
    // Open the DB through videoRepo FIRST: under the mock the first opener
    // runs its schema setup with oldVersion=0, which is what creates the
    // v5 stores (conversations/messages/transcriptChunks).
    const db = await this.bg.videoRepo.getDatabase();

    // Seed: 3 default collections + 1 created collection.
    const list = await this.send('get-collections', {});
    this.check(list.success === true, `get-collections failed: ${list.error}`);
    this.check(list.data.collections.length === 3, `expected 3 default collections, got ${list.data.collections.length}`);
    const defaultCollectionId = list.data.collections[0].id;

    const created = await this.send('create-collection', { name: 'Research' });
    this.check(created.success === true, `create-collection failed: ${created.error}`);

    // Seed: one video (1 tag, summary present so insights counts it).
    const save = await this.send('save-video', buildSavePayload({
      youtubeId: this.youtubeIdA,
      title: 'Reset Test Video',
      collectionIds: [defaultCollectionId],
      tags: ['javascript'],
      notes: 'Seed for clear-data test',
      summary: this.summaryA,
      category: 'Technology'
    }));
    this.check(save.success === true, `save-video failed: ${save.error}`);

    // Seed: one study via the real repository.
    const studyId = await this.bg.studyRepo.create({
      title: 'Reset Study',
      content: 'Study body kept across a partial clear.',
      sourceVideoIds: [this.youtubeIdA]
    });
    this.check(typeof studyId === 'string', 'studyRepo.create did not return an id');

    // Seed: keep-list rows written directly through the db handle.
    await db.put('preferences', { id: 'default', insightDepth: 'deep' });
    await db.put('uiState', { userId: 'me', lastActive: 1 });
    if (db.objectStoreNames.contains('conversations')) {
      await db.put('conversations', { sessionId: 's1', title: 'Kept chat' });
    }

    // Sentinels proving the embedding caches get reset by the clear.
    EmbeddingService.cache.set('sentinel', new Float32Array(4));
    EmbeddingService.lastError = new Error('sentinel failure');

    // Snapshot the keep-list counts before clearing.
    this.keepCountsBefore = await this.storeCounts(db, [...ALWAYS_KEPT_STORES, ...EVERYTHING_KEPT_STORES]);
    this.check(this.keepCountsBefore.studies === 1, `expected 1 study row before clear, got ${this.keepCountsBefore.studies}`);
    this.check(this.keepCountsBefore.preferences === 1, 'expected 1 preferences row before clear');
    this.check(this.keepCountsBefore.uiState === 1, 'expected 1 uiState row before clear');

    const res = await this.send('clear-data', { everything: false });
    this.check(res.success === true, `clear-data failed: ${res.error}`);

    // Counts describe the pre-clear data and keep the UI's expected shape
    // (src/features/settings/dataModel.ts normalizeDataClearCounts).
    const counts = res.data;
    this.check(counts.videos === 1, `expected counts.videos 1, got ${counts.videos}`);
    this.check(counts.collections === 4, `expected counts.collections 4, got ${counts.collections}`);
    this.check(counts.insights === 1, `expected counts.insights 1, got ${counts.insights}`);
    this.check(typeof counts.connections === 'number' && counts.connections >= 0, 'counts.connections should be a non-negative number');
    this.check(counts.studies === 0, `expected counts.studies 0 (not counted on partial clear), got ${counts.studies}`);

    // Both embedding caches reset; resolved model/dim untouched.
    this.check(EmbeddingService.cache.size === 0, `EmbeddingService.cache should be empty, got ${EmbeddingService.cache.size}`);
    this.check(EmbeddingService.lastError === null, 'EmbeddingService.lastError should be null after clear');
    this.check(getEmbeddingCacheStats().size === 0, 'module-level embedding cache should be empty after clear');

    // Every store present is either emptied or preserved — nothing else.
    const names = Array.from(db.objectStoreNames);
    for (const name of names) {
      const isData = DATA_STORES.includes(name);
      const isKept = [...ALWAYS_KEPT_STORES, ...EVERYTHING_KEPT_STORES].includes(name);
      this.check(isData || isKept, `unexpected store present: ${name}`);
      const rows = (await db.getAll(name)).length;
      if (isData) {
        this.check(rows === 0, `store ${name} should be empty after clear, got ${rows} rows`);
      } else {
        this.check(
          rows === this.keepCountsBefore[name],
          `store ${name} should be unchanged (${this.keepCountsBefore[name]}), got ${rows}`
        );
      }
    }
    console.log(`     ✓ clear-data cleared ${names.filter((n) => DATA_STORES.includes(n)).length} data stores, kept ${JSON.stringify(this.keepCountsBefore)}`);
  }

  /**
   * Test 2: get-collections after the clear re-seeds the 3 default collections.
   */
  async testGetCollectionsReseedsDefaults() {
    const res = await this.send('get-collections', {});
    this.check(res.success === true, `get-collections failed: ${res.error}`);

    const collections = res.data.collections;
    this.check(collections.length === 3, `expected 3 re-seeded defaults, got ${collections.length}`);
    for (const expected of ['Watch Later', 'Learning', 'Favorites']) {
      this.check(
        collections.some((c) => c.name.includes(expected)),
        `missing re-seeded default collection containing "${expected}"`
      );
    }
    this.defaultCollectionId = collections[0].id;
    console.log(`     ✓ Re-seeded defaults: ${collections.map((c) => c.name).join(', ')}`);
  }

  /**
   * Test 3: clear-data { everything:true } also empties studies/
   * conversations/messages; preferences + uiState still survive.
   */
  async testClearDataEverythingTrue() {
    const db = await this.bg.videoRepo.getDatabase();

    // Re-seed one video so the counts are meaningful (study + conversation
    // rows from Test 1 are still present — Test 1 kept them).
    const save = await this.send('save-video', buildSavePayload({
      youtubeId: this.youtubeIdB,
      title: 'Second Reset Video',
      collectionIds: [this.defaultCollectionId],
      tags: ['research'],
      summary: this.summaryA
    }));
    this.check(save.success === true, `save-video failed: ${save.error}`);

    const before = await this.storeCounts(db, ALWAYS_KEPT_STORES);
    this.check(before.preferences === 1 && before.uiState === 1, 'keep-list rows missing before full clear');

    const res = await this.send('clear-data', { everything: true });
    this.check(res.success === true, `clear-data failed: ${res.error}`);
    this.check(res.data.videos === 1, `expected counts.videos 1, got ${res.data.videos}`);
    this.check(res.data.collections === 3, `expected counts.collections 3, got ${res.data.collections}`);
    this.check(res.data.studies === 1, `expected counts.studies 1, got ${res.data.studies}`);

    for (const name of [...DATA_STORES, ...EVERYTHING_KEPT_STORES]) {
      if (!db.objectStoreNames.contains(name)) continue;
      const rows = (await db.getAll(name)).length;
      this.check(rows === 0, `store ${name} should be empty after full clear, got ${rows} rows`);
    }
    const after = await this.storeCounts(db, ALWAYS_KEPT_STORES);
    this.check(after.preferences === before.preferences, 'preferences should survive a full clear');
    this.check(after.uiState === before.uiState, 'uiState should survive a full clear');
    console.log(`     ✓ full clear emptied studies/conversations/messages; preferences=${after.preferences}, uiState=${after.uiState} preserved`);
  }

  /**
   * Test 4: settings.reset clears BOTH saved-endpoint keys (current and
   * legacy) and restores the blank custom profile. Under Node,
   * ProviderProfile storage() falls back to the module-level in-memory store
   * (chrome is undefined in this process), which __testing__._fallbackStorage
   * shares.
   */
  async testSettingsResetClearsBothEndpointKeys() {
    const storage = __testing__._fallbackStorage();

    // Seed: a current-key endpoint, a legacy-key endpoint, and an active
    // profile pointing at a real baseUrl.
    await saveCustomEndpoint({
      name: 'My Box',
      baseUrl: 'http://127.0.0.1:9999',
      model: 'lexi-8b',
      embedModel: 'embed-v1'
    });
    await storage.set({
      aiSavedEndPoints: [{ id: 'legacy_1', name: 'Old Box', baseUrl: 'http://127.0.0.1:8000' }]
    });
    await saveActiveProfile({
      preset: 'custom',
      baseUrl: 'http://127.0.0.1:9999',
      model: 'lexi-8b',
      embedModel: 'embed-v1'
    });

    const beforeProfile = await getActiveProfile();
    this.check(beforeProfile.baseUrl === 'http://127.0.0.1:9999', `expected seeded baseUrl, got ${beforeProfile.baseUrl}`);
    const beforeKeys = await storage.get(['aiSavedEndpoints', 'aiSavedEndPoints']);
    this.check(beforeKeys.aiSavedEndpoints.length === 1, 'expected 1 current-key endpoint before reset');
    this.check(beforeKeys.aiSavedEndPoints.length === 1, 'expected 1 legacy-key endpoint before reset');

    const res = await this.send('settings.reset', {});
    this.check(res.success === true, `settings.reset failed: ${res.error}`);

    const afterKeys = await storage.get(['aiSavedEndpoints', 'aiSavedEndPoints']);
    this.check(
      Array.isArray(afterKeys.aiSavedEndpoints) && afterKeys.aiSavedEndpoints.length === 0,
      `aiSavedEndpoints should be [], got ${JSON.stringify(afterKeys.aiSavedEndpoints)}`
    );
    this.check(
      Array.isArray(afterKeys.aiSavedEndPoints) && afterKeys.aiSavedEndPoints.length === 0,
      `legacy aiSavedEndPoints should be [], got ${JSON.stringify(afterKeys.aiSavedEndPoints)}`
    );

    const profile = await getActiveProfile();
    this.check(profile.preset === 'custom', `expected preset custom after reset, got ${profile.preset}`);
    this.check(profile.baseUrl === '', `expected blank baseUrl after reset, got "${profile.baseUrl}"`);
    this.check(res.data.activeProfile.baseUrl === '', 'settings.reset response should carry the blank profile');
    console.log('     ✓ both endpoint keys emptied; active profile reset to blank custom');
  }

  /**
   * Test 5: clear-data clears an UNKNOWN leftover object store (old schema
   * versions). The mock handle's createObjectStore adds a real store to the
   * schema, so this exercises the iterate-objectStoreNames implementation
   * rather than simulating it.
   */
  async testClearDataClearsUnknownLeftoverStore() {
    const db = await this.bg.videoRepo.getDatabase();

    // A store no current schema version knows about — the leftover the user
    // actually has in their live IndexedDB.
    db.createObjectStore('legacyHalfBakedV7', { keyPath: 'id' });
    await db.put('legacyHalfBakedV7', { id: 'old1', junk: 'from an old schema' });
    this.check(db.objectStoreNames.contains('legacyHalfBakedV7'), 'leftover store was not created');
    this.check((await db.getAll('legacyHalfBakedV7')).length === 1, 'leftover store should hold 1 row before clear');

    const before = await this.storeCounts(db, ALWAYS_KEPT_STORES);

    const res = await this.send('clear-data', { everything: false });
    this.check(res.success === true, `clear-data failed: ${res.error}`);

    const rows = (await db.getAll('legacyHalfBakedV7')).length;
    this.check(rows === 0, `unknown leftover store should be cleared, got ${rows} rows`);

    const after = await this.storeCounts(db, ALWAYS_KEPT_STORES);
    this.check(after.preferences === before.preferences, 'preferences should survive the leftover-store clear');
    this.check(after.uiState === before.uiState, 'uiState should survive the leftover-store clear');
    console.log('     ✓ unknown leftover store "legacyHalfBakedV7" cleared; preferences/uiState preserved');
  }

  /**
   * Test 6 (regression): IDBDatabaseWrapper must proxy objectStoreNames and
   * _clearStore must work through the wrapper. Production hits this path
   * because BaseRepository._getDatabaseNative() wraps the raw IDBDatabase;
   * before the fix, wrapper.objectStoreNames was undefined and clear-data
   * died with "Cannot read properties of undefined (reading 'contains')".
   * Wrapping the mock's raw inner handle reproduces that exact code path.
   */
  async testWrapperProxiesObjectStoreNames() {
    const rawHandle = await this.bg.videoRepo.getDatabase();
    const wrapped = new IDBDatabaseWrapper(rawHandle.db);

    this.check(
      wrapped.objectStoreNames !== undefined,
      'IDBDatabaseWrapper must proxy objectStoreNames (production clear-data root cause)'
    );
    this.check(
      wrapped.objectStoreNames.contains('videoEntries') === true,
      'proxied objectStoreNames.contains should see videoEntries'
    );
    this.check(wrapped.version === rawHandle.db.version, 'wrapper should proxy version');

    // Clear through the wrapper, exactly like clearData does in production.
    await rawHandle.put('videoEntries', { videoEntryId: 'wrap-probe', title: 'Wrapper probe' });
    this.check((await rawHandle.getAll('videoEntries')).length === 1, 'probe row was not written');

    await this.bg._clearStore(wrapped, 'videoEntries');
    this.check(
      (await rawHandle.getAll('videoEntries')).length === 0,
      'clearing through the wrapper did not empty the store'
    );
    console.log('     ✓ wrapper proxies objectStoreNames; _clearStore works through the wrapper');
  }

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
  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    // Deterministic offline fakes for the network-bound embedding statics.
    this._patchEmbeddingStatics();
    try {
      await this.runTest('Test 1: clear-data (everything:false) empties data stores, keeps studies/chat/preferences/uiState, resets embedding caches', this.testClearDataEverythingFalse);
      await this.runTest('Test 2: get-collections after clear re-seeds the 3 default collections', this.testGetCollectionsReseedsDefaults);
      await this.runTest('Test 3: clear-data (everything:true) also empties studies/conversations/messages; preferences/uiState survive', this.testClearDataEverythingTrue);
      await this.runTest('Test 4: settings.reset clears current + legacy endpoint keys and restores the blank profile', this.testSettingsResetClearsBothEndpointKeys);
      await this.runTest('Test 5: clear-data clears an unknown leftover object store from an old schema', this.testClearDataClearsUnknownLeftoverStore);
      await this.runTest('Test 6: IDBDatabaseWrapper proxies objectStoreNames and _clearStore works through it (production regression)', this.testWrapperProxiesObjectStoreNames);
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
export { ClearDataResetTestSuite };

// CLI execution
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('clear-data-reset.test.js')) {
  const suite = new ClearDataResetTestSuite();
  suite.runAllTests().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(error => {
    console.error('❌ Test suite crashed:', error);
    process.exit(1);
  });
}
