# Spec 014 — Summary pipeline: redesign for a trusted library

**Status:** In progress (branch `014-summary-pipeline-assemble`, cut from `main` @ `873546c`)
**Parent:** 013 (transcript-only summary established; regenerate + feedback path built).
**Decision (2026-08-28):** 014 is a **validity investigation + redesign** of the summary logic,
not a patch. The reduce step was found weak in principle (confirmed by external research, see
`references/summarization-research.md` and the project case study); the branch asks whether the
logic itself is sound before patching symptoms.

## Decision record — why redesign, not patch

External research (consolidated in `DESK/research/summarization-research.md`, project application in
`DESK/research/ytextension-summarization-case-study.md`) converges on:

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

## Schema spike (deliverable — measure, don't assume)

**Open question the user raised:** does a rigid JSON leaf schema help or hurt on a 4B model, given
the final output is user-facing prose anyway? 014 will **empirically test both** before locking
the leaf contract.

- **Variant S (soft):** prompt-shaped prose sections (above). No JSON parse.
- **Variant R (rigid):** per-segment `{ topic: string, key_points: string[], entities: string[] }`
  emitted as JSON; assembled via structured merge; `summary` derived from it.
- **Probe (on a real transcript, local 4B/q8, 16K ctx):** for each variant, measure
  1. parse/emit reliability (malformed JSON rate for R; truncation/empty-section rate for S),
  2. merge fidelity vs source (spot-check: does the final preserve facts present in the transcript?),
  3. token cost per video (stage-1 + stage-2),
  4. final `summary` quality by human read (the user validates via browser artifact, not code).
- **Decision rule:** adopt R only if its fidelity gain over S is real AND its parse-failure rate is
  tolerable on 4B/q8; otherwise lock S. Rigid extraction may still be adopted later by a deferred
  spec (faithfulness gate) as a *separate, opt-in* step — not the always-on summary contract.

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
5. **Schema decision recorded** from the spike (S or R adopted with measured rationale).
6. No regression to 013 (transcript-only; no title/description fallback).
7. Feedback refinement works under assemble semantics (re-expressed prompt, not re-summarize).

## Deferred (explicitly out of 014 — separate specs)

- **Semantic "verse" segmentation** (Scribby pattern): needs embeddings + LLM-judge, blocked by 015.
- **Faithfulness gate** (HallDetect-style NLI): extra serialized pass on 4B likely noisy; run async
  post-save later, hardware-gated. May re-impose a machine-readable schema at that point (opt-in).
- **Quant / runtime VRAM arbitration** across LLM + TTS + (015) embeddings: a runtime concern. 014
  only *respects* a per-call context budget; the arbitration belongs to its own spec. Do NOT shrink
  the model in 014 to save VRAM.
- **Embedding (→ Spec 015, not opened yet):** all findings from the prior 014 spec draft carry over
  unchanged (save/regen/delete lifecycle sync, embeddings-model resolution, sequence-consistency
  stale-flags defect). 015 cut from the 014-merged `main`.

## Sequence

Finish 014 (summary quality + schema decision + feedback re-expression) → cut `015-embedding`.
Do NOT open 015 yet.
