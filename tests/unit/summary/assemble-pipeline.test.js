// Unit test — AssemblePipeline module (spec 014, Task 2)
// TDD contract test: extracted RS-leaf + recursive-assemble pipeline.
// Run directly: node tests/unit/summary/assemble-pipeline.test.js
// (NOT via `npm run test` — that suite hangs on keep-alive timers.)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { computeLeafKeyPointCap } from '../../../services/summary/AssemblePipeline.js';
import { parseRigid } from '../../../services/summary/AssemblePipeline.js';

describe('AssemblePipeline — leaf key-point cap', () => {
  it('long (18) -> 3 (KP_MAX_TOTAL=48 distributed)', () => {
    assert.strictEqual(computeLeafKeyPointCap(18), 3);
  });
  it('short (1) -> KP_MAX (6, full detail)', () => {
    assert.strictEqual(computeLeafKeyPointCap(1), 6);
  });
  it('mid (10) -> round(48/10)=5, clamped to [2,6]', () => {
    assert.strictEqual(computeLeafKeyPointCap(10), Math.max(2, Math.min(6, Math.round(48 / 10))));
  });
});

describe('AssemblePipeline — parseRigid salvage-tolerant JSON', () => {
  it('parses clean rigid JSON', () => {
    const pr = parseRigid('{"topic":"x","key_points":["a","b"],"entities":["y"]}');
    assert.ok(pr.ok && Array.isArray(pr.value.key_points));
    assert.strictEqual(pr.value.topic, 'x');
  });
  it('strips ```json fences', () => {
    const pr = parseRigid('```json\n{"topic":"t","key_points":["p"],"entities":[]}\n```');
    assert.ok(pr.ok);
  });
  it('salvages JSON embedded in prose', () => {
    const pr = parseRigid('Sure! {"topic":"t","key_points":["p"],"entities":["e"]} done');
    assert.ok(pr.ok && pr.salvaged === true);
  });
  it('rejects non-conforming content', () => {
    const pr = parseRigid('no json here');
    assert.strictEqual(pr.ok, false);
  });
});
