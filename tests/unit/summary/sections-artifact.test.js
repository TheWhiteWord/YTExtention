// Unit test — buildSectionsArtifact (spec 014, Task 4)
// The structured sections[] that replaces SemanticChunker.chunkSummary for Level-2 embeddings.
// Run directly: node tests/unit/summary/sections-artifact.test.js

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSectionsArtifact } from '../../../services/summary/AssemblePipeline.js';

const leaves = [
  {
    chapterTitle: 'Intro', chapterIndex: 0, segStart: 0, segEnd: 5,
    parsed: { ok: true, value: { topic: 'Introduction', key_points: ['a', 'b'], entities: ['X'] } },
    raw: '...'
  },
  {
    chapterTitle: 'Deep Dive', chapterIndex: 1, segStart: 5, segEnd: 12,
    parsed: { ok: true, value: { topic: 'Core Concepts', key_points: ['c', 'd', 'e'], entities: ['Y', 'Z'] } },
    raw: '...'
  }
];

describe('buildSectionsArtifact — RS leaves → Level-2 sections', () => {

  it('produces one entry per leaf', () => {
    const s = buildSectionsArtifact(leaves);
    assert.strictEqual(s.length, 2);
  });

  it('entry text contains the key_points and title = topic', () => {
    const s = buildSectionsArtifact(leaves);
    assert.strictEqual(s[0].title, 'Introduction');
    assert.ok(s[0].text.includes('a') && s[0].text.includes('b'), 'text must contain key_points');
    assert.deepStrictEqual(s[0].keyPoints, ['a', 'b']);
    assert.deepStrictEqual(s[0].entities, ['X']);
  });

  it('falls back to raw text when a leaf failed to parse', () => {
    const withFail = [
      { chapterTitle: 'X', chapterIndex: 0, segStart: 0, segEnd: 3, parsed: null, raw: 'RAW FALLBACK TEXT' },
      ...leaves
    ];
    const s = buildSectionsArtifact(withFail);
    assert.strictEqual(s.length, 3);
    const fb = s.find((x) => x.title === 'X');
    assert.ok(fb && fb.text.includes('RAW FALLBACK TEXT'));
  });

  it('satisfies EmbeddingService contract: each section has non-empty .text', () => {
    const s = buildSectionsArtifact(leaves);
    for (const sec of s) {
      assert.ok(sec.text && typeof sec.text === 'string' && sec.text.trim().length > 0);
    }
  });
});

describe('buildSectionsArtifact — segStart/segEnd (D0.1)', () => {
  it('passes through segStart/segEnd from leaves', () => {
    const s = buildSectionsArtifact(leaves);
    assert.strictEqual(s[0].segStart, 0);
    assert.strictEqual(s[0].segEnd, 5);
    assert.strictEqual(s[1].segStart, 5);
    assert.strictEqual(s[1].segEnd, 12);
  });

  it('single-section artifact preserves segStart/segEnd', () => {
    const single = [leaves[0]];
    const s = buildSectionsArtifact(single);
    assert.strictEqual(s.length, 1);
    assert.strictEqual(s[0].segStart, 0);
    assert.strictEqual(s[0].segEnd, 5);
  });

  it('fallback branch also carries segStart/segEnd', () => {
    const withFail = [
      { chapterTitle: 'X', chapterIndex: 0, segStart: 0, segEnd: 3, parsed: null, raw: 'RAW FALLBACK TEXT' },
      { chapterTitle: 'Deep Dive', chapterIndex: 1, segStart: 3, segEnd: 10, parsed: { ok: true, value: { topic: 'Core Concepts', key_points: ['c'], entities: ['Y'] } }, raw: '...' }
    ];
    const s = buildSectionsArtifact(withFail);
    const fb = s.find((x) => x.title === 'X');
    assert.ok(fb, 'fallback section exists');
    assert.strictEqual(fb.segStart, 0);
    assert.strictEqual(fb.segEnd, 3);
  });
});
