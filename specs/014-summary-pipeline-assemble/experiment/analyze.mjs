// analyze.mjs — post-run comparison for the 014 experiment.
// Usage: node analyze.mjs <sample>   (sample = short | long)
//
// Honest metrics only:
//  - S variant: prose leaves, no JSON parse attempted (parsed:null is CORRECT, not a fail).
//  - R variant: count genuine JSON parse failures (key_points must be string[]).
//  - Chapter coverage: match a distinctive lowercase word from each chapter title,
//    not the full title (transcript auto-caps rarely echo the exact title string).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, 'results');
const SAMPLES = join(__dirname, 'samples');
const sample = process.argv[2] || 'long';
const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };
const sm = SAMPLE_FILE[sample];
const base = join(ROOT, sample);

function distinctiveWord(title) {
  const stop = new Set(['the','a','an','of','to','and','in','on','for','with','why','how','what','is','are','from','about','vs','an']);
  const w = title.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).find((x) => x.length > 4 && !stop.has(x));
  return w || title.toLowerCase().split(/\s+/)[0];
}

for (const v of ['S', 'R', 'RS']) {
  const dir = join(base, v);
  const sec = JSON.parse(readFileSync(join(dir, 'sections.json'), 'utf8'));
  const metrics = JSON.parse(readFileSync(join(dir, 'metrics.json'), 'utf8'));
  let genuineRFail = 0;
  if (v === 'R' || v === 'RS') {
    sec.forEach((s) => { if (!s.parsed || !s.parsed.ok) genuineRFail++; });
  }
  console.log(`\n=== Variant ${v} ===`);
  console.log(`chunks=${sec.length}  ${v === 'S' ? '(soft prose — no JSON parse)' : (v === 'R' ? `rigidJSON_parseFails=${genuineRFail}/${sec.length}` : `rigidJSON_schemaForced_parseFails=${genuineRFail}/${sec.length}`)}`);
  console.log(`stage1Calls=${metrics.stage1Calls} stage1Ms=${metrics.stage1Ms} stage1CompTok=${metrics.stage1CompTok}`);
  console.log(`finalChars=${metrics.finalChars} finalCompTok=${metrics.finalCompTok} finalMs=${metrics.finalMs}`);
}

const sampleData = JSON.parse(readFileSync(join(SAMPLES, `${sm}.json`), 'utf8'));
const chs = sampleData.chapters.map((c) => c.title);
if (chs.length) {
  const sFinal = readFileSync(join(base, 'S', 'final.txt'), 'utf8').toLowerCase();
  const rFinal = readFileSync(join(base, 'R', 'final.txt'), 'utf8').toLowerCase();
  console.log(`\n=== Chapter topical coverage (${chs.length}; distinctive-word match) ===`);
  let sCount = 0, rCount = 0;
  chs.forEach((c, i) => {
    const w = distinctiveWord(c);
    const inS = w && sFinal.includes(w);
    const inR = w && rFinal.includes(w);
    if (inS) sCount++; if (inR) rCount++;
    console.log(String(i + 1).padStart(2), inS ? 'S✓' : 'S·', inR ? 'R✓' : 'R·', `(${w})`, c.slice(0, 38));
  });
  console.log(`chapters topped: S ${sCount}/${chs.length}  R ${rCount}/${chs.length}`);
}
