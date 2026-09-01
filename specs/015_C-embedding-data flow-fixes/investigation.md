# Spec 015_C — Embedding Data Flow Fixes: Investigation & Analysis

## Probe Results (Live Server, Real Video)

**Video**: "The Stoics Said 'Be the Rock.' Laozi Said 'Be Water.'" (TangSaying, 10:15, 227 segments, 0 chapters)
**Server**: `127.0.0.1:8000` | model: `qwen-4b` | embed: `embedding` (768 dims)

### Happy Path (generatePreviewInsights completed before Save)

```
══ Stage 3: Run Summarizer.generateSummary (live endpoint) ══
  [PASS] summary generated — 2232 chars
  [PASS] sections non-empty — 2 sections
  [PASS] section has text field — "TOPIC: Comparison of Stoicism and Taoism approaches to contr..."
  [PASS] section has title — title="Comparison of Stoicism and Taoism approaches to controlling chaos and adversity"
  [PASS] section has entities — entities.length=10
  [PASS] section has keyPoints — keyPoints.length=6

══ Stage 4: Simulate SaveTab.handlePreviewSave construction ══
  [PASS] aiInsights.sections propagated — 2 sections
  [PASS] transcript resolved for save — 227 segments

══ Stage 5: Run PreviewDataTransformer.transform ══
  [PASS] transformed.transcript present — 227 segments
  [PASS] transformed.aiInsights.sections present — 2 sections

══ Stage 6: Embedding step ══
  [PASS] L1 summary embedding generated — 768 dims
  [PASS] L2 section embeddings generated — 2 embeddings for 2 sections

══ Stage 7: Full atomic save ══
  [PASS] entry has L1 embedding — 768 dims
  [PASS] entry has L2 embeddings — all 2 sections embedded
  [PASS] entry reports hasEmbedding=true
```

**Conclusion**: When `generatePreviewInsights` completes before Save, the entire pipeline works. Data flows correctly through every stage.

### Race Condition (generatePreviewInsights NOT completed — matches live app logs)

```
══ BONUS: Race Condition Scenario (Issue 3/4 reproduction) ══
  [PASS] race: aiInsights.sections is NULL (Issue 3) — sections=null
  [PASS] race: aiInsights.summary still present (from modal) — 2232 chars
  [PASS] race: transcriptResolved is NULL (Issue 1) — transcript=null
  [PASS] race: transformed.transcript is NULL — transcript=null
  [PASS] race: transformed.aiInsights.sections is NULL — sections=null
  [PASS] race: embedSections empty (Issue 4 root cause) — sections.length=0
  [PASS] race: L2 embedding would FAIL (Issue 4) — generateSectionEmbeddings would throw "sections must be non-empty array"
```

**Conclusion**: This EXACTLY matches the live app logs. The race condition is confirmed:
- `this.videoData.aiInsights` is the initial empty object from `saveCurrentVideo()` (not yet populated by `generatePreviewInsights`)
- `this.videoData.transcript` is null (not yet populated)
- Result: 0 RS leaves saved, L2 embedding fails

## Pipeline Map (transcript → summary → save → embeddings)

```
┌─ SaveTab.saveCurrentVideo() ──────────────────────────────────────────────────┐
│  formData.metadata.transcript = this.videoData.transcript || null  (often NULL)│
│  formData.aiInsights = { summary:'', sections:undefined, ... }  (EMPTY)        │
│  previewModal.populate(formData)  → deep-clones into currentData               │
│  generatePreviewInsights(this.videoData)  — ASYNC, NOT AWAITED                 │
└────────────────────────────────────────────────────────────────────────────────┘
          │
          ▼ (async, races against user clicking Save)
┌─ SaveTab.generatePreviewInsights(videoData) ──────────────────────────────────┐
│  sendMessage('generate-preview-insights', { videoMetadata: videoData })        │
│  on success:                                                                   │
│    this.videoData.transcript = response.transcript                             │
│    this.videoData.aiInsights = response.insights  (has .sections)              │
│    previewModal.setSummary/setCategory/setTags (updates modal UI only)         │
└────────────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─ Background 'generate-preview-insights' handler ─────────────────────────────┐
│  transcript fetched if missing → videoMetadata.transcript = transcript         │
│  summaryResult = summarizer.generateSummary(videoMetadata)                     │
│    → returns { summary, sections: buildSectionsArtifact(leaves), ... }         │
│  insights = { summary, sections: summaryResult.sections || null, ... }         │
│  sendResponse({ insights, transcript })                                        │
└────────────────────────────────────────────────────────────────────────────────┘
          │
          ▼ (user clicks Save in modal)
┌─ PreviewModal._handleSave() → getData() → onSave(data) ──────────────────────┐
│  getData() returns:                                                           │
│    metadata: this.currentData.metadata  (deep-cloned at populate time)         │
│      → .transcript is NULL (populate ran before transcript was fetched)        │
│    summary: textarea value                                                     │
│    suggestedCategory, generatedTags: from currentData.aiInsights               │
│    NOTE: .sections NOT returned by getData()                                   │
└────────────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─ SaveTab.handlePreviewSave(data) ─────────────────────────────────────────────┐
│  previewInsights = this.videoData?.aiInsights || {}                            │
│  aiInsights = {                                                                │
│    summary: data.summary || previewInsights.summary,                           │
│    sections: previewInsights.sections || null,   ← from videoData.aiInsights   │
│    ...                                                                         │
│  }                                                                             │
│  transcript = this.videoData?.transcript || sourceData.transcript || null      │
│  saveData = { metadata: { ..., transcript }, aiInsights, ... }                 │
│  sendMessage('save-video', saveData)                                           │
└────────────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─ Background.saveVideo(data) ──────────────────────────────────────────────────┐
│  transformed = saveTransformer.transform(data)                                 │
│    → PreviewDataTransformer._transformAIInsights:                              │
│        sections = Array.isArray(aiInsights.sections) ? map(...) : null         │
│  entry = videoRepo.create(transformed)  — NO embeddings yet                   │
│  EMBEDDING STEP:                                                               │
│    sections = transformed.aiInsights.sections || []                            │
│    videoRepo.update(entry.id, { sections: sections.map(s => ({...s, embedding: undefined})) }) │
│    → "Raw RS leaves saved (0, regen source)"  ← sections is EMPTY             │
│    summaryEmbedding = EmbeddingService.generateEmbedding(summary)              │
│    sectionEmbeddings = EmbeddingService.generateSectionEmbeddings(sections)    │
│    → THROWS "sections must be a non-empty array"                              │
└────────────────────────────────────────────────────────────────────────────────┘
```

## Issue 1: Transcript missing in PreviewDataTransformer

**Symptom**: `hasTranscript: false` in transformer log, even though transcript was fetched.

**Root cause**: `PreviewModal.getData()` returns `this.currentData.metadata`, which was deep-cloned
from `formData.metadata` at `populate()` time. `populate()` runs BEFORE `generatePreviewInsights()`
fetches the transcript. So `currentData.metadata.transcript` is null.

**Confirmed by probe**: Race scenario shows `transcriptResolved is NULL (Issue 1) — transcript=null`.

**Impact**: Transcript not persisted to entry. Spec 013 requires transcript → storage.

## Issue 2: `hasEmbedding: false, embeddingDimensions: 0` at create time

**Symptom**: `VideoEntryRepository.create()` logs `hasEmbedding: false` even though embeddings
are generated immediately after.

**Root cause**: Architectural ordering. The current flow is:
1. `create()` entry (no embeddings)
2. Generate embeddings
3. `update()` entry (with embeddings)

Between steps 1 and 3, the entry reports `hasEmbedding: false`. If the process dies mid-way,
the entry is permanently without embeddings (until re-index).

**User's question**: "Does it not make sense to generate the embedding first and then build this?"

**Answer**: Yes, for atomicity. But generating embeddings BEFORE save means a failed embed fails the
entire save — the user loses the entry. The current "save first, enhance later" is a deliberate
resilience trade-off. The fix is to generate embeddings first and include them in the initial
`create()` call, accepting that embed failure = save failure (which is correct — the user sees the
error and can retry).

**Confirmed by probe**: Stage 7 shows the atomic approach works — entry has L1 + L2 embeddings at create time.

## Issue 3: `Raw RS leaves saved (0, regen source)` — SECTIONS NOT PROPAGATED

**Symptom**: `sections.length === 0` at embedding step, even though summary was generated
(which requires RS leaves, and `buildSectionsArtifact` should produce non-empty sections).

**Root cause**: The sections are generated in the background handler and returned as
`response.insights.sections`. `generatePreviewInsights` stores them as
`this.videoData.aiInsights.sections`. `handlePreviewSave` reads them as
`previewInsights.sections || null`.

If `this.videoData.aiInsights.sections` is null/empty at save time, the sections are lost.

**Confirmed by probe**: Race scenario shows `aiInsights.sections is NULL (Issue 3) — sections=null`.

**Impact**: This is the ROOT CAUSE of the embedding failure. No sections → no L2 embeddings →
`generateSectionEmbeddings` throws.

## Issue 4: `Embedding generation failed sections must be a non-empty array`

**Symptom**: `EmbeddingService.generateSectionEmbeddings(sections)` throws because `sections` is empty.

**Root cause**: Direct consequence of Issue 3. The guard at `EmbeddingService.js:296` is correct:
`if (!Array.isArray(sections) || sections.length < 1) throw new Error(...)`.

**The catch block in saveVideo** (line 1433-1437) catches this and logs it, so the save succeeds
but without L2 embeddings. This is graceful degradation, but the root cause (missing sections)
should be fixed.

**Confirmed by probe**: Race scenario shows `L2 embedding would FAIL (Issue 4) — generateSectionEmbeddings would throw "sections must be non-empty array"`.

## Summary of Issues and Relationships

```
Issue 3 (sections not propagated)  ← ROOT CAUSE (race condition)
  └─→ Issue 4 (embedding generation fails — empty sections array)

Issue 1 (transcript not propagated)  ← same race condition
  └─→ Transcript not persisted to entry

Issue 2 (hasEmbedding: false at create)  ← architectural ordering
  └─→ Entry briefly inconsistent
```

## Fix Plan

### Fix A: Propagate sections reliably (fixes Issue 3 + 4)

**Approach**: In `handlePreviewSave`, add a debug log to confirm `this.videoData.aiInsights.sections` length.
If sections are null/empty BUT summary exists, re-derive from the summary pipeline OR
accept that L2 embeddings can't be generated and skip gracefully (current behavior).

**Better approach**: Ensure `this.videoData.aiInsights` is not overwritten between `generatePreviewInsights`
and `handlePreviewSave`. Add a guard: if `this.videoData.aiInsights.sections` is set, don't
overwrite with empty.

### Fix B: Propagate transcript reliably (fixes Issue 1)

**Approach**: In `generatePreviewInsights`, after setting `this.videoData.transcript`, also update
`this.previewModal.currentData.metadata.transcript` so `getData()` returns it.

**Better approach**: In `handlePreviewSave`, ensure `transcript` is resolved from `this.videoData.transcript`
(already done) AND log its value to confirm.

### Fix C: Generate embeddings before save (fixes Issue 2)

**Approach**: Move the embedding generation BEFORE `videoRepo.create()`.
Include `embedding`, `embeddingModel`, `embeddingDim`, `contentHash`, and `sections`
(with embeddings) in the initial `create()` call.
If embedding generation fails, the save fails — the user sees the error and can retry.
This is correct behavior: an entry without embeddings is incomplete.

**Confirmed by probe**: Stage 7 demonstrates this works — entry has L1 + L2 embeddings at create time.

### Fix D: Guard empty sections (defensive, partial fix for Issue 4)

**Approach**: In `saveVideo` embedding step, check `sections.length > 0` before calling
`generateSectionEmbeddings`. If empty, log a warning and skip L2 embeddings.
This is a safety net, not a root-cause fix. The root cause is Issue 3.

## Verification Strategy

After fixes, run the probe:
```bash
cd /media/theww/AI/Projects/Plugins/Chrome/YTExtention
node "specs/015_C-embedding-data flow-fixes/probe-save-flow.mjs" rock-vs-water
```

Expected: 39/39 checks passed (both happy path AND race condition scenario).

The probe is a STANDALONE script (NOT part of `npm run test`). It drives the REAL production services
against the live server and reports exactly what propagates and what doesn't.
