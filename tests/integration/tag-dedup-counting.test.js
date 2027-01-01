/**
 * Tag Dedup & Counting Test Suite
 * =======================================================================
 * Regression tests for the duplicate-tag-resolution bug seen in live save
 * logs: a save whose payload carries the same tag NAMES in both
 * userInputs.tags and aiInsights.generatedTags (the new UI does this) used to
 * resolve each name twice — duplicate IDs in entry.tags /
 * aiInsights.suggestedTagIds and inflated tag usageCount (one tag went 0->8
 * in a single save). VideoEntryRepository now dedupes input refs and resolved
 * IDs and shares one counted-ids Set across both lists, so each tag is
 * created and usage-counted exactly once per save.
 *
 * Also pins the raised semantic-dedup threshold (TAG_DEDUP_THRESHOLD 0.85 ->
 * 0.93, user decision 2027-01-01): at 0.85, short tag phrases over-merged with
 * 768-dim embeddings ('fireworks-ban' -> 'fireworks-safety' at cosine 0.866).
 *
 * Runs the REAL VideoEntryRepository + TagRepository + CategoryRepository
 * against the in-memory IndexedDB mock (tests/mocks/idb-mock.js). The
 * EmbeddingService statics (generateEmbedding/normalize/hashText) are stubbed
 * with deterministic vectors — mulberry32 seeded per text for unrelated names,
 * plus hand-crafted unit vectors whose cosine against a base vector is exact
 * by construction — so threshold behavior is asserted precisely. Stubs are
 * restored in a finally block.
 *
 * Coverage:
 * - Test 1: same names in userInputs.tags and aiInsights.generatedTags ->
 *   2 unique IDs in each list (order preserved, no duplicates), usageCount 1
 * - Test 2: semantic dedup within one list -> both names resolve to the same
 *   ID, suggestedTagIds carries it once, usageCount 1 (not 2)
 * - Test 3: threshold boundary — cosine ~0.87 (between old 0.85 and new 0.93)
 *   does NOT merge; cosine ~0.95 does merge (asserted via tagRepo.getAll())
 * - Test 4: duplicate names within one list -> one ID, usageCount 1
 */

import { EmbeddingService } from '../../services/EmbeddingService.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { CategoryRepository } from '../../models/CategoryRepository.js';
import { TagRepository } from '../../models/TagRepository.js';
import mockIDB, { setupMockIDB } from '../mocks/idb-mock.js';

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
// vector, different texts land far apart (worst pairwise |cos| well under the
// 0.93 dedup threshold), so unrelated names never false-match.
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

// Must return a Float32Array: the Tag model factory rejects any other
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

// Base vector for the crafted-similarity cases: cosine(v, baseVector()) is
// exactly v[0] for any unit v whose remaining mass sits in dimension 1.
function baseVector() {
  const vec = new Float32Array(FAKE_EMBEDDING_DIM);
  vec[0] = 1;
  return vec;
}

// Unit vector whose cosine against baseVector() is exactly `cos` (up to
// float32 rounding, ~1e-7 — far inside the 0.87/0.93/0.95 assertion margins).
function unitVectorWithCosine(cos) {
  const vec = new Float32Array(FAKE_EMBEDDING_DIM);
  vec[0] = cos;
  vec[1] = Math.sqrt(1 - cos * cos);
  return vec;
}

class TagDedupCountingTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Tag Dedup & Counting';

    // Initialize mock IndexedDB (Node has no native IDB) before constructing repos.
    setupMockIDB();

    // Real repositories against the mock store.
    this.videoRepo = new VideoEntryRepository();
    this.categoryRepo = new CategoryRepository();
    this.tagRepo = new TagRepository();

    // Per-text embedding overrides for the crafted-similarity cases; anything
    // not overridden gets the deterministic mulberry32 vector.
    this.embeddingOverrides = new Map();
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
   * Reset the mock store and the embedding overrides so each test runs
   * against an empty database.
   */
  resetStore() {
    mockIDB.cleanup();
    this.embeddingOverrides.clear();
  }

  /**
   * Minimal valid create() input (mirrors the repository-input shape the
   * save flow produces: tag NAMES in tags / aiInsights.generatedTags).
   */
  buildInput({ youtubeId, tags = [], generatedTags = [] }) {
    return {
      youtubeId,
      canonicalUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      title: `Dedup counting test ${youtubeId}`,
      channelTitle: 'Test Channel',
      publishedAt: '2025-01-15T10:00:00Z',
      durationSeconds: 612,
      thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg`,
      tags: [...tags],
      collections: [],
      notes: '',
      aiInsights: {
        summary: 'Dedup counting test summary.',
        suggestedCategory: null,
        generatedTags: [...generatedTags],
        confidence: 0.9,
        processingStatus: 'complete'
      }
    };
  }

  /**
   * Test 1: the live-log bug — the same tag names in both userInputs.tags and
   * aiInsights.generatedTags must resolve once per save: entry.tags and
   * aiInsights.suggestedTagIds each hold the 2 unique IDs (order preserved, no
   * duplicates) and each tag's usageCount is exactly 1.
   */
  async testSameNamesInBothListsCountedOnce() {
    this.resetStore();

    const entry = await this.videoRepo.create(this.buildInput({
      youtubeId: 'dedup-both-lists',
      tags: ['alpha', 'beta'],
      generatedTags: ['alpha', 'beta']
    }));

    const tagIds = entry.tags;
    const suggestedTagIds = entry.aiInsights.suggestedTagIds;

    this.check(Array.isArray(tagIds) && tagIds.length === 2, `entry.tags should hold 2 ids, got ${JSON.stringify(tagIds)}`);
    this.check(new Set(tagIds).size === 2, `entry.tags contains duplicate ids: ${JSON.stringify(tagIds)}`);
    this.check(Array.isArray(suggestedTagIds) && suggestedTagIds.length === 2, `suggestedTagIds should hold 2 ids, got ${JSON.stringify(suggestedTagIds)}`);
    this.check(new Set(suggestedTagIds).size === 2, `suggestedTagIds contains duplicate ids: ${JSON.stringify(suggestedTagIds)}`);
    this.check(
      JSON.stringify(tagIds) === JSON.stringify(suggestedTagIds),
      `entry.tags and suggestedTagIds should match, got ${JSON.stringify(tagIds)} vs ${JSON.stringify(suggestedTagIds)}`
    );

    // Order preserved: first resolved name -> first id.
    const alpha = await this.tagRepo.findByName('alpha');
    const beta = await this.tagRepo.findByName('beta');
    this.check(alpha && beta, 'tags alpha/beta should exist');
    this.check(tagIds[0] === alpha.tagId && tagIds[1] === beta.tagId, 'entry.tags order not preserved');

    // Each tag created and usage-counted exactly once for the whole save.
    this.check(alpha.usageCount === 1, `alpha usageCount should be 1, got ${alpha.usageCount}`);
    this.check(beta.usageCount === 1, `beta usageCount should be 1, got ${beta.usageCount}`);
    this.check((await this.tagRepo.getAll()).length === 2, 'exactly 2 tags should exist');

    console.log(`     ✓ entry.tags = suggestedTagIds = [${tagIds.map(id => id.slice(0, 8)).join(', ')}], usageCounts 1/1`);
  }

  /**
   * Test 2: semantic dedup within one list. An existing tag 'fireworks-safety'
   * holds the base vector; the payload names ['fireworks-safety',
   * 'new-years-eve-fireworks'] where the second name's stub embedding has
   * cosine ~0.95 against it (above the 0.93 threshold). Both names must resolve
   * to the SAME id, suggestedTagIds carries that id ONCE, and usageCount is 1
   * (not 2 — the semantic reuse must not double-count).
   */
  async testSemanticDedupWithinOneListCountedOnce() {
    this.resetStore();

    this.embeddingOverrides.set('fireworks-safety', baseVector());
    const existing = await this.tagRepo.create({ name: 'fireworks-safety' });
    this.check(existing.usageCount === 0, 'fresh tag should start at usageCount 0');

    this.embeddingOverrides.set('new-years-eve-fireworks', unitVectorWithCosine(0.95));
    const entry = await this.videoRepo.create(this.buildInput({
      youtubeId: 'dedup-semantic',
      tags: [],
      generatedTags: ['fireworks-safety', 'new-years-eve-fireworks']
    }));

    const suggestedTagIds = entry.aiInsights.suggestedTagIds;
    this.check(suggestedTagIds.length === 1, `suggestedTagIds should hold the shared id once, got ${JSON.stringify(suggestedTagIds)}`);
    this.check(suggestedTagIds[0] === existing.tagId, 'both names should resolve to the existing tag id');

    const tag = await this.tagRepo.findById(existing.tagId);
    this.check(tag.usageCount === 1, `usageCount should be 1 (not 2), got ${tag.usageCount}`);
    this.check((await this.tagRepo.getAll()).length === 1, 'semantic dedup should not create a second tag');

    console.log(`     ✓ both names -> ${existing.tagId.slice(0, 8)}, suggestedTagIds length 1, usageCount 1`);
  }

  /**
   * Test 3: threshold boundary. Against an existing tag holding the base
   * vector: a name whose stub embedding has cosine ~0.95 (above the new 0.93
   * threshold) merges — no new tag; a name at cosine ~0.87 (below 0.93 but
   * above the old 0.85, the 'fireworks-ban' over-merge case from live logs)
   * must NOT merge — a second tag is created. Asserted via tagRepo.getAll().
   */
  async testThresholdBoundary() {
    this.resetStore();

    this.embeddingOverrides.set('fireworks-safety', baseVector());
    const existing = await this.tagRepo.create({ name: 'fireworks-safety' });
    this.check((await this.tagRepo.getAll()).length === 1, 'setup should leave exactly 1 tag');

    // cosine ~0.95 >= 0.93 -> merged into the existing tag, no new record.
    this.embeddingOverrides.set('new-years-eve-fireworks', unitVectorWithCosine(0.95));
    await this.videoRepo.create(this.buildInput({
      youtubeId: 'dedup-threshold-merge',
      tags: [],
      generatedTags: ['new-years-eve-fireworks']
    }));
    const afterMerge = await this.tagRepo.getAll();
    this.check(afterMerge.length === 1, `cosine 0.95 should merge (0.93 threshold), got ${afterMerge.length} tags`);

    // cosine ~0.87 < 0.93 (would have merged under the old 0.85) -> new tag.
    this.embeddingOverrides.set('fireworks-ban', unitVectorWithCosine(0.87));
    await this.videoRepo.create(this.buildInput({
      youtubeId: 'dedup-threshold-split',
      tags: [],
      generatedTags: ['fireworks-ban']
    }));
    const afterSplit = await this.tagRepo.getAll();
    this.check(afterSplit.length === 2, `cosine 0.87 should NOT merge under the 0.93 threshold, got ${afterSplit.length} tags`);

    const ban = await this.tagRepo.findByName('fireworks-ban');
    this.check(ban && ban.tagId !== existing.tagId, 'fireworks-ban should be its own tag, not the existing one');

    console.log(`     ✓ cos 0.95 merged (1 tag), cos 0.87 split (2 tags: ${afterSplit.map(t => t.name).join(', ')})`);
  }

  /**
   * Test 4: duplicate names within one list — ['alpha', 'alpha'] must resolve
   * to one id with usageCount 1 (input refs are deduped exact-string, order
   * preserved).
   */
  async testDuplicateNamesWithinOneList() {
    this.resetStore();

    const entry = await this.videoRepo.create(this.buildInput({
      youtubeId: 'dedup-same-list',
      tags: ['alpha', 'alpha'],
      generatedTags: []
    }));

    this.check(entry.tags.length === 1, `entry.tags should hold one id, got ${JSON.stringify(entry.tags)}`);

    const alpha = await this.tagRepo.findByName('alpha');
    this.check(alpha && entry.tags[0] === alpha.tagId, 'entry.tags[0] should be alpha’s id');
    this.check(alpha.usageCount === 1, `usageCount should be 1, got ${alpha.usageCount}`);
    this.check((await this.tagRepo.getAll()).length === 1, 'exactly 1 tag should exist');

    console.log(`     ✓ ['alpha','alpha'] -> one id (${alpha.tagId.slice(0, 8)}), usageCount 1`);
  }

  // --- EmbeddingService static patching (test-only, restored after run) -----

  _patchEmbeddingStatics() {
    this._originalStatics = {
      generateEmbedding: EmbeddingService.generateEmbedding,
      normalize: EmbeddingService.normalize,
      hashText: EmbeddingService.hashText
    };
    const overrides = this.embeddingOverrides;
    EmbeddingService.generateEmbedding = async (text) => overrides.get(text) ?? fakeEmbedding(text);
    EmbeddingService.normalize = (embedding) => fakeNormalize(embedding);
    EmbeddingService.hashText = (text) => fakeHash(text).toString(16);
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
      await this.runTest('Test 1: same names in userInputs.tags and aiInsights.generatedTags resolve once (no duplicate ids, usage 1)', this.testSameNamesInBothListsCountedOnce);
      await this.runTest('Test 2: semantic dedup within one list resolves both names to one id, counted once', this.testSemanticDedupWithinOneListCountedOnce);
      await this.runTest('Test 3: threshold boundary — cos 0.87 does not merge, cos 0.95 merges (0.93 threshold)', this.testThresholdBoundary);
      await this.runTest('Test 4: duplicate names within one list resolve to one id, usage 1', this.testDuplicateNamesWithinOneList);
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
export { TagDedupCountingTestSuite };

// CLI execution
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('tag-dedup-counting.test.js')) {
  const suite = new TagDedupCountingTestSuite();
  suite.runAllTests().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(error => {
    console.error('❌ Test suite crashed:', error);
    process.exit(1);
  });
}
