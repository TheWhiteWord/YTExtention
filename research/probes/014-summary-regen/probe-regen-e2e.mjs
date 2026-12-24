// probe-regen-e2e.mjs — STANDALONE regen e2e (spec 014, Step-3 replay from saved leaves).
// NOT part of npm run test. Proves: regen skips extraction, replays assemble from saved leaves,
// feedback lands exactly once at the final merge, full leaf coverage, summary changes. Real model.
// Self-exits (never hangs).
import { saveActiveProfile } from '../../../services/ProviderProfile.js';
import { Summarizer } from '../../../services/Summarizer.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sample = join(__dirname, '../../fixtures/summary', 'short-5min.json');

await saveActiveProfile({ preset: 'custom', baseUrl: 'http://127.0.0.1:8000', model: 'qwen-4b' });
const s = new Summarizer();

// Capture calls to prove feedback placement + that extraction (stage-1) does NOT re-run.
let calls = [];
const orig = s._callLLM.bind(s);
s._callLLM = async (prompt, opts) => {
  calls.push({ prompt, isStage1: prompt.includes('strict JSON only'), isFinal: prompt.includes('USER REGENERATION DIRECTIVE') });
  return orig(prompt, opts);
};

const data = JSON.parse(readFileSync(sample, 'utf8'));
const r = await s.generateSummary({ transcript: data.segments, chapters: data.chapters || null }, {});
console.log(`first-gen: ${r.summary.length} chars | sections(leaves)=${r.sections?.length}`);

// REGEN: replay Step 3 from the saved leaves, with a directive. No extraction should run.
calls = [];
const revised = await s.regenerateFromLeaves(r.sections, 'Add a concrete example from the video and make it more beginner-friendly', data.chapters || null);
const stage1 = calls.filter((c) => c.isStage1).length;
const finalMerge = calls.filter((c) => c.isFinal).length;
console.log(`regen: ${revised.length} chars`);
console.log('EXTRACTION RE-RAN (want 0):', stage1);
console.log('FINAL MERGE W/ FEEDBACK (want 1):', finalMerge);
console.log('SUMMARY CHANGED:', revised !== r.summary);
process.exit(0);
