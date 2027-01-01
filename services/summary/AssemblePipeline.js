// AssemblePipeline.js — RS-leaf + recursive-assemble summary pipeline (spec 014)
//
// Ported from research/experiments/014-summary-assembly/run-experiment.mjs (the reference
// implementation, empirically validated on the live qwen-4b endpoint). Framework-free: no
// chrome.*, no hardcoded endpoint, no direct fetch. Every model call goes through an injected
// `callLLM`, so production passes its aiClient-bound wrapper and the experiment passes its chat().
//
// Design (locked per spec.md §Session state):
//   - Stage-1 leaves emit rigid JSON {topic, key_points[], entities[]}, schema-forced by the
//     caller (response_format json_schema+strict) — reliable parse (0/18 fails on the long sample).
//   - A volume-aware structural cap (computeLeafKeyPointCap) replaces the rejected soft word-target.
//   - assemble() recursively merges leaves into ONE fluid prose block = the user-facing summary.
//     Thinking OFF on the final call (ON hallucinates named entities on the real 4B path).
//
// callLLM signature: (prompt, opts) => Promise<{content}>  (normalized; we read .content)
//   opts: { maxTokens?, temperature?, thinking?, forceJson?, responseFormat? }
//   - forceJson / responseFormat are caller-supplied; AssemblePipeline itself never pins an endpoint.

// ---------- leaf key-point cap (structural compression, volume-aware) ----------
// Compression decided at Stage-1 where structure lives: cap TOTAL digest points and distribute per
// leaf, so final length scales with content volume (long => tighter per thread, short => full).
// Named + tunable (spec flags KP_MAX_TOTAL=48 as aggressive; do NOT hard-lock from 2 samples).
export const KP_MAX_TOTAL = 48; // total digest points budget across all leaves
export const KP_MIN = 2;        // floor per leaf
export const KP_MAX = 6;        // ceiling per leaf (short / single-chunk keeps full detail)

export function computeLeafKeyPointCap(leafCount) {
  if (leafCount <= 1) return KP_MAX;
  return Math.max(KP_MIN, Math.min(KP_MAX, Math.round(KP_MAX_TOTAL / leafCount)));
}

// ---------- chunking (segment-boundary, chapter-aware, NO truncation) ----------
const MAX_CHUNK_CHARS = 4000; // D3 fix: full chunk to model, no 2000-char silent cut

/**
 * Group transcript segments into chapter-bounded (or single) chunks of <= MAX_CHUNK_CHARS,
 * never splitting a segment across chunks. Returns [{ text, chapterTitle, chapterIndex, segStart, segEnd }].
 * @param {Array<{start:number,text:string}>} segments
 * @param {Array<{start:number,end?:number,title:string}>} [chapters]
 */
export function buildChunks(segments, chapters) {
  const groups = [];
  if (chapters && chapters.length) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const end = chapters[i + 1]?.start ?? Infinity;
      const segIndices = [];
      for (let j = 0; j < segments.length; j++) {
        if (segments[j].start >= ch.start && segments[j].start < end) {
          segIndices.push(j);
        }
      }
      groups.push({ chapter: ch, segIndices });
    }
  } else {
    groups.push({ chapter: null, segIndices: segments.map((_, i) => i) });
  }

  const chunks = [];
  for (const g of groups) {
    let cur = '';
    let segStart = null;
    let segEnd = null;
    for (const idx of g.segIndices) {
      const seg = segments[idx];
      const segText = seg.text + ' ';
      if (cur && (cur.length + segText.length) > MAX_CHUNK_CHARS) {
        chunks.push({
          text: cur.trim(),
          chapterTitle: g.chapter?.title || null,
          chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
          segStart,
          segEnd: segEnd ?? segStart ?? 0
        });
        cur = '';
        segStart = null;
        segEnd = null;
      }
      if (segStart === null) segStart = idx;
      segEnd = idx + 1;
      cur += segText;
    }
    if (cur.trim()) {
      chunks.push({
        text: cur.trim(),
        chapterTitle: g.chapter?.title || null,
        chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
        segStart,
        segEnd: segEnd ?? segStart ?? 0
      });
    }
  }
  return chunks;
}

// ---------- stage-1 prompts ----------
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

/**
 * The JSON schema the caller forwards via response_format (strict). AssemblePipeline stays
 * endpoint-agnostic: it only *defines* the schema; the caller (aiClient wrapper) decides whether
 * the active provider honors response_format at all (local llama.cpp/vLLM do; cloud may not).
 */
export const RS_LEAF_SCHEMA = {
  type: 'json_schema',
  json_schema: {
    name: 'summary_section',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        topic: { type: 'string' },
        key_points: { type: 'array', items: { type: 'string' } },
        entities: { type: 'array', items: { type: 'string' } }
      },
      required: ['topic', 'key_points', 'entities'],
      additionalProperties: false
    }
  }
};

export function stage1Prompt(text, label, maxPoints = 6) {
  return stage1PromptR(text, label, maxPoints);
}

/**
 * Salvage-tolerant parse of a rigid RS leaf. Accepts clean JSON, ```json fences, and JSON
 * embedded in prose. Returns { ok, value, salvaged }.
 */
export function parseRigid(content) {
  let txt = (content || '').trim();
  txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    const obj = JSON.parse(txt);
    if (typeof obj.topic === 'string' && Array.isArray(obj.key_points)) return { ok: true, value: obj };
  } catch { /* fall through */ }
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const obj = JSON.parse(m[0]);
      if (typeof obj.topic === 'string' && Array.isArray(obj.key_points)) return { ok: true, value: obj, salvaged: true };
    } catch { /* ignore */ }
  }
  return { ok: false, value: null };
}

/** Render a parsed leaf as the text fed to assemble(). */
export function sectionToText(parsed) {
  const v = parsed.value;
  return `TOPIC: ${v.topic}\nKEY POINTS:\n- ${v.key_points.join('\n- ')}\nENTITIES: ${v.entities?.join(', ') || ''}`;
}

// ---------- assemble (context-augmented, chapter order preserved) ----------
const ASSEMBLE_BUDGET = 8000; // if combined sections exceed this, recursive map-reduce

// Resolve a section's display label from whichever title field the source happens to carry
// (RS artifact: chapterTitle|title; legacy persisted shape: sectionTitle). Keeps regen tolerant
// of both the faithful RS-leaf shape and older entries that were saved with the sectionTitle shape.
function sectionLabel(s, i) {
  const title = s.chapterTitle ?? s.title ?? s.sectionTitle ?? null;
  if (title && s.chapterIndex != null) return `Chapter ${s.chapterIndex + 1}: ${title}`;
  // No chapter index (legacy SemanticChunker shape): still surface the title so it isn't lost.
  if (title) return `Section ${i + 1}: ${title}`;
  return `Section ${i + 1}`;
}

function assemblePrompt(sectionsText, chapters, lengthTarget, feedback) {
  const withOrder = sectionsText
    .map((s, i) => `[${sectionLabel(s, i)}]\n${s.text}`)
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
  // Feedback is applied EXACTLY ONCE, at the top-level final merge — never into per-block merges,
  // so it can't cause drift (each block would optimise a directive it only partially sees). The
  // directive therefore shapes the whole summary coherently from the merged sub-summaries.
  if (feedback && feedback.trim()) {
    prompt += `\n\nUSER REGENERATION DIRECTIVE (apply to the whole summary; do not drop distinct facts the directive does not address):
${feedback.trim()}`;
  }
  prompt += `

PER-SECTION NOTES:
${withOrder}`;
  return prompt;
}

/**
 * Recursively assemble section notes into ONE fluid prose summary.
 * @param {Array<{chapterTitle:?,chapterIndex:?,text:string}>} sections
 * @param {Array} [chapters] - for context only
 * @param {Object} opts
 *   callLLM: (prompt, o) => Promise<{content}>  (REQUIRED, injected — no endpoint here)
 *   thinking?: bool (default false — locked OFF; ON hallucinates entities)
 *   maxTokens?: number (default 3000; 16000 when thinking on to leave answer headroom)
 *   temperature?: number (default 0.3)
 *   lengthTarget?: undefined|'auto'|number — soft word target on the FINAL call only (opt-in;
 *     used by the design/018 depth option: quick ~350 / deep ~1200 words; standard => off).
 *     Lands on the feedback merge when a directive exists, otherwise on the terminating
 *     call of the merge recursion; per-block merges always stay target-free.
 * @returns {Promise<{text:string, truncated:boolean, promptTokens:number, completionTokens:number}>}
 */
export async function assemble(sections, chapters, opts = {}) {
  const { callLLM, thinking = false, maxTokens = thinking ? 16000 : 3000, temperature = 0.3, lengthTarget, feedback } = opts;
  if (typeof callLLM !== 'function') throw new Error('assemble requires an injected callLLM');

  // design/018: the length target lands on the FINAL call only. When a feedback directive
  // exists, that final call is the feedback merge below (so the recursive merge runs
  // target-free); otherwise it is the terminating call of this recursion.
  const directivePresent = !!(feedback && feedback.trim());
  const mergeLengthTarget = directivePresent ? undefined : lengthTarget;

  let totPt = 0, totCt = 0, truncated = false;

  const runMerge = async (parts, depth) => {
    const combined = parts.map((p) => p.text).join('\n\n');
    if (combined.length <= ASSEMBLE_BUDGET || parts.length === 1) {
      const r = await callLLM(assemblePrompt(parts, chapters, mergeLengthTarget, ''), {
        maxTokens, temperature, thinking, label: `assemble-d${depth}`
      });
      const content = r?.content ?? '';
      // best-effort token accounting (caller may omit)
      totPt += r?.promptTokens || 0;
      totCt += r?.completionTokens || 0;
      if (r?.finish === 'length') truncated = true;
      return content;
    }
    // recursive map-reduce: split into groups under the budget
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
      const r = await callLLM(assemblePrompt(g, chapters, undefined, ''), {
        maxTokens, temperature, thinking, label: `assemble-d${depth}-g${i}`
      });
      totPt += r?.promptTokens || 0;
      totCt += r?.completionTokens || 0;
      if (r?.finish === 'length') truncated = true;
      // Carry the block's chapter label forward (tolerant of chapterTitle|title|sectionTitle legacy shape).
      const head = g[0];
      const label = head.chapterTitle ?? head.title ?? head.sectionTitle ?? null;
      merged.push({
        chapterTitle: label,
        chapterIndex: head.chapterIndex ?? null,
        title: head.title ?? label,
        text: r?.content ?? ''
      });
    }
    return runMerge(merged, depth + 1);
  };

  // Normal recursive merge (per-block merges are directive-free; no drift). Feedback is applied
  // EXACTLY ONCE, as a final single call on the merged text — never inside per-block merges, so the
  // directive shapes the whole summary coherently. This is the only place feedback lands.
  // design/018: when a directive exists this feedback merge IS the final call, so the length
  // target lands here too (the recursive merge above ran target-free).
  const mergedText = await runMerge(sections, 0);
  let text = mergedText;
  if (directivePresent) {
    const r = await callLLM(assemblePrompt([{ chapterTitle: 'Final', chapterIndex: 0, text: mergedText }], chapters, lengthTarget, feedback), {
      maxTokens, temperature, thinking, label: 'assemble-final-feedback'
    });
    totPt += r?.promptTokens || 0;
    totCt += r?.completionTokens || 0;
    if (r?.finish === 'length') truncated = true;
    text = r?.content ?? mergedText;
  }
  return { text, truncated, promptTokens: totPt, completionTokens: totCt };
}

/**
 * Generate RS leaves from chunks, then assemble into the final summary.
 * Single entry point used by Summarizer. Returns the section texts (for assemble) and the parsed
 * leaves (for the structured sections[] artifact).
 *
 * @param {Array} chunks - from buildChunks
 * @param {Object} opts
 *   callLLM, thinking, maxTokens, temperature, lengthTarget (passed to assemble)
 *   leafCap: number|'auto'|null — explicit cap, auto (compute from leaf count), or null (off)
 *   responseFormat: schema object to forward for structured stage-1 (caller decides support)
 * @returns {Promise<{sections:Array, leaves:Array, truncated:boolean}>}
 *   sections: [{chapterTitle, chapterIndex, segStart, segEnd, text}]  (feed to assemble)
 *   leaves:   [{chapterTitle, chapterIndex, segStart, segEnd, parsed}]  (structured artifact; parsed null on fail)
 */
export async function generateRSLeaves(chunks, opts = {}) {
  const { callLLM, leafCap = 'auto', responseFormat } = opts;
  if (typeof callLLM !== 'function') throw new Error('generateRSLeaves requires an injected callLLM');

  const cap = leafCap === 'auto' ? computeLeafKeyPointCap(chunks.length)
    : (leafCap === null || leafCap === undefined ? undefined : leafCap);

  const sections = [];
  const leaves = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const label = c.chapterTitle ? `Chapter ${c.chapterIndex + 1}: ${c.chapterTitle}` : `Part ${i + 1}`;
    const maxPoints = cap ?? 6;
    const r = await callLLM(stage1Prompt(c.text, label, maxPoints), {
      maxTokens: 800, temperature: 0.3, thinking: false, forceJson: !!responseFormat, responseFormat
    });
    const content = r?.content ?? '';
    const parsed = parseRigid(content);
    if (parsed.ok && cap && Array.isArray(parsed.value.key_points)) {
      // Enforce the cap structurally: slice so the final merge can't exceed it.
      parsed.value.key_points = parsed.value.key_points.slice(0, cap);
    }
    const text = parsed.ok ? sectionToText(parsed) : content;
    sections.push({ chapterTitle: c.chapterTitle, chapterIndex: c.chapterIndex, segStart: c.segStart, segEnd: c.segEnd, text });
    leaves.push({
      chapterTitle: c.chapterTitle, chapterIndex: c.chapterIndex, segStart: c.segStart, segEnd: c.segEnd,
      parsed: parsed.ok ? parsed : null, raw: content
    });
  }

  const assembled = await assemble(sections, opts.chapters, opts);
  return { sections, leaves, truncated: assembled.truncated, finalText: assembled.text };
}

/**
 * Build the faithful Level-2 embedding artifact from RS leaves, replacing the lossy
 * SemanticChunker.chunkSummary char-cut. One entry per leaf, text = structured
 * topic + key_points + entities. Falls back to the raw chunk text if a leaf failed to parse
 * (so embeddings never lose a section). Satisfies EmbeddingService.generateMultiLevelEmbeddings
 * (which reads section.text).
 * @param {Array<{chapterTitle?,chapterIndex?,segStart?,segEnd?,parsed?:{ok,value},raw:string}>} leaves
 * @returns {Array<{chapterIndex:?,title:string,text:string,entities:string[],keyPoints:string[],segStart:number,segEnd:number}>}
 */
export function buildSectionsArtifact(leaves) {
  return (leaves || [])
    .map((l) => {
      if (l.parsed && l.parsed.ok && l.parsed.value) {
        const v = l.parsed.value;
        return {
          chapterIndex: l.chapterIndex,
          title: v.topic,
          text: sectionToText(l.parsed),
          entities: Array.isArray(v.entities) ? v.entities : [],
          keyPoints: Array.isArray(v.key_points) ? v.key_points : [],
          segStart: l.segStart,
          segEnd: l.segEnd
        };
      }
      return {
        chapterIndex: l.chapterIndex,
        title: l.chapterTitle || 'Section',
        text: l.raw || '',
        entities: [],
        keyPoints: [],
        segStart: l.segStart,
        segEnd: l.segEnd
      };
    })
    .filter((s) => s.text && s.text.trim().length > 0);
}

export const __testing__ = { buildChunks, computeLeafKeyPointCap, parseRigid, assemble, generateRSLeaves, stage1Prompt, sectionToText, buildSectionsArtifact, RS_LEAF_SCHEMA };
