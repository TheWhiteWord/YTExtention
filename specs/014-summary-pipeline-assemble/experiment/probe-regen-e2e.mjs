// probe-regen-e2e.mjs — STANDALONE regen e2e (spec 014, feedback grounding). NOT part of npm run test.
// Proves the regen refine call is GROUNDED by the saved RS leaves on the live model, and that the
// summary changes. Drives the REAL Summarizer. Self-exits (never hangs).
import { saveActiveProfile } from '../../../services/ProviderProfile.js';
import { Summarizer } from '../../../services/Summarizer.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sample = join(__dirname, 'samples', 'short-5min.json');

await saveActiveProfile({ preset: 'custom', baseUrl: 'http://127.0.0.1:8000', model: 'qwen-4b' });
const s = new Summarizer();
let refinePrompt = null;
const orig = s._callLLM.bind(s);
s._callLLM = async (prompt, opts) => { if (prompt.includes('USER FEEDBACK')) refinePrompt = prompt; return orig(prompt, opts); };

const data = JSON.parse(readFileSync(sample, 'utf8'));
const r = await s.generateSummary({ transcript: data.segments, chapters: data.chapters || null }, {});
console.log(`first-gen: ${r.summary.length} chars | sections=${r.sections?.length}`);
const revised = await s.refineSummary(r.summary, 'Add a concrete example from the video and make it more beginner-friendly', r.sections);
console.log(`regen: ${revised.length} chars`);
console.log('GROUNDING REACHED LIVE CALL:', !!(refinePrompt && refinePrompt.includes('SOURCE EXTRACTION (faithful')));
console.log('SUMMARY CHANGED:', revised !== r.summary);
process.exit(0);
