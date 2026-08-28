// probe-assembly.mjs — runs the ACTUAL designed pipeline (run-experiment.mjs runVariant) end-to-end
// and surfaces the FINAL assembly-call output for thinking OFF vs ON.
//
// Why this file exists (and why the older probes were deleted): the previous probes (probe-thinking,
// probe-retrieval, analyze) tested AROUND the pipeline — they fed pre-made sections or flattened
// prompts, never driving the real implementation. This probe calls runVariant(), which IS the
// candidate replacement pipeline (real buildChunks -> real RS leaves -> real assemble). So the
// output here reflects what the shipped feature would actually produce.
//
// Scope (per user): show the assembly FINAL stage for thinking OFF and thinking ON. Temperature is
// NOT passed (pipeline default). Stage-1 leaves stay thinking-off (reasoning only on final assemble).
//
// Usage: node probe-assembly.mjs [short|long|both]
// Exits 0. Writes results/probe-assembly/<sample>/<off|on>/final.txt + metrics.json.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVariant, resolveModel } from './run-experiment.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };
const OUT = join(__dirname, 'results', 'probe-assembly');

async function runOne(sample, thinking) {
  const tag = thinking ? 'on' : 'off';
  console.log(`\n=== sample=${sample} thinking=${tag} (RS variant, real pipeline) ===`);
  const r = await runVariant(sample, 'RS', SAMPLE_FILE[sample], { thinking });
  // runVariant writes results/<sample>/RS/final.txt + raw/. Copy the final to our probe dir.
  const srcFinal = join(__dirname, 'results', sample, 'RS', 'final.txt');
  const fs = await import('node:fs');
  const finalText = fs.readFileSync(srcFinal, 'utf8');
  const dir = join(OUT, sample, tag);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'final.txt'), finalText);
  const metrics = {
    sample, thinking: tag,
    finalChars: finalText.length,
    stage1Calls: r.stage1Calls, stage1CompTok: r.stage1CompTok,
    assembleMs: r.ms, assemblePromptTok: r.promptTokens, assembleCompTok: r.completionTokens,
    assembleReasoningTokens: r.reasoningTokens, assembleTruncated: r.truncated,
  };
  writeFileSync(join(dir, 'metrics.json'), JSON.stringify(metrics, null, 2));
  console.log(`  finalChars=${finalText.length} reasoningTokens=${r.reasoningTokens} truncated=${r.truncated} -> ${dir}/final.txt`);
  return metrics;
}

async function main() {
  await resolveModel(); // sets module-level MODEL_RESOLVED used by chat() inside runVariant
  const arg = process.argv[2] || 'both';
  const samples = arg === 'both' ? ['short', 'long'] : [arg];
  for (const s of samples) {
    if (!SAMPLE_FILE[s]) { console.error('Usage: node probe-assembly.mjs [short|long|both]'); process.exit(2); }
    await runOne(s, false);
    await runOne(s, true);
  }
  console.log(`\n✅ probe-assembly done. Compare results/probe-assembly/<sample>/off vs /on/final.txt`);
  process.exit(0);
}

main().catch((e) => { console.error('✗ probe-assembly failed:', e.message); process.exit(1); });
