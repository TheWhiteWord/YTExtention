// Unit test — buildSectionsArtifact (spec 014, Task 4)
// The structured sections[] that replaces SemanticChunker.chunkSummary for Level-2 embeddings.
// Run directly: node tests/unit/summary/sections-artifact.test.js

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSectionsArtifact, buildLeafGrounding } from '../../../services/summary/AssemblePipeline.js';

describe('buildSectionsArtifact — RS leaves → Level-2 sections', () => {
  const leaves = [
    {
      chapterTitle: 'Intro', chapterIndex: 0, repStart: 0,
      parsed: { ok: true, value: { topic: 'Introduction', key_points: ['a', 'b'], entities: ['X'] } },
      raw: '...'
    },
    {
      chapterTitle: 'Deep Dive', chapterIndex: 1, repStart: 100,
      parsed: { ok: true, value: { topic: 'Core Concepts', key_points: ['c', 'd', 'e'], entities: ['Y', 'Z'] } },
      raw: '...'
    }
  ];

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
      { chapterTitle: 'X', chapterIndex: 0, repStart: 0, parsed: null, raw: 'RAW FALLBACK TEXT' },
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

describe('buildLeafGrounding — compact RS-leaf grounding for regeneration', () => {
  const sections = [
    { title: 'Introduction', keyPoints: ['a', 'b'], entities: ['X'] },
    { title: 'Core Concepts', keyPoints: ['c', 'd', 'e'], entities: ['Y', 'Z'] },
    { title: 'Applications', keyPoints: ['f', 'g'], entities: ['W'] }
  ];

  it('returns empty string when no sections', () => {
    assert.strictEqual(buildLeafGrounding(null), '');
    assert.strictEqual(buildLeafGrounding([]), '');
  });

  it('emits structured title + keyPoints + entities (not the verbose leaf .text)', () => {
    const g = buildLeafGrounding(sections);
    assert.ok(g.includes('Introduction') && g.includes('Core Concepts'));
    assert.ok(g.includes('- a') && g.includes('- c'), 'keyPoints rendered as bullets');
    assert.ok(g.includes('[entities: X') && g.includes('[entities: Y'), 'entities rendered');
    // Must NOT embed the long-form section.text prose (grounding stays compact).
    assert.ok(!g.includes('ASSEMBLE'), 'grounding excludes verbose leaf text');
  });

  it('stays within one stage-1-sized chunk (no re-introduction of the overwhelm failure)', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      title: `Chapter ${i}`, keyPoints: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], entities: [`E${i}`]
    }));
    const g = buildLeafGrounding(many);
    assert.ok(g.length <= 4000, `grounding must be capped at 4000 chars, got ${g.length}`);
  });
});
