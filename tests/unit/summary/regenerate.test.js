// Unit test — regeneration path uses new pipeline; no word-target reintroduced (spec 014, Task 5)
// Run directly: node tests/unit/summary/regenerate.test.js

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Summarizer } from '../../../services/Summarizer.js';

// Fake callLLM: stage-1 returns rigid JSON; refine (any call whose prompt contains USER FEEDBACK)
// returns a shortened/feedback-shaped prose; assemble returns a base prose.
function makeFake({ baseProse = 'Base summary covering a b c.', refinedProse = 'Shorter summary per feedback.' } = {}) {
  const prompts = [];
  let refineCalls = 0;
  return {
    prompts,
    getRefineCalls: () => refineCalls,
    fn: async (prompt, opts = {}) => {
      prompts.push({ prompt, opts });
      if (prompt.includes('USER FEEDBACK')) {
        refineCalls++;
        return { content: refinedProse, promptTokens: 5, completionTokens: 10 };
      }
      if (opts.forceJson) {
        return { content: JSON.stringify({ topic: 'T', key_points: ['a', 'b', 'c'], entities: [] }), promptTokens: 10, completionTokens: 20 };
      }
      return { content: baseProse, promptTokens: 10, completionTokens: 20 };
    }
  };
}

describe('Summarizer — regeneration (feedback) path', () => {
  it('feedback routes through _refineSummaryWithFeedback exactly once; summary changes', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    const result = await s.generateSummary(
      { transcript: [{ start: 0, text: 'A transcript about a b c.' }], chapters: null },
      { feedback: 'make it shorter' }
    );
    assert.strictEqual(fake.getRefineCalls(), 1, 'refine path must run exactly once');
    assert.notStrictEqual(result.summary, 'Base summary covering a b c.', 'summary should reflect feedback refinement');
  });

  it('NO lengthTarget / word-count directive appears in any prompt', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.generateSummary(
      { transcript: [{ start: 0, text: 'A transcript about a b c.' }], chapters: null },
      { feedback: 'focus on X' }
    );
    const all = fake.prompts.map((p) => p.prompt).join('\n');
    assert.ok(!/lengthTarget|aim for \d+ words|N words|word.target/i.test(all),
      'word-target directive must not be reintroduced (spec 014 rejected it)');
  });

  it('no-feedback path does NOT call refine', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.generateSummary(
      { transcript: [{ start: 0, text: 'A transcript about a b c.' }], chapters: null },
      {}
    );
    assert.strictEqual(fake.getRefineCalls(), 0, 'refine must be a no-op without feedback');
  });
});
