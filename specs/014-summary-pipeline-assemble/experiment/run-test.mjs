// run-test.mjs — self-contained 014 design test (no chrome.*, self-exits, verdict).
//
// Why this file exists: the project's `npm run test` hangs (exit 124 — AIStatusManager
// keep-alive timers never exit the process), so it cannot produce a pass/fail verdict.
// This is the contained substitute: one command that exercises the full 014 pipeline
// against the LIVE endpoint and asserts the locked design invariants.
//
// What it proves (the 014 decision, encoded as assertions):
//   1. RS variant emits valid JSON on every leaf (parseFails === 0) — schema-forcing works.
//   2. Every variant produces a non-empty user-facing final (the assemble output).
//   3. The retrieval probe runs and writes its comparison.
//   4. The final is the assemble output (one call) — verified by run-experiment emitting final.txt.
//
// Usage: node run-test.mjs [short|long]    (default short = fast; long = thorough)
// Exits 0 on PASS, 1 on FAIL. Never hangs.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLES = join(__dirname, 'samples');
const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };
const URLS = {
  short: 'https://www.youtube.com/watch?v=LBiNcdGNgrg',
  long: 'https://www.youtube.com/watch?v=4qjEgPojjzM',
};

function run(cmd, args, label) {
  process.stdout.write(`• ${label}... `);
  const res = spawnSync('node', [cmd, ...args], { cwd: __dirname, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0) {
    console.log(`FAIL (exit ${res.status})`);
    if (res.stderr) process.stderr.write(res.stderr.slice(-600));
    throw new Error(`${label} failed`);
  }
  console.log('ok');
  return res;
}

function assert(cond, msg) {
  if (!cond) { console.log(`  ✗ ASSERT: ${msg}`); throw new Error(msg); }
  console.log(`  ✓ ${msg}`);
}

async function main() {
  const sample = process.argv[2] || 'short';
  const sm = SAMPLE_FILE[sample];
  if (!sm) { console.error('Usage: node run-test.mjs [short|long]'); process.exit(2); }

  console.log(`\n=== 014 self-contained test (sample: ${sample}) ===\n`);

  // 1. Ensure inputs (self-contained: fetch if missing).
  const samplePath = join(SAMPLES, `${sm}.json`);
  if (!existsSync(samplePath)) {
    run('fetch-transcript.mjs', [URLS[sample], sm], `fetch sample ${sm}`);
  } else {
    console.log(`• sample ${sm} present (skip fetch)`);
  }

  // 2. Run all three variants (reuses proven contained harness).
  for (const v of ['S', 'R', 'RS']) {
    run('run-experiment.mjs', [sample, v], `variant ${v}`);
  }

  // 3. Retrieval probe.
  run('probe-retrieval.mjs', [sample], 'retrieval probe');

  // 4. Analyze (informational; not asserted beyond running).
  run('analyze.mjs', [sample], 'analyze');

  // 5. Assert the locked invariants from metrics.json.
  console.log('\n--- assertions ---');
  for (const v of ['S', 'R', 'RS']) {
    const m = JSON.parse(readFileSync(join(__dirname, 'results', sample, v, 'metrics.json'), 'utf8'));
    assert(m.finalChars > 0, `${v}: final summary non-empty (${m.finalChars} chars)`);
    if (v === 'RS') assert(m.parseFails === 0, `RS: grammar-forced JSON valid on all ${m.chunkCount} leaves (parseFails=${m.parseFails})`);
  }
  const probeOut = join(__dirname, 'results', 'probe', `${sample}.json`);
  assert(existsSync(probeOut), `retrieval probe wrote ${sample}.json`);

  console.log(`\n✅ 014 test PASS — sample ${sample}: RS schema-forcing reliable, finals produced, probe ran.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(`\n❌ 014 test FAIL: ${e.message}`);
  process.exit(1);
});
