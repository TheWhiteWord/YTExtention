/**
 * Bounded test: VideoEntryRepository.create upsert-on-explicit-id behavior (013 update fix).
 *
 * Bug: saving over an existing entry did nothing because `create` threw on a youtubeId duplicate and
 * always generated a fresh id. Fix: when `input.videoEntryId` is supplied, `create` upserts that entry
 * (same key) and preserves immutable/user-owned fields; the duplicate guard still throws for no-id dups.
 *
 * Uses a stubbed instance (Object.create + fakes) so it runs cleanly under Node (no IndexedDB, exits 0).
 */
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';
import assert from 'assert';

function makeStubRepo({ existingByYoutube = null, existingById = null } = {}) {
  const inst = Object.create(VideoEntryRepository.prototype);
  const puts = [];
  inst._executeWithRetry = async (_op, fn) => fn(); // run once, no retry
  inst.getDatabase = async () => ({ put: async (store, entry) => { puts.push(entry); return entry; } });
  inst.findByYoutubeId = async () => existingByYoutube;
  inst.findById = async () => existingById;
  inst.tagRepo = { getOrCreate: async (name) => ({ tagId: 1 }), incrementUsage: async () => {} };
  inst.categoryRepo = { getOrCreate: async (name) => ({ categoryId: 1 }), incrementUsage: async () => {} };
  inst._validateEmbedding = (e) => e || null;
  inst._validateChunkEmbeddings = (e) => e || null;
  inst._normalizeSections = (s) => s || [];
  inst.generateId = () => 'generated-id';
  inst._validateSections = () => {};
  inst._validateChapters = () => {};
  return { inst, puts };
}

const tests = [
  async () => {
    // Explicit videoEntryId -> upsert same key, preserve watchStatus/createdAt.
    const existing = { videoEntryId: 'existing-1', youtubeId: 'vid1', watchStatus: 'watched',
      watchPercent: 80, lastWatchedAt: '2026', createdAt: '2025', uiMetadata: { editHistory: ['a'] },
      connections: { relatedVideos: [] }, insightBundleId: null, bookmarked: true };
    const { inst, puts } = makeStubRepo({ existingById: existing, existingByYoutube: existing });
    const res = await inst.create({
      videoEntryId: 'existing-1',
      youtubeId: 'vid1', title: 'New Title', tags: ['x'],
      aiInsights: { suggestedCategory: 'Cat', generatedTags: ['T1'] },
      transcript: 't', collections: ['c'], notes: 'n'
    });
    assert.strictEqual(res.videoEntryId, 'existing-1', 'upsert keeps the supplied id (overwrites, not duplicates)');
    assert.strictEqual(res.title, 'New Title', 'updated title applied');
    assert.strictEqual(res.watchStatus, 'watched', 'watchStatus preserved');
    assert.strictEqual(res.createdAt, '2025', 'createdAt preserved');
    assert.strictEqual(res.uiMetadata.editHistory.length, 1, 'editHistory preserved');
    assert.strictEqual(puts.length, 1, 'exactly one put (overwrite, not create+duplicate)');
  },
  async () => {
    // No id + existing youtubeId -> duplicate guard still throws.
    const existing = { videoEntryId: 'existing-2', youtubeId: 'vid2' };
    const { inst } = makeStubRepo({ existingByYoutube: existing });
    let threw = false;
    try {
      await inst.create({ youtubeId: 'vid2', title: 'T', tags: [], aiInsights: {}, collections: ['c'] });
    } catch (e) { threw = /already exists/.test(e.message); }
    assert.ok(threw, 'no-id duplicate still throws (guards accidental dupes)');
  },
  async () => {
    // No existing entry at all -> creates fresh id.
    const { inst, puts } = makeStubRepo({});
    const res = await inst.create({ youtubeId: 'vid3', title: 'T', tags: [], aiInsights: {}, collections: ['c'] });
    assert.strictEqual(res.videoEntryId, 'generated-id', 'brand-new entry gets a generated id');
    assert.strictEqual(puts.length, 1, 'one put for new entry');
  }
];

let passed = 0, failed = 0;
for (const t of tests) {
  try { await t(); passed++; }
  catch (e) { failed++; console.error('❌', e.message); }
}
console.log(`📊 create-upsert: ${passed}/${tests.length} passed` + (failed ? ` (${failed} failed)` : ''));
process.exit(failed ? 1 : 0);
