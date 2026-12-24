// probe-guidance-e2e.mjs — STANDALONE. Proves the "AI Guidance" form field reaches the summary via
// the SAME assemble() final-merge as regen feedback, on FIRST generation. Real model. Self-exits.
import { saveActiveProfile } from '../../../services/ProviderProfile.js';
import { Summarizer } from '../../../services/Summarizer.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sample = join(__dirname, '../../fixtures/summary', 'short-5min.json');
await saveActiveProfile({ preset: 'custom', baseUrl: 'http://127.0.0.1:8000', model: 'qwen-4b' });

// Capture calls to prove feedback lands exactly once at the final merge (not in per-block merges).
let finalFeedbackCalls = 0, perBlockWithFeedback = 0;
const s = new Summarizer();
const orig = s._callLLM.bind(s);
s._callLLM = async (prompt, opts) => {
  const isFinal = prompt.includes('USER REGENERATION DIRECTIVE');
  const isMerge = prompt.includes('PER-SECTION NOTES');
  if (isFinal) finalFeedbackCalls++;
  if (isMerge && !isFinal && prompt.includes('focus on databases')) perBlockWithFeedback++;
  return orig(prompt, opts);
};

const data = JSON.parse(readFileSync(sample, 'utf8'));
// Simulate the form: AI Guidance = naturalInput, passed as feedback on first generation.
const r = await s.generateSummary({ transcript: data.segments, chapters: data.chapters || null },
  { feedback: 'focus on databases and ignore the rest' });
console.log(`first-gen WITH guidance: ${r.summary.length} chars`);
console.log('FINAL MERGE W/ GUIDANCE (want 1):', finalFeedbackCalls);
console.log('PER-BLOCK MERGE W/ GUIDANCE (want 0, no drift):', perBlockWithFeedback);
console.log('GUIDANCE IN SUMMARY TOPIC:', /database/i.test(r.summary));
process.exit(0);
