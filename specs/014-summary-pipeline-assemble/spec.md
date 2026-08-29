# Spec 014 — Summary pipeline: redesign for a trusted library

**Status:** In progress (branch `014-summary-pipeline-assemble`, cut from `main` @ `873546c`).
Schema spike **delivered + decision locked (RS + two-artifact assemble)**; production-port
verification + implementation remain (see §End-of-spec next-steps).
**Parent:** 013 (transcript-only summary established; regenerate + feedback path built).
**Decision (2026-08-28):** 014 is a **validity investigation + redesign** of the summary logic,
not a patch. The reduce step was found weak in principle (confirmed by external research, see
`references/summarization-research.md` and the project case study); the branch asks whether the
logic itself is sound before patching symptoms.

## Decision record — why redesign, not patch

External research (consolidated in `/media/theww/AI/TWW/DESK/research/summarization-research.md`,
project application in `/media/theww/AI/TWW/DESK/research/ytextension-summarization-case-study.md`)
converges on:

- Map-reduce is a legitimate baseline. The **reduce is the documented weak link** (lossy,
  hallucination-amplifying). Fix = *context-augmented hierarchical merge* (enrich each merge with
  source context + structure), not a flat "summary of summaries."
- For a **trusted/durable library**, the recipe is: structured extraction at leaves + context-augmented
  combine + (later) a faithfulness gate. Not a prose nugget.
- Faithfulness gate and semantic segmentation are explicit **later** work (hardware-/015-gated).

Confirmed from code read (`services/Summarizer.js`):

| Defect | Location | Status |
|--------|----------|--------|
| D1 final re-summarizes (not assembles) | `_synthesizeFinalSummary` 461 | real |
| D2 no cap / overflow risk (12000 fixed maxTokens) | `_callOllama` 589 | real, but window is 16K+ so bounded not fatal |
| D3 silent stage-1 truncation at 2000 chars | `_summarizeChunk` 432, `_summarizeChapter` 386 | real, ~half chunk dropped |
| D4 chapter structure lost at final | `_synthesizeFinalSummary` 454 (flat `combinedText`) | real |

## Environment constraints (measured/confirmed 2026-08-28)

- **Model:** Qwen latest-gen ~4B (Qwen3.5-4B class), quant **q8** (~4GB). Kept at q8 — the task
  (structured extraction) is precision-sensitive; shrinking to q4 risks leaf fidelity. VRAM pressure
  comes from **context/KV cache**, not weights, so the VRAM lever is *pipeline context capping*, not
  model shrink.
- **Context:** llama-swap sets **16384**; native 262K+. `AIConfiguration.contextWindowSize: 4096` is a
  stale static default — NOT the live limit. Normal videos fit in 16K; the 262K ceiling is reserved
  for extreme videos and competes with TTS + (015) embeddings on the same card.
- **Concurrency:** local single-GPU endpoint serializes (`maxConcurrentLocal = 1`). Stage-1 calls are
  chunk-sized and cheap; the final assemble is the only large-context call.
- **Red flag resolved:** the 12000 `maxTokens` + 4096 "window" mismatch is stale-config noise; live
  window is 16K+. D2 is a quality/VRAM guard, not survival.

## Target design (redesign B — structured-at-merge, soft-structured leaves)

```
generateSummary
 ├─ segment: chapters-as-hint; otherwise fixed chunks split on SENTENCE boundaries
 │            (no 2000-char truncation; D3 fixed by aligning chunk to whole sentences)
 ├─ Stage 1 — per-segment summary, PROMPT-SHAPED into section form:
 │       "one-line topic + 3–6 bullet key points; name entities inline"
 │       (soft structure: natural-language prose, NOT rigid JSON — see §Schema spike)
 ├─ Stage 2 — CONTEXT-AUGMENTED ASSEMBLE (the core fix):
 │       group section summaries; merge each group WITH chapter title + order + (internal) source ref
 │       → integrate / preserve / keep order; do NOT re-condense
 │       → recursive map-reduce merge ONLY if combined input > context/VRAM budget
 ├─ derive `summary` prose string FROM the assembled sections (backward-compatible)
 └─ feedback: final-level EDIT of the assembled summary toward the directive (re-expressed as
             assemble-toward-feedback, since "re-summarize" now fights the assemble instruction)
```

### Why soft structure (not rigid JSON) at the leaves
A rigid `{topic, key_points[], entities[]}` leaf schema is what the ACL-2025 gate-oriented pipeline
used — but its payoff (machine merge + NLI faithfulness) is deferred. Forcing 4B JSON on every
always-on summary call buys merge fidelity but risks parse failures / dropped fields / token waste,
for an output that is ultimately rendered as prose. So: **structure lives in the prompt, not the
wire format.** The merge still gets section-shaped prose + chapter labels to preserve — the fidelity
gain comes from *assemble-not-condense* + *chapter spine*, not from JSON.

### What is preserved (no consumer breakage)
- `aiInsights.summary` remains the durable user-facing string (DetailView render, category/tags
  prompts, 015 embeddings all read it unchanged).
- `chapterSummaries` / `sections` shape retained.

## Schema spike (delivered 2026-08-28 — measuring complete; decision locked)

**Open question:** does a rigid JSON leaf schema help or hurt on a 4B model, given the final output
is user-facing prose anyway? 014 empirically tested **three** variants on two real transcripts
(short 5-min Two Minute Papers; long 44-min Tibo interview, 16 chapters) via a contained harness
(`specs/014.../experiment/run-experiment.mjs`, live Toolbox endpoint, Qwen3.5-4B q8, 16K ctx):

- **S (soft):** prompt-shaped prose sections. No JSON parse.
- **R (rigid):** per-segment `{topic, key_points[], entities[]}` as JSON, prompt-only.
- **RS (rigid + schema-forced):** same JSON, but the endpoint's `response_format` grammar enforces
  the schema (see §Endpoint caveat).

**Measured (long sample, 18 chunks / 16 chapters):**

| Variant | stage-1 parse fails | finalChars | stage1CompTok | notes |
|---------|--------------------:|-----------:|--------------:|-------|
| S  | n/a (prose)        | 5,642 | 2,874 | smaller prose; user-facing cost lowest |
| R  | 1/18 (prompt drift: `key_points` emitted as one string, not array) | 7,050 | 2,674 | JSON usable but occasionally malformed |
| RS | **0/18** | 9,398 | 3,373 | grammar-forced → always valid; leaves verbose |

**Retrieval probe (`probe-retrieval.mjs`, live 768-dim embeddings, 8 topical queries):**
S hit@1=6/8 hit@3=8/8 · RS hit@1=6/8 hit@3=7/8 → **no recall win for RS on coarse queries.**
RS's real edge is **granularity**: 18 topic-coherent chapter leaves vs S's 3 char-sliced blocks
(compare `SemanticChunker.chunkSummary`, which `summary.slice()`s by char count — a lossy cut).
Granularity aids *precision / citation-grounding* (point a chat answer at one chapter leaf), which
this coarse probe does not measure but the Level-2 embedding design already wants.

**Decision (locked): adopt RS + context-augmented assemble, emitting TWO artifacts.**
1. `summary` — prose, user-facing (DetailView + Level 1 embedding).
2. `sections[]` — structured `{topic, key_points[], entities[]}` per chapter, fed **directly** to
   `EmbeddingService.generateMultiLevelEmbeddings` Level 2, **replacing `SemanticChunker.chunkSummary`**
   for the summary path (called only from `background.js` 1357/1757; transcript-only path untouched).
- S stays the documented **fallback** when the production provider cannot do `response_format`
  (then `SemanticChunker` remains). RS is *more* reliable than R (0/18 vs 1/18) and structurally
  richer than S (granular + entity-tagged), so it is the default, not a deferred opt-in.
- Scope boundary: 014 adopts the structured-section output + wires it to the *existing*
  `EmbeddingService` Level 2. **Rebuilding retrieval *around* `entities[]` is out of scope** (spec 015).

### Endpoint caveat (critical, production-port gate)
The live Toolbox/llama-swap endpoint **ignores `enable_thinking:false`** but **honors
`chat_template_kwargs:{enable_thinking:false}`** (proven: without it, `reasoning_content` consumes
the token budget and `content` returns empty). It also honors `response_format` with
`json_schema`+`strict:true` for grammar-forced JSON. **These knobs are endpoint-specific** — the
production LLM (spec 010 provider) may not support them identically. See §End-of-spec next-steps.

## Final-string contract (user-facing `summary` — defined 2026-08-28)

**Open gap closed:** the leaf schema (RS) and the merge *mechanism* (assemble) were locked, but the
**presentation of the final user-facing string** was not. This section defines it.

- **Source = the assemble output, NOT a second call.** The final `summary` prose is emitted by the
  context-augmented hierarchical `assemble` (Stage 2) directly. A *separate* trailing call that
  re-stuffs all leaves into one prompt and asks for prose is **forbidden** — it reintroduces both
  D1 (summary-of-summaries re-condense) and lost-in-the-middle on long inputs
  (research §1: 200K+ windows still lose middle content; structured combine wins). The experiment's
  harness 2nd "polish" call is a probe artifact and must not port to prod.
- **Shape = ONE fluid prose block.** Chapters may be *mentioned in passing*; there is **no backend
  chapter-header structure** in the user string (the chapter spine lives in `sections[]` for
  retrieval/rendering, not in the prose). Single-speaker videos → no speaker labels.
- **Faithfulness guard retained:** integrate *only* section content; preserve every distinct fact and
  entity; do not invent. (Full NLI gate = deferred spec, see §Deferred.)
- **Length = empirical target, not a hard formula.** Research §1 explicitly flags a *compression-ratio
  gap* ("no canonical target benchmark found… define our own ratio empirically, e.g. per-chapter
  target length"). So: the assemble prompt instructs **"integrate into one fluid, readable summary —
  combine redundant points, keep every distinct fact/entity, flow naturally"** (compress *toward
  readability*, distinct from the lossy re-condense we killed), bounded by `maxTokens`. **Never
  hard-truncate** (that is D3). The concrete per-video length target is set empirically in a short
  follow-up (measure final length vs duration; aim for scannable, not a 9K dump like the verbose RS
  leaves produced).
- **Why fluid (not labeled):** user consumption in DetailView reads better as an article; the
  chapter structure is already navigable via `sections[]` + the video's own chapter UI.

## End-of-spec next-steps (explicit, before port to prod)

1. **Production-port verification of endpoint knobs:** confirm the target provider (spec 010) honors
   (a) `chat_template_kwargs:{enable_thinking:false}` (or its equivalent) and (b)
   `response_format` `json_schema` strict mode. If (b) is unsupported → fall back to **S** variant
   (prose leaves) + keep `SemanticChunker` for Level 2. If (a) is unsupported → gate thinking off at
   the request layer so `content` is never empty. This is a *pre-merge* check, not an assumption.
2. **Implement** the RS leaf stage + two-artifact assemble in `services/Summarizer.js`, and replace
   the `SemanticChunker.chunkSummary` call in `background.js` (1357/1757) with the structured sections.
3. **Faithfulness gate, semantic segmentation, VRAM arbitration:** still deferred (see §Deferred).

## Feedback integration (014 scope, coupled to the redesign)

Single path unchanged: initial "AI guidance" (`userContext.naturalInput`) and regenerate feedback
both reach `generateSummary → _refineSummaryWithFeedback` (final-level only). Under the new assemble
semantics, that refinement prompt MUST be re-expressed as **"edit/assemble the summary toward the
directive while preserving the other content"** — the current wording ("Revise… staying accurate")
reads as re-summarize and fights the assemble instruction. Injection-point question (chunk-level vs
both) remains deferred to after the assemble semantics are proven; final-level is the deliberate
interim (consistent with 013).

## Acceptance (for 014)

1. Final summary **integrates** all stage-1 section content (no further ~10× compression at the merge) —
   verifiable by comparing section vs final fact coverage.
2. Stage-1 covers the **full chunk** (no 2000-char silent truncation; sentence-boundary split).
3. Chapter titles/order survive into the final assembly (narrative spine preserved).
4. Final input is **capped**; long videos map-reduce instead of one monolithic call (VRAM/context guard).
5. **Schema + final-string decision recorded** from the spike (RS adopted + two-artifact assemble;
   final = fluid prose from one assemble call; measured rationale in §Schema spike + §Final-string contract).
6. No regression to 013 (transcript-only; no title/description fallback).
7. Feedback refinement works under assemble semantics (re-expressed prompt, not re-summarize).

## Verification (contained, self-exits)

`npm run test` **hangs** in this project (AIStatusManager keep-alive timers never exit the process,
exit 124 — no pass/fail verdict), so 014 verification lives in `experiment/run-test.mjs`: one command
that fetches the samples if missing, runs S/R/RS + the retrieval probe + analysis against the **live**
endpoint, and asserts the locked invariants (RS `parseFails === 0`; every final non-empty; probe wrote).
Exits 0 on PASS, 1 on FAIL; never hangs. `run-experiment.mjs` / `probe-retrieval.mjs` / `analyze.mjs`
are the reusable pieces it orchestrates. All under `specs/014.../experiment/` — no chrome.*, no app
import, no test-suite coupling.

## Session state & next-step (recorded 2026-08-28, pre-thinking-test resolution)

**Locked decisions (stable, do not re-litigate):**
1. Pipeline = chunk (sentence/chapter, no 2000-char truncation) → Stage-1 RS leaves
   `{topic, key_points[], entities[]}` (schema-forced, `response_format` json_schema+strict) →
   context-augmented recursive **assemble** → ONE fluid-prose `summary` + structured `sections[]`.
2. Final `summary` = output of `assemble()` directly (one call; the old 2nd "polish" call is forbidden —
   it reintroduced D1 + lost-in-the-middle). Fluid prose, chapters mentioned not labeled. Never
   hard-truncate. Length = empirical target, not a hard formula (research §1 compression-ratio gap).
3. `sections[]` replaces `SemanticChunker.chunkSummary` in `background.js` (1357/1757) for the summary
   path — Level-2 embeddings get structured leaves, not char-sliced prose.
4. RS chosen over S: schema-forcing makes leaves reliable (0/18 parse fails); retrieval probe showed
   parity on coarse recall but RS wins on granularity/entities; on long videos RS final keeps more
   chapter-distinct facts than S (S blends chapters into one flow).
5. Endpoint caveats (MUST verify at prod-port, spec 010 provider): thinking disabled via
   `chat_template_kwargs:{enable_thinking:false}`; JSON forced via `response_format` json_schema+strict.
   `npm run test` hangs (exit 124) → verification = `experiment/probe-assembly.mjs` (drives the REAL
   pipeline; see OPEN below).

**OPEN — thinking on the final assemble step (test rebuilt to run the REAL pipeline; conclusion NOT locked):**
- Question: does `enable_thinking:true` on the final `assemble()` call improve summary quality, and can
  the answer be truncated by the token budget?
- Constraint discovered: this endpoint counts `reasoning_content` INSIDE the same `max_tokens` budget as
  the answer; reasoning can run ~17k tokens, so a small budget starves the answer. `reasoning_budget` /
  `reasoning_effort` / `reasoning_max_tokens` were NOT honored by the endpoint (reasoning ignored the
  cap). `max_tokens` is capped at 16384.
- **The earlier probes (probe-thinking / probe-retrieval / analyze / run-test) were INVALIDATED** — they
  tested AROUND the pipeline (pre-made sections, flattened prompts, a parallel re-implementation), not
  the actual designed implementation. They were DELETED. The constraint above about real-path numbers
  from those probes is therefore NOT trustworthy.
- **New probe (`probe-assembly.mjs`) runs the REAL designed pipeline**: it imports `runVariant` from
  `run-experiment.mjs` (real `buildChunks` → real RS leaves → real `assemble`) and surfaces the final
  assembly output for thinking OFF vs ON (temperature NOT passed — pipeline default; reasoning only on
  the final assemble call). This is the candidate replacement code, so its output IS representative.
  Results land in `results/probe-assembly/<sample>/<off|on>/final.txt`.

- **Length compression — SOLVED via structural cap (keep this).** The soft word-target (`lengthTarget`)
  on the final call was rejected: qwen-4b overshoots ~50% (long ~1,100 words vs 684 target). Replacement:
  STRUCTURAL compression at Stage-1 — cap `key_points` per RS leaf, distributed from a total budget
  (`computeLeafKeyPointCap(leafCount)`, `KP_MAX_TOTAL=48`, `KP_MIN=2`, `KP_MAX=6`). Long (18 leaves) =>
  ~3 pts/leaf (total 48), short (1) => 6 (full detail). Enforced by slicing parsed `key_points`, so the
  final merges tight structured notes and shrinks WITHOUT a global word count the model ignores.
  Volume-aware by construction: compression tracks thread count (the structure we impose), not a number
  the model disregards. Result (real pipeline): long 6,380→5,657 chars (−11%), short unchanged (1,254).
  `--cap auto|N|off` in `probe-assembly.mjs`. `lengthTarget` retained but unused; remove once cap proven
  sufficient on a real video.
  - **TUNING FLAGGED (aggressive):** `KP_MAX_TOTAL=48` (long => 3/leaf) dropped some MARGINAL threads
    (Deris/Tibo physical-button anecdote, Amazon reset analogy, whiteboard) — real anecdotes, not filler.
    Cap is structurally faithful (every leaf still represented) but trims the periphery. Likely needs
    softening (e.g. 48→60 => ~3–4/leaf) to recover those. **Final tuning must be judged by the user on a
    video whose content they know well** — only then can thread-drop vs length be traded off correctly.
    Do NOT lock the constant from these two samples alone.

## Port status (2026-08-29 — production port COMPLETE)

The RS-leaf + recursive-assemble design is now ported to production. Implementation lives in:
- `services/summary/AssemblePipeline.js` (NEW) — framework-free: `buildChunks`, `stage1Prompt`+`RS_LEAF_SCHEMA`,
  `parseRigid` (salvage-tolerant), `computeLeafKeyPointCap` (`KP_*`), `assemble` (recursive merge, thinking OFF),
  `generateRSLeaves`, `buildSectionsArtifact`. Every model call goes through an injected `callLLM` — no endpoint
  hardcoded here.
- `services/Summarizer.js` — `generateSummary` builds RS leaves + assembles the final prose; returns the unchanged
  `{summary (string), summaryConfidence, chapterSummaries (array, backward-compatible), sections, metadata}` contract.
  `summarizeByChunks` kept for `ConversationManager` (returns `{summary, confidence}`). Summary **regeneration**
  feedback now short-circuits: if an assembled summary already exists (`source.aiInsights.summary`), `_generateSingleField`
  calls `refineSummary()` directly — it edits the COMPOSED prose via one end-level `_refineSummaryWithFeedback` call and
  skips the full build-chunks → stage-1 → assemble pass (no point re-deriving the same class of summary at N+1 calls, and
  it keeps `sections[]`/`chapterSummaries` faithful to the video). First-generation-with-feedback (no existing summary)
  still runs the full pipeline then applies the end-refine. Feedback is NEVER injected into stage-1 (would contaminate
  Level-2 embeddings and the faithful extraction RS bought us).
  **Crucially, the refine is GROUNDED by the saved RS leaves** (`buildLeafGrounding(sections)` → `aiInsights.sections`), so the
  user's directive is applied against the FULL extracted context, not just the flattened prose — this is what makes
  regeneration "meaningful to the full context" and lets it recover threads the assembly dropped. The grounding is compact
  (structured title/keyPoints/entities only, capped at `MAX_CHUNK_CHARS`=4000, the same bound first-gen stage-1 uses per call)
  so it does NOT re-introduce the first-gen "one giant call overwhelms the model" failure. The leaves themselves are NOT
  rewritten (they are the content-true constant; the summary is one mutable presentation) — so repeated regen stays clean.
  Pre-save regen threads `sections` from the preview forward (`background.js` generate-ai-field source) so the same grounding
  applies before save.
- `services/AIClient.js` — `chat()` now forwards `response_format` **local-style stacks only** (cloud stays clean;
  strict cloud APIs 400 on unknown body fields). This also fixes the latent `AnalysisPipeline` `format:'json'` calls
  that `chat()` previously ignored.
- `background.js` — both embedding sites (1357/1757) prefer the faithful RS `sections[]` artifact from
  `generateSummary`; fall back to `SemanticChunker.chunkSummary` only when a summary path produced no structured
  sections. `SemanticChunker` import retained for the fallback.

Verification (real model, qwen-4b @ 127.0.0.1:8000 via the live aiClient path):
- `probe-production-e2e.mjs` drives the REAL `Summarizer`. short: 1309c/197w (experiment ref 1287c — model variance);
  long: 6184c/870w (experiment ref 5496c — same pipeline class, ~688c delta, no hallucination markers, thinking OFF held).
- Stage-1 `parseFails: 0` for both samples (schema-forcing reliable, as the spike predicted).
- Unit gates (run with `node`, NOT `npm run test` — that suite hangs on keep-alive timers):
  `assemble-pipeline` (7), `summarizer-rs` (4), `sections-artifact` (4), `regenerate` (3) — all green.

**OPEN — cap tuning (`KP_MAX_TOTAL=48`):** flagged aggressive in the spike (long => 3/leaf dropped marginal threads
Deris/Tibo physical-button, Amazon-reset analogy, whiteboard). Port keeps the constant named + tunable in
`AssemblePipeline.js` (`leafCapMode` on `Summarizer`, default `'auto'`). **Final tuning deferred to user eval on a
known-content video** — do NOT lock from these two samples. `lengthTarget` (soft word-target) is retained as an
unused opt-in in `assemble` (spec rejected it: qwen-4b overshoots ~50%); the structural cap is the live lever.

## Deferred (explicitly out of 014 — separate specs)

- **Semantic "verse" segmentation** (Scribby pattern): needs embeddings + LLM-judge, blocked by 015.
- **Faithfulness gate** (HallDetect-style NLI): extra serialized pass on 4B likely noisy; run async
  post-save later, hardware-gated. May re-impose a machine-readable schema at that point (opt-in).
- **Quant / runtime VRAM arbitration** across LLM + TTS + (015) embeddings: a runtime concern. 014
  only *respects* a per-call context budget; the arbitration belongs to its own spec. Do NOT shrink
  the model in 014 to save VRAM.
- **Embedding (→ Spec 015, not opened yet):** full findings preserved standalone in
  `NOTE-015-embeddings.md` (deferred 015 work — do NOT act on during 014). 015 cut from the
  014-merged `main`.

## Sequence

Finish 014 (summary quality + schema decision + feedback re-expression) → cut `015-embedding`.
Do NOT open 015 yet.
