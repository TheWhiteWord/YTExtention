# Task 1: Evaluate `/analyze` Seeding from Enhanced Save-Time Connections

> **Spec**: 017-advanced-ai-pipelines  
> **Depends on**: None (evaluation task)  
> **Purpose**: Decide if enhanced save-time connections can serve as a relevance signal for `/analyze`

---

## Decision: DO NOT SEED

**Conclusion**: `/analyze` should remain independent. Seeding from save-time connections would degrade quality.

---

## Evaluation Summary

### Current Save-Time Discovery (ConnectionDiscovery.js)

| Strategy | Method | Quality |
|----------|--------|---------|
| Embedding similarity | L1 video embedding dot product | Good (same signal as `/analyze`'s searchSummaries) |
| Thematic | Title cosine + tag overlap + channel bonus | **Weak** — keyword-based, not semantic |
| Sequential | Title keyword matching ("part 1/2", "intro/advanced") | **Weak** — explicit patterns only, misses semantic progression |
| Complementary | Title Jaccard + approach keywords + skill level | **Weak** — keyword-based, misses nuanced relationships |
| Author | Same channelTitle string match | Trivial |

**Code confirms limitations**:
- Sequential: *"LIMITATION: Currently title-keyword based only. Does NOT understand semantic progression"*
- Complementary: *"LIMITATION: Currently title-keyword based only. Detects format differences from titles"*

### Enhanced Save-Time (After Task 2)

Adding L2 concept bridges + thematic scoping would improve the connection map for DetailView, but would NOT close the gap with `/analyze`:

| `/analyze` capability | Enhanced save-time equivalent | Gap |
|----------------------|------------------------------|-----|
| L1 semantic search | L1 embedding dot product | ✅ None |
| LLM relevance filtering | None | ❌ Fundamental gap |
| LLM query refinement per video | None | ❌ Fundamental gap |
| L2 section search | L2 concept bridges (new) | ⚠️ Partial — no LLM refinement |
| L3 chunk evidence | None | ❌ No equivalent |

### Why Seeding Degrades Quality

1. **Different tasks**: Save-time asks "what's related to this video?" (video-centric, broad). `/analyze` asks "what's relevant to this topic?" (topic-centric, precise).

2. **LLM judgment is the point**: `/analyze`'s LLM calls (filtering, query refinement, synthesis) are not waste — they're what produces high-quality topic analysis. Embedding similarity alone can't replace semantic judgment.

3. **Keyword-based signals are noisy**: Thematic/sequential/complementary strategies produce false positives that would pollute `/analyze`'s candidate list.

4. **Direction mismatch**: Save-time finds connections *from* a video. `/analyze` finds connections *to* a topic. The signal direction is different.

### Estimated Quality Impact

| Metric | `/analyze` alone | Seeded from enhanced save-time |
|--------|-----------------|-------------------------------|
| Recall (finding relevant videos) | Baseline | -20 to -30% (misses LLM-refined results) |
| Precision (relevance of results) | Baseline | -15 to -25% (keyword noise) |
| LLM call count | Baseline | -2 to -3 (fewer calls, worse results) |

---

## What to Do Instead

1. **Save-time improvements proceed** — L2 concept bridges, adaptive concurrency, thematic scoping benefit DetailView (the connection map in the video detail panel)

2. **`/analyze` stays independent** — no seeding, no dependency on save-time quality

3. **The two systems coexist**:
   - Save-time → `knowledgeConnections` store → DetailView (connection map)
   - `/analyze` → independent discovery → study document

---

## Implications for Task 2

Task 2 (save-time discovery improvements) should proceed with **DetailView quality** as the acceptance criteria, NOT `/analyze` seeding quality. The improvements are still valuable:

| Improvement | Benefits DetailView |
|-------------|---------------------|
| L2 concept bridges | Shows concept-level connections with section titles + timestamps |
| Thematic scoping (medium band) | Fewer but higher-quality thematic connections |
| Adaptive concurrency | Prevents OOM on save (no visible change to user) |

---

## Notes

- This decision is **final** — re-evaluate only if `/analyze`'s architecture changes fundamentally
- The specialist's L2 concept bridges are still worth implementing for DetailView
- If a future "topic-centric connection discovery" feature is wanted, it should be a new pipeline, not a modification of save-time
