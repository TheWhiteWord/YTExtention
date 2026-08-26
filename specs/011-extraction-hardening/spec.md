# Feature Specification: Extraction Hardening (transcript swap + follow-ons)

**Feature Branch**: `011-extraction-hardening`
**Created**: 2026-08-26
**Status**: Draft
**Input**: User observation: metadata/thumbnail/transcript/description extraction is
unreliable in the field. Specifically: (a) thumbnails often fall back to the default
YouTube placeholder, (b) transcript extraction sometimes returns junk ("youtube
youtube youtube") on first try and works on retry, (c) saved descriptions are badly
formatted. Assessment (pre-spec) found the transcript path is a UI-scraping robot that
races YouTube's render; metadata via `ytInitialPlayerResponse` is the stable community
approach; thumbnail + description are local logic/normalize gaps, not YouTube instability.

> 💡 **Key Insight**: We are rebuilding a transcript extractor that already exists as a
> maintained library (`youtube-transcript`, ~100 dependents) backed by YouTube's
> canonical timedtext/Innertube caption endpoint. The highest-fragility code is also
> the one with the best off-the-shelf replacement. Metadata extraction is already the
> right approach — only its thumbnail validation and description normalization need
> fixing. So: swap the transcript method, keep and harden the rest.

---

## Scope of this spec

**Phase 1 (this branch's first deliverable): transcript extraction swap.**
Replace `YouTubeExtractor.extractTranscript()`'s DOM-scrape robot with the
`youtube-transcript` npm library, which reads the canonical caption endpoint by
videoId. Keep `TranscriptExtractor` (services) orchestration unchanged.

**Phase 2+ (follow-on, decided after Phase 1 result):** thumbnail validation fix,
description normalization. Recorded here as scoped follow-ons, not built yet.

---

## Execution Flow (main)

```
1. Parse user description from Input
   → Feature: reliable extraction; start with transcript swap to youtube-transcript
2. Extract key concepts
   → canonical caption source (videoId → timedtext), drop UI-scrape race
3. For each unclear aspect:
   → does youtube-transcript work from a content-script fetch context? (verify in P0 spike)
4. Fill User Scenarios & Testing
5. Generate Functional Requirements
6. Identify Key Entities: TranscriptSource, VideoId, CaptionSegment
7. Run Review Checklist
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## Problem Statement

Today the extension extracts a video's transcript by opening YouTube's transcript
panel in the live UI, clicking "Show transcript", waiting for the segment renderer,
and scraping text nodes. This races YouTube's render pipeline: when the panel is not
yet settled, the only text present is navigation chrome ("YouTube" repeated), and the
dedup logic keeps junk. The user sees this as "transcript was just a list of youtube
youtube youtube" — and a retry works because the panel has since rendered. This is the
most fragile extraction path and also the one with a mature, maintained replacement.

Metadata (title/channel/duration) via `ytInitialPlayerResponse` is stable and kept.
Thumbnail defaulting and description formatting are local defects, scoped as follow-ons.

## User Scenarios & Testing

### Scenario 1: Transcript on first try, every time
A user opens any YouTube watch page and asks the extension to summarize. The transcript
is fetched from the canonical caption source by videoId — no UI interaction, no render
race. The model receives real transcript text, not "youtube youtube youtube".
**Test**: summarize a video on first attempt; assert transcript segments are
non-empty and contain actual spoken-text tokens, not repeated UI strings.

### Scenario 2: Auto-generated and manual captions
The source prefers manually-created captions when available, and falls back to
auto-generated otherwise (library default behavior). **Test**: a video with both
caption types returns the manual one; a video with only auto-generated returns it.

### Scenario 3: Unavailable transcript degrades cleanly
A video with no captions (or region-blocked) returns a clear "transcript not available"
signal instead of null-with-log or junk. **Test**: assert the orchestration layer
receives a typed not-available result and surfaces a user-visible message.

### Scenario 4: Language
Captions in a non-English video are returned with a detected language tag. **Test**:
fetch a non-English video; assert `language` field is populated and segments are
correct.

## Functional Requirements

- **FR-1**: Transcript extraction shall use the canonical caption endpoint keyed by
  videoId, not DOM interaction. (Removes the render race.)
- **FR-2**: The swap shall preserve the existing `TranscriptExtractor` orchestration
  interface (segment shape `{start, end, text}`, language, availability signal) so
  downstream pipelines (chunking, embedding, summarization) are unchanged.
- **FR-3**: When captions are unavailable, extraction shall return a typed
  not-available result (not `null` swallowed into junk) so the UI can inform the user.
- **FR-4**: The replacement library shall be a maintained, widely-used package
  (`youtube-transcript`) added as a dependency; its upkeep of the caption endpoint
  absorbs YouTube changes we currently absorb by hand.
- **FR-5**: Extraction shall not require opening or clicking any YouTube UI panel.
- **FR-6 (data-contract preservation — verified-correct, do NOT change)**: The swap
  must keep the existing downstream behavior exactly:
  - The **whole transcript** (array of `{start, end, text}`) is retained in the
    VideoEntry and passed into `Summarizer.generateSummary` — timestamps intact in
    storage and at the summarizer's input.
  - `Summarizer.summarizeByChunks` joins `seg.text` into timestamp-free prose before
    calling the LLM (timemarks are intentionally NOT sent to the summary model; the
    final summary carries no inline timestamps). **This is the correct, intended
    design — preserve it.** Only `AnalysisPipeline` surfaces `startTimestamp`s (in
    quote formatting), which also depends on the `{start, end, text}` shape.
  - `TranscriptChunkRepository` stores chunks with `startTimestamp`/`endTimestamp` +
    `transcriptText` (per-segment timestamps dropped at chunk boundaries — intended).
  - Net: map the library's `{text, duration, offset, lang}` → `{start: offset/1000,
    end: (offset+duration)/1000, text, lang}` and let all downstream logic run
    unchanged. No timemark-in-summary change is in scope.

## Follow-on scope (decided after Phase 1 result)

- **F1 — Thumbnail**: fix `YouTubeExtractor` thumbnail validation (lines ~344-346) so
  valid `i.ytimg.com/vi/<id>/…` URLs are accepted; prefer `maxresdefault` with
  `hqdefault` fallback. No library.
- **F2 — Description**: add a normalize step before save (unescape HTML entities,
  collapse whitespace runs, optionally strip chapter-list noise). No library.
- **F3 — Metadata**: keep `ytInitialPlayerResponse` path; only harden if Phase 1
  reveals related instability.

## Key Entities
- **TranscriptSource**: canonical caption endpoint (videoId → segments)
- **VideoId**: 11-char YouTube identifier
- **CaptionSegment**: `{ start, end, text, language }`

## Review Checklist
- [x] Problem is field-observed, not hypothetical
- [x] Highest-fragility path identified with code evidence
- [x] Replacement exists and is maintained (youtube-transcript)
- [x] Stable paths (metadata) explicitly kept, not rebuilt
- [x] **Phase 1 spike PASSED (2026-08-26)**: `youtube-transcript@1.3.1` installed
      (`--no-save`), called via real `fetch` against videoId `dQw4w9WgXcQ` → 61
      clean segments, 0 containing "youtube" (junk symptom eliminated by design).
      Returns typed errors (Disabled/NotAvailable/VideoUnavailable/TooManyRequest).
- [ ] Branch opened from main; Phase 1 delivered; then F1/F2 scoped into plan

### Spike integration notes (for Phase 1 implementation)
- **Network context**: library uses `config?.fetch ?? fetch` (no Node `https`), so it
  runs in a Chrome extension content-script OR background `fetch` context. If YouTube
  CORS blocks the content-script `fetch`, route the call through the background worker
  (pass `config.fetch` = a wrapper that messages the worker). InnerTube primary path
  (`youtubei/v1/player`) is the canonical, stable source.
- **Segment shape mismatch**: library returns `{ text, duration, offset, lang }`
  (offset/duration in **ms**); our `TranscriptExtractor` pipeline expects
  `{ start, end, text }` (seconds). The swap MUST map `start = offset/1000`,
  `end = (offset+duration)/1000` so downstream chunking/embedding/summarization are
  unchanged (FR-2).
- **Declare the dependency**: `npm install youtube-transcript` (was `--no-save` for
  the spike). Note: `npm audit` reports 3 high-severity transitive vulns — review
  before committing the dep (likely dev-only transitive; confirm with `npm ls`).
