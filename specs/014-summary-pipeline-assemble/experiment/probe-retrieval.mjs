// probe-retrieval.mjs — contained 014 retrieval-quality probe (no app import, self-exits).
//
// Question: does feeding RS structured leaves (key_points prose) into Level-2 embeddings
// beat the CURRENT approach (SemanticChunker.char-slice of the assembled summary)?
//
// Honest metric: each query has a TARGET keyword-set that SHOULD appear in the correct
// section's text. A query "hits@k" if any of the top-k retrieved sections contains >=1
// target keyword. This measures topic recall, not literal chapter-title string matching.
//
// Usage: node probe-retrieval.mjs <sample>     sample = short | long

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, 'results');
const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };
const EMBED_URL = process.env.BASE_URL || 'http://127.0.0.1:8000';
const EMBED_MODEL = process.env.EMBED_MODEL || 'embedding';

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

async function embed(text) {
  const res = await fetch(`${EMBED_URL}/v1/embeddings`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBED_MODEL, input: text.slice(0, 8000) }),
  });
  if (!res.ok) throw new Error(`embed ${res.status}`);
  const j = await res.json();
  return j.data[0].embedding;
}

// Simulate SemanticChunker.chunkByParagraphs(summary, 2000) — no-chapter fallback path.
// (Long sample HAS chapters, so prod uses chunkByChapters duration-ratio; we test the
// simpler paragraph cut to isolate prose-quality, the fair comparison vs RS key_points.)
function charSliceSections(summary, maxChars = 2000) {
  const parts = [];
  for (let i = 0; i < summary.length; i += maxChars) parts.push(summary.slice(i, i + maxChars));
  return parts.map((t, i) => ({ id: `S${i}`, text: t }));
}

function rsSections(secPath) {
  const sec = JSON.parse(readFileSync(secPath, 'utf8'));
  return sec
    .filter((s) => s.parsed && s.parsed.ok)
    .map((s, i) => ({ id: `RS${i}`, text: s.parsed.value.key_points.join(' '), title: s.parsed.value.topic }));
}

// Queries with TARGET keyword sets (should appear in the correct section).
const LONG_QUERIES = [
  { q: 'How does OpenAI decide to reset usage limits and is it permanent?', kw: ['reset', 'limit', 'refund', 'appreciation'] },
  { q: 'What is Qwen Sparse Attention and how does it reduce cost?', kw: ['sparse', 'qsa', 'attention', 'efficiency'] },
  { q: 'Sam Altman on competing with Anthropic and market strategy', kw: ['altman', 'anthropic', 'market', 'compet'] },
  { q: 'Merging ChatGPT and Codex into one agent', kw: ['codex', 'chatgpt', 'merge', 'unified'] },
  { q: 'Recursive self-improvement in AI model development', kw: ['recursive', 'self-improve', 'recursion'] },
  { q: 'Ultra fast mode latency and what it unlocks for users', kw: ['ultra', 'fast', 'latency', 'token speed'] },
  { q: 'Building OpenAI culture vs DeepMind internal process', kw: ['deepmind', 'culture', 'bottoms up', 'openai'] },
  { q: 'Reassuring people who are afraid of AI', kw: ['reassur', 'afraid', 'fear', 'adopt'] },
];

async function rankedHit(sections, queries, k = 3) {
  const secEmb = await Promise.all(sections.map((s) => embed(s.text)));
  const qEmb = await Promise.all(queries.map((q) => embed(q.q)));
  let hit1 = 0, hit3 = 0;
  const detail = [];
  for (let i = 0; i < queries.length; i++) {
    const scores = secEmb.map((e, j) => ({ j, s: cosine(qEmb[i], e) }));
    scores.sort((a, b) => b.s - a.s);
    const top = scores.slice(0, k);
    const topText = top.map((t) => sections[t.j].text.toLowerCase()).join(' ');
    const hit = queries[i].kw.some((w) => topText.includes(w));
    const hit1ok = queries[i].kw.some((w) => sections[top[0].j].text.toLowerCase().includes(w));
    if (hit) hit3++;
    if (hit1ok) hit1++;
    detail.push({
      query: queries[i].q,
      hit1: hit1ok, hit3: hit,
      top1: sections[top[0].j].text.slice(0, 55).replace(/\n/g, ' '),
    });
  }
  return { hit1, hit3, n: queries.length, detail };
}

async function main() {
  const sample = process.argv[2] || 'long';
  const sm = SAMPLE_FILE[sample];
  const base = join(ROOT, sample);

  const sSummary = readFileSync(join(base, 'S', 'final.txt'), 'utf8');
  const sSections = charSliceSections(sSummary);
  const rsPath = join(base, 'RS', 'sections.json');
  let rsSec = [];
  try { rsSec = rsSections(rsPath); } catch { console.error('RS sections missing — run long RS first'); process.exit(1); }

  console.log(`\n=== Retrieval probe: ${sample} ===`);
  console.log(`S (char-slice) sections: ${sSections.length} | RS (key_points) sections: ${rsSec.length}`);

  const rS = await rankedHit(sSections, LONG_QUERIES);
  const rRS = await rankedHit(rsSec, LONG_QUERIES);

  console.log(`\nS  : hit@1=${rS.hit1}/${rS.n}  hit@3=${rS.hit3}/${rS.n}`);
  console.log(`RS : hit@1=${rRS.hit1}/${rRS.n}  hit@3=${rRS.hit3}/${rRS.n}`);
  console.log('\n--- S detail ---');
  rS.detail.forEach((d) => console.log(`  ${d.hit1 ? '✓' : '✗'} ${d.query}  → ${d.top1}`));
  console.log('\n--- RS detail ---');
  rRS.detail.forEach((d) => console.log(`  ${d.hit1 ? '✓' : '✗'} ${d.query}  → ${d.top1}`));

  const probeDir = join(__dirname, 'results', 'probe');
  mkdirSync(probeDir, { recursive: true });
  writeFileSync(join(probeDir, `${sample}.json`), JSON.stringify({
    sample, sSectionCount: sSections.length, rsSectionCount: rsSec.length,
    S: { hit1: rS.hit1, hit3: rS.hit3, n: rS.n }, RS: { hit1: rRS.hit1, hit3: rRS.hit3, n: rRS.n },
  }, null, 2));
  console.log(`\n✓ probe written: ${join(probeDir, sample + '.json')}`);
  process.exit(0);
}

main().catch((e) => { console.error('✗ probe failed:', e.message); process.exit(1); });
