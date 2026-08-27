/**
 * Bounded test: PreviewModal.updateRegeneratedField routing for category/tags.
 *
 * Pre-save (and post-save) regenerate of category/tags returns NAME strings (from
 * _generateSingleField -> parseCategoryResponse / parseTagsResponse). The preview renders AI
 * suggestions as NAME chips via setAISuggestedCategory / setAISuggestedTags. Feeding a name into
 * the dropdown's setSelected (which expects an ID) fails to render -> stale chips. This test proves
 * updateRegeneratedField routes category/tags to the NAME renderers (not the ID-based setCategory/
 * setTags), so regenerated chips actually show.
 *
 * Uses Object.create(prototype) to skip PreviewModal's heavy constructor (dropdowns/timers) so the
 * test runs bounded under Node (no JSDOM, exits cleanly).
 */
import { PreviewModal } from '../../../lib/PreviewModal.js';
import assert from 'assert';

// Minimal fake DOM: each method records it was called and with what args.
function makeInstance() {
  const inst = Object.create(PreviewModal.prototype);
  inst.currentData = { aiInsights: {} };
  inst._calls = { setSummary: [], setAISuggestedCategory: [], setAISuggestedTags: [], setCategory: [], setTags: [] };
  inst.setSummary = (v) => inst._calls.setSummary.push(v);
  inst.setAISuggestedCategory = (v) => inst._calls.setAISuggestedCategory.push(v);
  inst.setAISuggestedTags = (v) => inst._calls.setAISuggestedTags.push(v);
  inst.setCategory = (v) => inst._calls.setCategory.push(v);
  inst.setTags = (v) => inst._calls.setTags.push(v);
  return inst;
}

const tests = [
  async () => {
    const m = makeInstance();
    m.updateRegeneratedField('summary', 'A new summary');
    assert.deepStrictEqual(m._calls.setSummary, ['A new summary'], 'summary -> setSummary');
    assert.deepStrictEqual(m._calls.setAISuggestedCategory, [], 'summary must NOT call category renderer');
  },
  async () => {
    const m = makeInstance();
    m.updateRegeneratedField('category', 'Machine Learning');
    assert.deepStrictEqual(m._calls.setAISuggestedCategory, ['Machine Learning'], 'category -> setAISuggestedCategory (name renderer)');
    assert.deepStrictEqual(m._calls.setCategory, [], 'category must NOT call ID-based setCategory (would fail to render name)');
  },
  async () => {
    const m = makeInstance();
    m.updateRegeneratedField('tags', ['AI', 'Tutorial', 'Neural Nets']);
    assert.deepStrictEqual(m._calls.setAISuggestedTags, [['AI', 'Tutorial', 'Neural Nets']], 'tags -> setAISuggestedTags (name renderer)');
    assert.deepStrictEqual(m._calls.setTags, [], 'tags must NOT call ID-based setTags');
  },
  async () => {
    const m = makeInstance();
    // Defensive: tags value arrives as a single string (should not happen, but guard it).
    m.updateRegeneratedField('tags', 'lonely-tag');
    assert.deepStrictEqual(m._calls.setAISuggestedTags, [['lonely-tag']], 'tags single string wrapped to array');
  }
];

let passed = 0, failed = 0;
for (const t of tests) {
  try { await t(); passed++; }
  catch (e) { failed++; console.error('❌', e.message); }
}
console.log(`📊 updateRegeneratedField: ${passed}/${tests.length} passed` + (failed ? ` (${failed} failed)` : ''));
process.exit(failed ? 1 : 0);
