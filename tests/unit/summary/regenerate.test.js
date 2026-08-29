// Unit test — regeneration replays Step 3 (assemble) from SAVED RS leaves (spec 014).
// Feedback lands EXACTLY ONCE, at the final merge (no drift); full leaf coverage, no truncation.
// Run directly: node tests/unit/summary/regenerate.test.js

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Summarizer } from '../../../services/Summarizer.js';

function makeFake() {
  const calls = [];
  const fn = async (prompt, opts) => {
    calls.push({ prompt, opts });
    // Detect role from prompt markers.
    const isStage1 = prompt.includes('strict JSON only');
    const isFinalMerge = prompt.includes('USER REGENERATION DIRECTIVE');
    const isPerBlockMerge = prompt.includes('PER-SECTION NOTES') && !isFinalMerge;
    return {
      content: isFinalMerge ? 'Revised summary per directive.' : 'Sub-summary block.',
      promptTokens: 10, completionTokens: 5
    };
  };
  return {
    fn,
    calls,
    getStage1Calls: () => calls.filter((c) => c.prompt.includes('strict JSON only')).length,
    getFinalMergeCalls: () => calls.filter((c) => c.prompt.includes('USER REGENERATION DIRECTIVE')).length,
    getPerBlockMergeCalls: () => calls.filter((c) => c.prompt.includes('PER-SECTION NOTES') && !c.prompt.includes('USER REGENERATION DIRECTIVE')).length,
    getTotalCalls: () => calls.length
  };
}

// A long leaf set whose total text exceeds one 8000-char merge → forces per-block merges + 1 final.
const longLeaves = Array.from({ length: 10 }, (_, i) => ({
  chapterTitle: `Chapter ${i + 1}`, chapterIndex: i, repStart: i * 100,
  text: `TOPIC: Topic ${i}\nKEY POINTS:\n` + Array.from({ length: 30 }, (_, j) => `- point ${i}.${j} about subject ${i} with detail ${j}`).join('\n') + `\nENTITIES: E${i}`
}));

describe('Summarizer — regeneration from saved leaves (Step 3 replay)', () => {
  it('EXISTING summary: regen replays assemble from leaves, NO stage-1 (extraction skipped)', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    const revised = await s.regenerateFromLeaves(longLeaves, 'make it more beginner-friendly', null);
    assert.strictEqual(fake.getStage1Calls(), 0, 'extraction (stage-1) must NOT re-run on regen');
    assert.strictEqual(revised, 'Revised summary per directive.');
  });

  it('feedback lands EXACTLY ONCE at the final merge (no drift): per-block merges are directive-free', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.regenerateFromLeaves(longLeaves, 'focus on examples', null);
    const per = fake.getPerBlockMergeCalls();
    const fin = fake.getFinalMergeCalls();
    assert.ok(per >= 1, 'long leaf set forces per-block merges');
    assert.strictEqual(fin, 1, 'final merge still exactly one, with directive');
    // Every per-block merge prompt must NOT contain the directive text (no drift).
    for (const c of fake.calls) {
      if (c.prompt.includes('PER-SECTION NOTES') && !c.prompt.includes('USER REGENERATION DIRECTIVE')) {
        assert.ok(!c.prompt.includes('focus on examples'), 'per-block merge must not see the directive');
      }
    }
    // The single final call must carry the directive.
    const finalCall = fake.calls.find((c) => c.prompt.includes('USER REGENERATION DIRECTIVE'));
    assert.ok(finalCall && finalCall.prompt.includes('focus on examples'), 'final merge carries the directive');
  });

  it('FULL LEAF COVERAGE: every leaf text reaches the merge (no truncation)', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.regenerateFromLeaves(longLeaves, 'shorten', null);
    // All leaf bodies (Topic 0..9, point a/b 0..9) must appear across the merge prompts.
    const all = fake.calls.map((c) => c.prompt).join('\n');
    for (let i = 0; i < 10; i++) {
      assert.ok(all.includes(`Topic ${i}`), `leaf ${i} must be present in merge context (no truncation)`);
    }
  });

  it('FIRST-GEN WITH FEEDBACK: full pipeline runs (stage-1 + assemble) and directive lands once at final', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.generateSummary(
      { transcript: [{ start: 0, text: 'A transcript about a b c.' }], chapters: null },
      { feedback: 'focus on X' }
    );
    assert.strictEqual(fake.getStage1Calls(), 1, 'stage-1 runs on first-gen');
    assert.strictEqual(fake.getFinalMergeCalls(), 1, 'directive lands once at final merge');
  });

  it('regenerateFromLeaves throws when given no saved sections (forces full pipeline elsewhere)', async () => {
    const s = new Summarizer();
    s._callLLM = makeFake().fn;
    await assert.rejects(
      () => s.regenerateFromLeaves([], 'make it shorter'),
      /saved sections/i,
      'must refuse to regen without leaves'
    );
  });

  it('regeneration still satisfies no-word-target: directive is a reshape, not a length target', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.regenerateFromLeaves(longLeaves, 'make it more technical', null);
    const all = fake.calls.map((c) => c.prompt).join('\n');
    assert.ok(!/lengthTarget|aim for \d+ words|word.target/i.test(all), 'word-target must not be reintroduced');
  });
});
