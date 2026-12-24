// probe-production-e2e.mjs — STANDALONE e2e probe (spec 014, Task 6). NOT part of `npm run test`.
//
// Boundary: lives under research/probes/014-summary-production/ (mirrors probe-assembly.mjs). Drives the REAL
// production Summarizer (services/Summarizer.js) against the live qwen-4b endpoint so we can
// confirm the ported path produces the same class of output as the experiment reference, with NO
// word-target and faithfulness preserved. Writes to results/probe-production-e2e/<sample>/.
//
// The experiment harness hardcodes BASE_URL=8000 (a research hack the spec says NOT to copy into
// prod). Here we instead configure the ACTIVE provider profile for this process only (ProviderProfile
// falls back to an in-memory store in Node, so the extension's real storage is untouched), then call
// Summarizer exactly as background.js would. This proves the ported code reaches the live endpoint
// through the real aiClient path (endpoint + response_format forwarding local-stacks-only).
//
// Usage: node probe-production-e2e.mjs [short|long|both]
// Exits 0 on success, 1 on failure. Self-exits (never hangs).

import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { saveActiveProfile } from '../../../services/ProviderProfile.js';
import { Summarizer } from '../../../services/Summarizer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = join(__dirname, '../../fixtures/summary');
const OUT = join(__dirname, 'results', 'probe-production-e2e');

const BASE_URL = 'http://127.0.0.1:8000';
const MODEL = 'qwen-4b';

// Configure the active profile for THIS process (in-memory in Node; no chrome.storage touched).
await saveActiveProfile({ preset: 'custom', baseUrl: BASE_URL, model: MODEL });

function loadSample(name) {
  const file = name === 'short' ? 'short-5min' : 'long-interview';
  return JSON.parse(readFileSync(join(SAMPLES_DIR, `${file}.json`), 'utf8'));
}

async function runOne(name) {
  const sample = loadSample(name);
  console.log(`\n=== e2e production Summarizer on ${name} (live ${MODEL} @ ${BASE_URL}) ===`);
  const s = new Summarizer();
  const t0 = Date.now();
  const result = await s.generateSummary(
    { transcript: sample.segments, chapters: sample.chapters || null },
    {}
  );
  const ms = Date.now() - t0;
  const summary = result.summary;
  const dir = join(OUT, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'final.txt'), summary);
  writeFileSync(join(dir, 'sections.json'), JSON.stringify(result.sections || [], null, 2));
  writeFileSync(join(dir, 'metrics.json'), JSON.stringify({
    sample: name,
    finalChars: summary.length,
    finalWords: summary.trim().split(/\s+/).length,
    chapterSummaries: (result.chapterSummaries || []).length,
    sections: (result.sections || []).length,
    strategy: result.metadata?.strategy,
    model: result.metadata?.model,
    ms
  }, null, 2));
  console.log(`  finalChars=${summary.length} finalWords=${summary.trim().split(/\s+/).length} sections=${(result.sections||[]).length} ms=${ms}`);
  console.log(`  -> ${dir}/final.txt`);
  return { name, summary, sections: result.sections || [] };
}

async function main() {
  const which = process.argv[2] || 'both';
  const samples = which === 'both' ? ['short', 'long'] : [which];
  if (!['short', 'long', 'both'].includes(which)) {
    console.error('Usage: node probe-production-e2e.mjs [short|long|both]');
    process.exit(2);
  }
  const out = {};
  for (const n of samples) out[n] = await runOne(n);

  // Faithfulness smoke check on the long sample: compare against the experiment reference final
  // (probe-assembly long off) for gross fabrication markers (spec 014 flag list).
  if (out.long) {
    const longFinal = out.long.summary;
    const fabricationMarkers = ['Sam Altman', 'Hugging Face', 'Altman'];
    const flagged = fabricationMarkers.filter((m) => longFinal.includes(m));
    if (flagged.length) {
      console.log(`\n⚠️  FAITHFULNESS FLAG: long summary contains ${flagged.join(', ')} (known hallucination markers on thinking=on)`);
    } else {
      console.log('\n✅ no known thinking-ON hallucination markers in long summary (thinking OFF held)');
    }
  }
  console.log('\n✅ probe-production-e2e done');
  process.exit(0);
}

main().catch((e) => { console.error('✗ probe-production-e2e failed:', e.message); process.exit(1); });
