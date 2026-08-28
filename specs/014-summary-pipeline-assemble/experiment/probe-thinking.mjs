// probe-thinking.mjs — contained 014 probe: does THINKING ON the FINAL assemble step improve the
// user-facing summary, and does it ever truncate? Self-exits. No chrome.*, no app import.
//
// HONEST PATH: this imports the REAL assemble() from run-experiment.mjs — the exact recursive
// map-reduce the production app runs (final call ingests merged halves, not all leaves at once).
// We do NOT flatten the input into one prompt (that was the earlier bug — it tested a bigger input
// than production uses). So the result here is what the app would actually produce.
//
// Usage: node probe-thinking.mjs <short|long>
// Exits 0 on completion. Reads the finals to judge QUALITY (focus, tone, flow) yourself.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble, resolveModel, buildChunks, ASSEMBLE_BUDGET, SAMPLES_DIR } from './run-experiment.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };

async function main() {
  const sample = process.argv[2] || 'long';
  const sm = SAMPLE_FILE[sample];
  if (!sm) { console.error('Usage: node probe-thinking.mjs <short|long>'); process.exit(2); }
  const MODEL_RESOLVED = await resolveModel();
  console.log(`\n=== 014 thinking probe (REAL assemble path) — sample: ${sample}, model: ${MODEL_RESOLVED} ===\n`);

  // Load the real sample (app-shaped) + build the real chunks, exactly like the harness.
  const sampleData = JSON.parse(readFileSync(join(SAMPLES_DIR, `${sm}.json`), 'utf8'));
  const chunks = buildChunks(sampleData.segments, sampleData.chapters);
  // Reuse the already-produced RS leaves (results/<sample>/RS/sections.json) so we test ONLY the
  // assemble (final) step — thinking ON vs the shipped thinking-OFF final. This isolates the variable.
  const sectionsPath = join(__dirname, 'results', sample, 'RS', 'sections.json');
  if (!existsSync(sectionsPath)) { console.error(`Missing ${sectionsPath} — run: node run-experiment.mjs ${sample} RS`); process.exit(1); }
  const sections = JSON.parse(readFileSync(sectionsPath, 'utf8'));

  const outDir = join(__dirname, 'results', 'probe-thinking', sample);
  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(outDir, 'raw'), { recursive: true }); // assemble() writes raw/<call>.txt here

  // Shipped baseline (thinking OFF) — the production default final.
  const baselinePath = join(__dirname, 'results', sample, 'RS', 'final.txt');
  const baseline = existsSync(baselinePath) ? readFileSync(baselinePath, 'utf8') : '';
  console.log(`baseline (shipped, thinking OFF): ${baseline.length} chars`);

  // Thinking ON — run the REAL assemble() at two temperatures. maxTokens must be <= the endpoint's
  // context cap (16384); 28000 was rejected with 400. 16000 is proven to work and, on the real
  // recursive path (each call sees merged halves, not all leaves), leaves answer headroom.
  const THINK_MAX = 16000;
  for (const temp of [0.3, 0.6]) {
    const r = await assemble(sections, sampleData.chapters, outDir, { thinking: true, maxTokens: THINK_MAX, temperature: temp });
    const truncated = r.truncated;
    console.log(`think ON  t${temp}: ${r.text.length} chars | reasoningTokens=${r.reasoningTokens} | finish=${r.truncated ? 'length (TRUNCATED!)' : 'stop (ok)'} | ms=${r.ms}`);
    writeFileSync(join(outDir, `assemble-think-t${temp}.txt`), r.text);
    if (truncated) console.log(`  ⚠ assemble() reported a length-truncated call — summary may be cut. Investigate maxTokens.`);
  }

  console.log(`\nOutputs in: ${outDir}`);
  console.log('Read assemble-think-t0.3 / t0.6 against the baseline to judge QUALITY (focus, tone, flow).');
  console.log('Truncation check: if any line shows "TRUNCATED", the answer was cut by token budget.');
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
