// probe-assembly.mjs — STANDALONE experiment harness for spec 014. NOT part of `npm run test`.
//
// Boundary (do not violate): this file lives under research/experiments/014-summary-assembly/ and is run ONLY via
// `npm run experiment` (or `node probe-assembly.mjs`). It must NEVER be imported by tests/run-all.js
// or any suite under tests/ — it drives the live model endpoint, regenerates result artifacts, and
// self-exits; pulling it into the unit/integration suite would make `npm run test` non-hermetic,
// hang (keep-alive timers), and regenerate experiment outputs on every test run. The candidate
// pipeline it drives (run-experiment.mjs) is guarded so importing it does not auto-run main().
//
// It runs the ACTUAL designed pipeline (run-experiment.mjs runVariant) end-to-end and surfaces the
// FINAL assembly-call output. Default mode compares thinking OFF vs ON. Optional --target flag
// injects a soft length target on the final assemble call (opt-in; does not affect any run that
// omits it).
//
// Scope: show the assembly FINAL stage. Temperature is NOT passed (pipeline default). Stage-1 leaves
// stay thinking-off (reasoning only on final assemble, and we keep it OFF per the faithfulness finding).
//
// Usage:
//   node probe-assembly.mjs [short|long|both] [--target auto|N|off] [--trigger N]
//   --target auto : soft word target scaled from leaf count (gated by trigger; long sample gets it)
//   --target N    : explicit word target (e.g. 700)
//   --target off  : no length directive (default)
//   --trigger N   : override LENGTH_TRIGGER_LEAVES (min leaves before 'auto' applies)
// Exits 0. Writes results/probe-assembly/<sample>/<off|on>[-t<target>]/final.txt + metrics.json.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVariant, resolveModel, LENGTH_TRIGGER_LEAVES } from './run-experiment.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };
const OUT = join(__dirname, 'results', 'probe-assembly');

function parseArgs(argv) {
  const pos = argv.filter((a) => !a.startsWith('--'));
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--target') flags.target = argv[i + 1];
    if (argv[i] === '--trigger') flags.trigger = parseInt(argv[i + 1], 10);
    if (argv[i] === '--cap') flags.cap = argv[i + 1];
  }
  return { sample: pos[0] || 'both', target: flags.target || 'off', trigger: flags.trigger, cap: flags.cap || 'auto' };
}

async function runOne(sample, thinking, lengthTarget, tagSuffix, lengthTrigger, leafCap) {
  const tag = (thinking ? 'on' : 'off') + tagSuffix;
  console.log(`\n=== sample=${sample} thinking=${thinking ? 'on' : 'off'} target=${lengthTarget ?? 'none'} leafCap=${leafCap ?? 'auto'} (RS, real pipeline) ===`);
  // Isolated scratch dir per invocation so overlapping runs never clobber each other's raw digests.
  const outDir = join(OUT, sample, tag, 'run');
  const r = await runVariant(sample, 'RS', SAMPLE_FILE[sample], { thinking, lengthTarget, lengthTrigger, outDir, leafCap });
  const srcFinal = join(outDir, 'final.txt'); // the final THIS run produced (not a shared path)
  const fs = await import('node:fs');
  const finalText = fs.readFileSync(srcFinal, 'utf8');
  const dir = join(OUT, sample, tag);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'final.txt'), finalText);
  const metrics = {
    sample, thinking: thinking ? 'on' : 'off', lengthTarget: lengthTarget ?? null,
    finalChars: finalText.length, finalWords: finalText.trim().split(/\s+/).length,
    stage1Calls: r.stage1Calls, stage1CompTok: r.stage1CompTok,
    assembleMs: r.ms, assemblePromptTok: r.promptTokens, assembleCompTok: r.completionTokens,
    assembleTruncated: r.truncated,
  };
  writeFileSync(join(dir, 'metrics.json'), JSON.stringify(metrics, null, 2));
  console.log(`  finalChars=${finalText.length} finalWords=${metrics.finalWords} truncated=${r.truncated} -> ${dir}/final.txt`);
  return metrics;
}

async function main() {
  const { sample, target, trigger, cap } = parseArgs(process.argv.slice(2));
  const samples = sample === 'both' ? ['short', 'long'] : [sample];
  if (!SAMPLE_FILE[ samples[0] ]) { console.error('Usage: node probe-assembly.mjs [short|long|both] [--target auto|N|off] [--trigger N] [--cap auto|N|off]'); process.exit(2); }
  await resolveModel(); // sets module-level MODEL_RESOLVED used by chat() inside runVariant

  // Resolve the lengthTarget value for 'auto' up front so the tag dir is stable.
  let lengthTarget = undefined;
  let tagSuffix = '';
  const trig = Number.isInteger(trigger) ? trigger : LENGTH_TRIGGER_LEAVES;
  if (target !== 'off') {
    if (target === 'auto') {
      lengthTarget = 'auto';
      tagSuffix = `-tauto`;
    } else {
      const n = parseInt(target, 10);
      if (!Number.isFinite(n)) { console.error('Bad --target (use auto|N|off)'); process.exit(2); }
      lengthTarget = n;
      tagSuffix = `-t${n}`;
    }
  }
  // Resolve leafCap: auto => undefined (runVariant computes from leaf count); N => number; off => null (force off)
  let leafCap = undefined;
  let capSuffix = '';
  if (cap === 'off') { leafCap = null; capSuffix = '-capoff'; }
  else if (cap !== 'auto') {
    const n = parseInt(cap, 10);
    if (!Number.isFinite(n)) { console.error('Bad --cap (use auto|N|off)'); process.exit(2); }
    leafCap = n; capSuffix = `-cap${n}`;
  }
  tagSuffix += capSuffix;
  void trig; // trigger is consumed inside run-experiment computeLengthTarget via LENGTH_TRIGGER_LEAVES default

  for (const s of samples) {
    await runOne(s, false, lengthTarget, tagSuffix, trigger, leafCap); // thinking OFF (locked)
    // thinking ON kept for reference only if explicitly comparing; default off to save tokens:
    // uncomment the next line to also produce the ON variant under the same target.
    // await runOne(s, true, lengthTarget, tagSuffix, trigger, leafCap);
  }
  console.log(`\n✅ probe-assembly done. Compare results/probe-assembly/<sample>/<off|on>${tagSuffix}/final.txt`);
  process.exit(0);
}

main().catch((e) => { console.error('✗ probe-assembly failed:', e.message); process.exit(1); });
