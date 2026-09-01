I read through the whole brief — this is a well-instrumented system, and the pain points you flagged are the right ones to worry about. Here's my recommendation on all seven questions, working from how each level actually gets *used* in section 5, since that's the strongest signal for what to keep.

## 1. What to embed: keep all three levels, but change how L3 is generated

L1 (summary) and L2 (sections) are both pulling real weight — L2 is the workhorse (Chat, Context Selector, and the "focused" stage of Analysis/Comparison all depend on it), and L1 is doing legitimate work too: it's the cheap, O(#videos) first-pass filter for Analysis and Timeline before they narrow down to L2. Don't cut either.

L3 (chunks) is different — it's only used in Analysis's "deep mode." That's the level growing fastest (~20 chunks/hour of video) and the one seeing the least use. I'd stop eagerly embedding every chunk of every video at save time. Instead, compute L3 embeddings **lazily**, the first time deep-mode analysis touches a given video, and cache them in `transcriptChunks`. This is safe because transcript text never changes — once computed, a chunk embedding never goes stale from content edits, only from a model swap (see #5). This turns your biggest storage/compute cost into an on-demand one instead of a mandatory one.

## 2. What to store: three levels, but consolidate the redundant chunk storage

Keep the embedding co-located with its source text at each level — `videoEntry.embedding` for the summary, `sections[i].embedding` for sections, and a new `embedding` field inside the `transcriptChunks` store for chunks. What you should drop is the top-level `chunkEmbeddings`/`chunkTexts` arrays on `videoEntry` — they're a duplicate representation of what `transcriptChunks` already stores properly (with composite key, per-chunk granularity). That's pure legacy debt from an earlier schema; `transcriptChunks` is the correct single source of truth, so retire the flat arrays.

Don't drop the video-level summary embedding just because sections exist — `searchSectionsPooled` already gives you a pooled video-level score from L2, but it's not a substitute for L1. Pooled section scores approximate "does any part of this video match," while the summary embedding captures the LLM's holistic framing of the whole video, and it's an order of magnitude cheaper to scan across your whole library (1 comparison per video vs. 3–15). Keep both; they answer different questions.

## 3. Embedding model: one model for everything

Don't split models per level. The unified vector space is what makes `searchSectionsPooled` and any future cross-level comparison possible at all — if L1/L2/L3 lived in different spaces, you couldn't compare or pool across them without extra normalization machinery. There's also a practical browser-extension cost: an MV3 service worker has real memory/execution constraints, and loading multiple local embedding models multiplies that cost for a benefit (marginally better fit for short vs. long text) that most modern embedding models already handle adequately across length ranges. Keep the dimension whatever the single model gives you (768 is fine); don't force per-level dimensions.

## 4. Retrieval architecture: separate indices, explicit per-feature routing — don't build automatic routing

Keep the three storage locations separate rather than merging into one flat vector index with level tags — each level's embedding naturally belongs with its owning record, which is exactly what your current design (mostly) does, and it avoids a join back to source text on every hydration.

On query routing: I'd explicitly *not* build automatic "infer the right granularity from the query" logic (your pain point #7). That's a genuinely hard classification problem to get right, and you already have something better — every feature (Chat, Analysis, Comparison, Context Selector) already knows which level it needs and calls it explicitly. That's not a gap, it's the correct design: routing by *feature intent* is more predictable and debuggable than routing by *query characteristics*. I'd leave this alone.

## 5. Staleness: content-hash each unit, don't do all-or-nothing regeneration

This is the one place I'd add real structure. Give each embeddable unit (summary, each section, each chunk) a small stored hash of the exact text that produced its embedding, plus the model identifier you're already tracking (`_resolvedModel`/`_resolvedDimensions`). On any regeneration:

- **Summary changes** → hash mismatch on `aiInsights.summary` → regenerate L1 only.
- **A section's text changes** → hash mismatch on *that section* → regenerate *that section's* L2 embedding only, not the whole video's sections. This is the fix for your pain point #5 ("sections shouldn't be re-embedded if only the prose changed") — content hashing gives you that for free instead of needing special-case logic.
- **Chunks** never get regenerated on content grounds, since transcript is immutable.
- **Model swap** is the one case that invalidates everything at once, but it's not a content change — track it as a single global version stamp, and when it changes, queue a background incremental re-embed (batched, resumable, since MV3 workers can be killed mid-job) rather than a blocking full-library pass.

## 6. Cross-video connections: augment with embeddings, don't replace what you have

This is a genuine gap, but the fix is nearly free: you already compute an L1 embedding for every video, so pairwise L1-to-L1 similarity is just dot products on vectors you already have — no new embedding generation. Use it as a cheap pre-filter *before* the expensive Jaccard/LLM analysis (same cascade pattern you already use in Analysis Mode), so the LLM-based sequential/complementarity checks only run on pairs that clear a similarity threshold. I'd compute this incrementally — when a video is added, compare it against existing videos once and store the results as a `thematic-embedding` connection type alongside your existing Jaccard/LLM types — rather than recomputing the full O(n²) pass every time Connections Discovery runs.

## 7. Studies: worth doing, but treat it as a cheap Phase 2, not core scope

Studies not being searchable is a real limitation (a user's own synthesized notes should probably be retrievable in Chat/Context Selector), but because you're standardizing on one model and one embedding pattern, adding it later is low-cost: a single `study.embedding` field mirroring the L1 pattern, added to the same dispatcher. I wouldn't build it now — it doesn't block anything else in this design, and your stated goal is not to over-engineer. Worth a placeholder field in the schema so you're not doing a migration later, but not worth pipeline work yet.

**Net effect on your pain points:** L3 goes from eager/growing-unbounded to lazy/on-demand; the legacy chunk arrays get deleted; L1 gets a clear justification instead of being questioned; staleness gets fine-grained instead of all-or-nothing; and Connections Discovery gets embedding-augmented for near-zero extra cost. Nothing here adds a new moving part you don't already have — it's mostly deletion and reuse, which matches "coherent and maintainable without over-engineering."