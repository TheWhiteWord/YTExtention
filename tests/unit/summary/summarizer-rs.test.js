// Unit test — Summarizer generates RS leaves + assembles final (spec 014, Task 3)
// Uses a fake callLLM (no real model). Drives the real AssemblePipeline via Summarizer.
// Run directly: node tests/unit/summary/summarizer-rs.test.js

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Summarizer } from '../../../services/Summarizer.js';

// Fake callLLM: returns rigid RS JSON for stage-1 (forceJson), and a prose block for assemble.
// Tracks every prompt so we can assert no word-target leaked in.
function makeFakeCallLLM({ stage1Json, assembleText }) {
  const prompts = [];
  return {
    prompts,
    fn: async (prompt, opts = {}) => {
      prompts.push({ prompt, opts });
      if (opts.forceJson) {
        return { content: JSON.stringify(stage1Json), promptTokens: 10, completionTokens: 20 };
      }
      return { content: assembleText, promptTokens: 10, completionTokens: 20 };
    }
  };
}

describe('Summarizer — RS pipeline (no real model)', () => {
  it('returns {summary, chapterSummaries, metadata} with a non-empty string summary', async () => {
    const leaf = { topic: 'Intro', key_points: ['a', 'b', 'c', 'd', 'e', 'f'], entities: ['X'] };
    const fake = makeFakeCallLLM({
      stage1Json: leaf,
      assembleText: 'This video introduces X and covers a through f in detail.'
    });
    const s = new Summarizer();
    s._callLLM = fake.fn;

    const result = await s.generateSummary(
      { transcript: [{ start: 0, text: 'A long excerpt about X and points a b c d e f.' }], chapters: null },
      {}
    );
    assert.strictEqual(typeof result.summary, 'string');
    assert.ok(result.summary.length > 0);
    assert.ok(Array.isArray(result.chapterSummaries));
    assert.strictEqual(result.metadata.strategy, 'chunk-based');
    assert.ok(result.sections && result.sections.length >= 1);
  });

  it('slices a leaf with 6 key_points down to the auto cap for a long video', async () => {
    // 18 LARGE chunks (>4000 chars each) => buildChunks yields 18 chunks => auto cap = 3.
    // Feed a leaf with 6 points; expect sliced to 3 in sections artifact.
    const leaf = { topic: 'T', key_points: ['1', '2', '3', '4', '5', '6'], entities: ['E'] };
    const fake = makeFakeCallLLM({ stage1Json: leaf, assembleText: 'Summary of T.' });
    const s = new Summarizer();
    s._callLLM = fake.fn;
    const big = '. '.repeat(1200); // ~6000 chars, one sentence per segment
    const transcript = Array.from({ length: 18 }, (_, i) => ({ start: i * 10, text: `chunk ${i}. ${big}` }));
    const result = await s.generateSummary({ transcript, chapters: null }, {});
    assert.ok(result.sections[0].keyPoints.length <= 3, `expected cap 3, got ${result.sections[0].keyPoints.length}`);
  });

  it('forwards responseFormat only when forceJson (stage-1), and thinking stays off on final', async () => {
    const leaf = { topic: 'T', key_points: ['1', '2', '3'], entities: [] };
    const fake = makeFakeCallLLM({ stage1Json: leaf, assembleText: 'Final.' });
    const s = new Summarizer();
    s._callLLM = fake.fn;
    await s.generateSummary({ transcript: [{ start: 0, text: 'x' }], chapters: null }, {});
    const stage1 = fake.prompts.find((p) => p.opts.forceJson);
    const assemble = fake.prompts.find((p) => !p.opts.forceJson);
    assert.ok(stage1 && stage1.opts.responseFormat, 'stage-1 should carry responseFormat');
    assert.strictEqual(assemble.opts.thinking, false, 'final assemble thinking must stay OFF');
  });

  it('summarizeByChunks still works for ConversationManager (returns {summary, confidence})', async () => {
    const leaf = { topic: 'T', key_points: ['1', '2', '3'], entities: [] };
    const fake = makeFakeCallLLM({ stage1Json: leaf, assembleText: 'Chat summary.' });
    const s = new Summarizer();
    s._callLLM = fake.fn;
    const r = await s.summarizeByChunks([{ text: 'some transcript text' }]);
    assert.strictEqual(r.summary, 'Chat summary.');
    assert.ok(typeof r.confidence === 'number');
  });
});
