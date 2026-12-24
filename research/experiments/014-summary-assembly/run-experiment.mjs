// run-experiment.mjs — contained 014 summarization experiment harness.
//
// NO chrome.*, NO app import, NO test-suite coupling. Hits the live OpenAI-compatible
// endpoint directly (Toolbox/llama-swap) so we observe real 4B/q8 behavior.
//
// Answers two questions from spec 014:
//   1. Rigid-JSON (R) vs soft-prose (S) leaf schema — does 4B/q8 emit reliable JSON?
//   2. Context-augmented ASSEMBLE merge — does it preserve section facts vs re-condense?
//
// Usage:
//   node run-experiment.mjs <sample> [variant]   sample = short | long   variant = S | R (default both)
//
// Output: results/<sample>/<variant>/  → sections.json, final.txt, metrics.json, raw/<call>.txt

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = join(__dirname, '../../fixtures/summary');
const RESULTS_DIR = join(__dirname, 'results');

// The experiment targets the OpenAI-compatible endpoint on 8000 (proven to serve qwen-4b chat).
// Note: the agent environment injects BASE_URL=8080 (llama-swap admin port) which REJECTS the
// OpenAI chat shape (400). So we do NOT read BASE_URL from env here — it would break the harness.
const BASE_URL = 'http://127.0.0.1:8000';
const MODEL = process.env.MODEL || null; // null => auto-discover via /v1/models
const MAX_CHUNK_CHARS = 4000; // no 2000-char truncation (D3 fix: full chunk to model)
const ASSEMBLE_BUDGET = 8000; // if combined sections exceed this, recursive map-reduce

// ---------- length-target (optional, opt-in) ----------
// Soft word target on the FINAL assemble call, to avoid a huge wall of text on long/high-volume
// videos WITHOUT dropping threads. Computed from leaf count (observable thread count) so the
// target can never ask to drop a whole leaf. OFF by default — only applied when opts.lengthTarget
// is set (CLI `--target auto`|N). TRIGGER gates 'auto' so short/low-volume runs are untouched.
const LENGTH_TRIGGER_LEAVES = 6;   // apply auto target only when sections.length >= this
const LENGTH_PER_LEAF_WORDS = 38;  // each leaf keeps ~this many words of digest
const LENGTH_MIN_WORDS = 300;      // floor (~1,900 chars; short sample lands here)
const LENGTH_MAX_WORDS = 850;      // ceiling (~5,200 chars)
// ---------- leaf key-point cap (structural compression, volume-aware) ----------
// Compression decided at Stage-1 where structure lives: cap TOTAL digest points and distribute per
// leaf, so final length scales with content volume (long => tighter per thread, short => full). This
// makes compression topic/volume-aware WITHOUT a global word target the model ignores. Enforced by
// slicing parsed key_points. OFF when leafCap is undefined.
const KP_MAX_TOTAL = 48; // total digest points budget across all leaves
const KP_MIN = 2;        // floor per leaf
const KP_MAX = 6;        // ceiling per leaf (short / single-chunk keeps full detail)
function computeLeafKeyPointCap(leafCount) {
  if (leafCount <= 1) return KP_MAX;
  return Math.max(KP_MIN, Math.min(KP_MAX, Math.round(KP_MAX_TOTAL / leafCount)));
}

// ---------- model endpoint ----------
async function resolveModel() {
  if (MODEL) return MODEL;
  const res = await fetch(`${BASE_URL}/v1/models`);
  if (!res.ok) throw new Error(`/v1/models failed ${res.status}`);
  const j = await res.json();
  const ids = (j.data || []).map((m) => m.id);
  if (!ids.length) throw new Error('no models listed by endpoint');
  console.log('  available models:', ids.join(', '));
  // Target is the Qwen ~4B model on this endpoint (matches prod: Qwen3.5-4B class, q8).
  const pick = ids.find((i) => /^qwen-4b$/i.test(i)) || ids.find((i) => /qwen.*4b/i.test(i)) || ids[0];
  console.log('  using model:', pick);
  MODEL_RESOLVED = pick; // assign module-level so chat() (and importers) see it
  return pick;
}

// chat() — production path. `thinking` (default false) enables reasoning on this endpoint via
// chat_template_kwargs. When thinking is on, the call needs HEADROOM: max_tokens is the TOTAL
// (reasoning + answer) budget, and reasoning can consume ~18k tokens before the answer, so a small
// budget truncates the answer (finish=length). Callers requesting thinking must pass a large maxTokens.
async function chat(prompt, { maxTokens, temperature = 0.3, label, forceJson = false, thinking = false }) {
  const body = {
    model: MODEL_RESOLVED,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: maxTokens,
    temperature,
    chat_template_kwargs: { enable_thinking: thinking },
  };
  if (forceJson) {
    body.response_format = {
      type: 'json_schema',
      json_schema: {
        name: 'summary_section',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            topic: { type: 'string' },
            key_points: { type: 'array', items: { type: 'string' } },
            entities: { type: 'array', items: { type: 'string' } },
          },
          required: ['topic', 'key_points', 'entities'],
          additionalProperties: false,
        },
      },
    };
  }
  const t0 = Date.now();
  const res = await fetch(`${BASE_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`chat ${res.status}: ${txt.slice(0, 200)}`);
  }
  const j = await res.json();
  const content = j.choices?.[0]?.message?.content ?? '';
  const usage = j.usage || {};
  return {
    content,
    finish: j.choices?.[0]?.finish_reason ?? '?',
    reasoning: j.choices?.[0]?.message?.reasoning_content ?? '',
    ms: Date.now() - t0,
    promptTokens: usage.prompt_tokens || 0,
    completionTokens: usage.completion_tokens || 0,
  };
}

let MODEL_RESOLVED = null;

// ---------- chunking (sentence-boundary, chapter-aware, NO truncation) ----------
function splitSentences(text) {
  // keep it simple: split on sentence enders, keep the ender
  return text.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || [text];
}

function buildChunks(segments, chapters) {
  // Group by chapter if chapters exist; else one group.
  const groups = [];
  if (chapters && chapters.length) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const end = chapters[i + 1]?.start ?? Infinity;
      const segs = segments.filter((s) => s.start >= ch.start && s.start < end);
      groups.push({ chapter: ch, segs });
    }
  } else {
    groups.push({ chapter: null, segs: segments });
  }

  const chunks = [];
  for (const g of groups) {
    const full = g.segs.map((s) => s.text).join(' ');
    const sentences = splitSentences(full);
    let cur = '';
    let repStart = g.segs[0]?.start ?? 0;
    for (const sent of sentences) {
      if (cur && (cur.length + sent.length) > MAX_CHUNK_CHARS) {
        chunks.push({ text: cur.trim(), chapterTitle: g.chapter?.title || null, chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null, repStart });
        cur = '';
      }
      cur += sent + ' ';
    }
    if (cur.trim()) {
      chunks.push({ text: cur.trim(), chapterTitle: g.chapter?.title || null, chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null, repStart });
    }
  }
  return chunks;
}

// ---------- stage 1 prompts ----------
function stage1PromptS(text, label) {
  return `You are summarizing part of a YouTube video transcript.
Write a tight section summary:
- One-line TOPIC: <the subject of this excerpt>
- 3-6 bullet KEY POINTS (each a complete, factual sentence)
- Name specific entities (tools, people, numbers, techniques) inline.
Use only information present in the excerpt. No preamble, no commentary.

TRANSCRIPT EXCERPT [${label}]:
${text}`;
}

function stage1PromptR(text, label, maxPoints = 6) {
  return `Summarize this part of a YouTube video transcript as strict JSON only.
Schema: {"topic": string, "key_points": string[], "entities": string[]}
- topic: one-line subject of this excerpt
- key_points: 2-6 complete factual sentences; output EXACTLY ${maxPoints} key_points (no more, no fewer) — pick the ${maxPoints} most important, drop the rest
- entities: specific names, tools, numbers mentioned
Use only information present. Output ONLY valid JSON, no markdown, no commentary.

TRANSCRIPT EXCERPT [${label}]:
${text}`;
}

function parseRigid(content) {
  let txt = content.trim();
  // strip ```json fences if present
  txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    const obj = JSON.parse(txt);
    if (typeof obj.topic === 'string' && Array.isArray(obj.key_points)) return { ok: true, value: obj };
  } catch { /* fall through */ }
  // salvage: try to find first {...}
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const obj = JSON.parse(m[0]);
      if (typeof obj.topic === 'string' && Array.isArray(obj.key_points)) return { ok: true, value: obj, salvaged: true };
    } catch { /* ignore */ }
  }
  return { ok: false, value: null };
}

function sectionToTextS(section) {
  return section.prose;
}
function sectionToTextR(section) {
  const v = section.parsed.value;
  return `TOPIC: ${v.topic}\nKEY POINTS:\n- ${v.key_points.join('\n- ')}\nENTITIES: ${v.entities?.join(', ') || ''}`;
}

// ---------- assemble (context-augmented, chapter order preserved) ----------
function assemblePrompt(sectionsText, chapters, lengthTarget) {
  const withOrder = sectionsText
    .map((s, i) => {
      const ch = s.chapterTitle ? `Chapter ${s.chapterIndex + 1}: ${s.chapterTitle}` : `Section ${i + 1}`;
      return `[${ch}]\n${s.text}`;
    })
    .join('\n\n');
  let prompt = `You are assembling the FINAL user-facing summary of a video from per-section notes, IN ORDER.
Write ONE fluid prose block (article style) — do NOT use chapter headers or bullet lists as a
backend structure; you may mention a chapter/topic in passing where natural.
INTEGRATE the notes: preserve every distinct fact, example, and entity; combine redundant points;
flow naturally from one idea to the next; keep the original section/chapter order as a narrative spine.
Aim for readability — scannable, not padded. Use ONLY the information in the notes. No preamble.`;
  if (lengthTarget) {
    prompt += `

LENGTH GUIDANCE: aim for roughly ${lengthTarget} words. Preserve EVERY distinct topic, decision, named
entity, product, and figure carried in the notes above — never drop a thread to hit the count. Trim
redundant elaboration, repeated points, and connective filler instead. No padding; no introductory
framing that adds no information.`;
  }
  prompt += `

PER-SECTION NOTES:
${withOrder}`;
  return prompt;
}

async function assemble(sections, chapters, dir, opts = {}) {
  // sections: [{chapterTitle, chapterIndex, text}]
  // opts: { thinking (bool, default false), maxTokens (default 3000), temperature (default 0.3),
  //         lengthTarget (undefined|'auto'|number) — soft word target on the final call (opt-in). }
  // Returns { text, ms, promptTokens, completionTokens, finish, reasoning } — this IS the final.
  // When thinking is on, maxTokens MUST be large (reasoning ~18k + answer) or the answer truncates.
  const { thinking = false, maxTokens = 3000, temperature = 0.3, lengthTarget, lengthTrigger } = opts;
  let target = lengthTarget;
  if (target === 'auto') target = computeLengthTarget(sections.length, lengthTrigger); // null if below trigger
  let totMs = 0, totPt = 0, totCt = 0, totReasoning = 0;
  let truncated = false;
  const runMerge = async (parts, depth) => {
    const combined = parts.map((p) => p.text).join('\n\n');
    if (combined.length <= ASSEMBLE_BUDGET || parts.length === 1) {
      const r = await chat(assemblePrompt(parts, chapters, target), { maxTokens, temperature, label: `assemble-d${depth}`, thinking });
      writeFileSync(join(dir, `raw/assemble-d${depth}.txt`), r.content);
      totMs += r.ms; totPt += r.promptTokens; totCt += r.completionTokens; totReasoning += r.reasoning?.length || 0;
      if (r.finish === 'length') truncated = true;
      return r.content;
    }
    // recursive map-reduce: split into groups
    const groups = [];
    let acc = 0;
    let cur = [];
    for (const p of parts) {
      if (acc > ASSEMBLE_BUDGET && cur.length) { groups.push(cur); cur = []; acc = 0; }
      cur.push(p); acc += p.text.length;
    }
    if (cur.length) groups.push(cur);
    const merged = [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const r = await chat(assemblePrompt(g, chapters), { maxTokens, temperature, label: `assemble-d${depth}-g${i}`, thinking });
      writeFileSync(join(dir, `raw/assemble-d${depth}-g${i}.txt`), r.content);
      totMs += r.ms; totPt += r.promptTokens; totCt += r.completionTokens; totReasoning += r.reasoning?.length || 0;
      if (r.finish === 'length') truncated = true;
      merged.push({ chapterTitle: g[0].chapterTitle, chapterIndex: g[0].chapterIndex, text: r.content });
    }
    return runMerge(merged, depth + 1);
  };
  const text = await runMerge(sections, 0);
  return { text, ms: totMs, promptTokens: totPt, completionTokens: totCt, reasoningTokens: totReasoning, truncated };
}

// ---------- driver ----------
async function runVariant(sampleName, variant, sampleFile, opts = {}) {
  // variant: S = soft prose, R = rigid JSON (prompt only), RS = rigid JSON (schema-forced)
  // opts: { thinking (bool, default false) } — toggles reasoning ONLY on the final assemble call.
  //       Stage-1 leaves stay thinking-off (no reasoning needed for structured extraction).
  const { thinking = false } = opts;
  const forceJson = variant === 'R' || variant === 'RS';
  const useSchema = variant === 'RS';
  const samplePath = join(SAMPLES_DIR, `${sampleFile}.json`);
  const sample = JSON.parse(readFileSync(samplePath, 'utf8'));
  const dir = opts.outDir || join(RESULTS_DIR, sampleName, variant); // isolated per-invocation when outDir given
  mkdirSync(join(dir, 'raw'), { recursive: true });

  const chunks = buildChunks(sample.segments, sample.chapters);
  console.log(`  ${variant}: ${chunks.length} chunks from ${sample.segments.length} segments, ${sample.chapters.length} chapters`);

  // Structural compression: cap key_points per leaf, distributed from a total budget so final
  // length scales with volume (long => tighter per thread). opts.leafCap: number = explicit cap,
  // null = force off, undefined = auto (RS only).
  const leafCap = opts.leafCap !== undefined ? opts.leafCap
    : (variant === 'RS' ? computeLeafKeyPointCap(chunks.length) : undefined);
  console.log(`  leafKeyPointCap = ${leafCap ?? 'off'} (${chunks.length} chunks)`);

  const sections = [];
  let stage1Calls = 0, stage1Ms = 0, stage1PromptTok = 0, stage1CompTok = 0;
  let parseFails = 0, salvaged = 0;

  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const label = c.chapterTitle ? `Chapter ${c.chapterIndex + 1}: ${c.chapterTitle}` : `Part ${i + 1}`;
    const prompt = (variant === 'R' || variant === 'RS') ? stage1PromptR(c.text, label, leafCap ?? 6) : stage1PromptS(c.text, label);
    const maxTok = (variant === 'R' || variant === 'RS') ? 800 : 1000;
    const r = await chat(prompt, { maxTokens: maxTok, label: `s1-${i}`, forceJson: useSchema });
    stage1Calls++; stage1Ms += r.ms; stage1PromptTok += r.promptTokens; stage1CompTok += r.completionTokens;
    writeFileSync(join(dir, `raw/s1-${i}.txt`), r.content);

    let parsed = null;
    if (forceJson) {
      const pr = parseRigid(r.content);
      if (pr.ok) { parsed = pr; if (pr.salvaged) salvaged++; }
      else parseFails++;
    }

    // Enforce the cap structurally: slice key_points so the merge/final can't exceed it.
    if (parsed?.ok && leafCap && Array.isArray(parsed.value.key_points)) {
      parsed.value.key_points = parsed.value.key_points.slice(0, leafCap);
    }
    sections.push({
      chapterTitle: c.chapterTitle,
      chapterIndex: c.chapterIndex,
      repStart: c.repStart,
      prose: r.content,
      parsed,
      text: forceJson ? (parsed?.ok ? sectionToTextR({ parsed }) : r.content) : r.content,
    });
  }

  // Final-string contract: the assemble output IS the user-facing summary (one call, no
  // trailing re-stuff). See spec.md §Final-string contract. `thinking` toggles reasoning here only.
  const assembled = await assemble(sections, sample.chapters, dir, { thinking, maxTokens: thinking ? 16000 : 3000, lengthTarget: opts.lengthTarget, lengthTrigger: opts.lengthTrigger });
  writeFileSync(join(dir, 'final.txt'), assembled.text);
  writeFileSync(join(dir, 'sections.json'), JSON.stringify(sections.map((s) => ({ chapterTitle: s.chapterTitle, chapterIndex: s.chapterIndex, repStart: s.repStart, prose: s.prose, parsed: s.parsed })), null, 2));

  const metrics = {
    sample: sampleName, variant, model: MODEL_RESOLVED,
    chunkCount: chunks.length, segmentCount: sample.segments.length, chapterCount: sample.chapters.length,
    stage1Calls, stage1Ms, stage1PromptTok, stage1CompTok,
    parseFails, parseSuccess: stage1Calls - parseFails, salvaged,
    finalChars: assembled.text.length, finalMs: assembled.ms, finalPromptTok: assembled.promptTokens, finalCompTok: assembled.completionTokens,
  };
  writeFileSync(join(dir, 'metrics.json'), JSON.stringify(metrics, null, 2));
  console.log(`  ${variant} done → ${dir}`);
  console.log('  metrics:', JSON.stringify(metrics));
  return metrics;
}

async function main() {
  const sampleName = process.argv[2];
  const onlyVariant = process.argv[3]; // S | R | RS | undefined(all three)
  // Friendly name → actual sample file (kept descriptive on disk).
  const SAMPLE_FILE = { short: 'short-5min', long: 'long-interview' };
  if (!sampleName || !Object.keys(SAMPLE_FILE).includes(sampleName)) {
    console.error('Usage: node run-experiment.mjs <short|long> [S|R|RS]');
    process.exit(2);
  }
  const sampleFile = SAMPLE_FILE[sampleName];
  MODEL_RESOLVED = await resolveModel();
  const variants = onlyVariant ? [onlyVariant] : ['S', 'R', 'RS'];
  const all = [];
  for (const v of variants) all.push(await runVariant(sampleName, v, sampleFile));
  writeFileSync(join(RESULTS_DIR, sampleName, 'summary.json'), JSON.stringify(all, null, 2));
  console.log('\n✓ experiment complete:', sampleName, '→', join(RESULTS_DIR, sampleName));
  process.exit(0);
}

// Guard: only auto-run when executed directly (not when imported by probe-thinking.mjs).
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error('✗ experiment failed:', e.message); process.exit(1); });
}

export { assemble, assemblePrompt, chat, resolveModel, buildChunks, runVariant, computeLeafKeyPointCap, LENGTH_TRIGGER_LEAVES, ASSEMBLE_BUDGET, BASE_URL, RESULTS_DIR, SAMPLES_DIR };


