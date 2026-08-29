// Unit test — regeneration path: refine existing summary (skips RS pipeline) vs full pipeline (spec 014)
// Run directly: node tests/unit/summary/regenerate.test.js

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Summarizer } from '../../../services/Summarizer.js';

// Fake callLLM: stage-1 returns rigid JSON; refine (any prompt containing USER FEEDBACK) returns
// a feedback-shaped prose; assemble returns base prose.
function makeFake({ baseProse = 'Base summary covering a b c.', refinedProse = 'Shorter summary per feedback.' } = {}) {
  const calls = [];
  let refineCalls = 0;
  let stage1Calls = 0;
  let assembleCalls = 0;
  return {
    calls,
    getRefineCalls: () => refineCalls,
    getStage1Calls: () => stage1Calls,
    getAssembleCalls: () => assembleCalls,
    fn: async (prompt, opts = {}) => {
      calls.push({ prompt, opts });
      if (prompt.includes('USER FEEDBACK')) {
        refineCalls++;
        return { content: refinedProse, promptTokens: 5, completionTokens: 10 };
      }
      if (opts.forceJson) {
        stage1Calls++;
        return { content: JSON.stringify({ topic: 'T', key_points: ['a', 'b', 'c'], entities: [] }), promptTokens: 10, completionTokens: 20 };
      }
      assembleCalls++;
      return { content: baseProse, promptTokens: 10, completionTokens: 20 };
    }
  };
}

describe('Summarizer — regeneration (feedback) path', () => {
  it('EXISTING summary + saved RS leaves: feedback refines, GROUNDED by leaves, NO stage-1/assemble, compact', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    const sections = [
      { title: 'Intro', keyPoints: ['a', 'b'], entities: ['X'] },
      { title: 'Core', keyPoints: ['c', 'd', 'e'], entities: ['Y', 'Z'] }
    ];
    const revised = await s.refineSummary('Existing assembled summary about a b c.', 'focus on the entities', sections);
    assert.strictEqual(fake.getRefineCalls(), 1, 'refine exactly once');
    assert.strictEqual(fake.getStage1Calls(), 0, 'stage-1 must NOT run');
    assert.strictEqual(fake.getAssembleCalls(), 0, 'assemble must NOT run');
    const refinePrompt = fake.calls.find((c) => c.prompt.includes('USER FEEDBACK')).prompt;
    assert.ok(refinePrompt.includes('SOURCE EXTRACTION (faithful'), 'refine must be grounded by RS leaves');
    assert.ok(refinePrompt.includes('X') && refinePrompt.includes('Y'), 'grounding must carry leaf entities');
    assert.ok(refinePrompt.length <= 4500, 'grounding must stay within one stage-1-sized chunk (no overwhelm)');
    assert.strictEqual(revised, 'Shorter summary per feedback.');
    const all = fake.calls.map((c) => c.prompt).join('\n');
    assert.ok(!/lengthTarget|aim for \d+ words|word.target/i.test(all), 'word-target must not be reintroduced');
  });

  it('EXISTING summary, NO leaves: refine still runs (no grounding block), no word-target', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    const revised = await s.refineSummary('Existing assembled summary about a b c.', 'make it shorter');
    assert.strictEqual(fake.getRefineCalls(), 1);
    const refinePrompt = fake.calls.find((c) => c.prompt.includes('USER FEEDBACK')).prompt;
    assert.ok(!refinePrompt.includes('SOURCE EXTRACTION (faithful'), 'no grounding block when no leaves');
    assert.strictEqual(revised, 'Shorter summary per feedback.');
  });

  it('NO existing summary: full RS pipeline runs (stage-1 + assemble), then end-refine grounded by leaves', async () => {
    const fake = makeFake();
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.generateSummary(
      { transcript: [{ start: 0, text: 'A transcript about a b c.' }], chapters: null },
      { feedback: 'focus on X' }
    );
    assert.strictEqual(fake.getStage1Calls(), 1, 'stage-1 runs when no existing summary');
    assert.strictEqual(fake.getAssembleCalls(), 1, 'assemble runs when no existing summary');
    assert.strictEqual(fake.getRefineCalls(), 1, 'end-refine applies feedback once after building (grounded)');
  });

  it('refineSummary throws when given no existing summary (forces full pipeline elsewhere)', async () => {
    const s = new Summarizer();
    s._callLLM = makeFake().fn;
    await assert.rejects(
      () => s.refineSummary('', 'make it shorter'),
      /existing summary/i,
      'must refuse to refine an empty summary'
    );
  });
});
