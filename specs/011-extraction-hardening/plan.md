# Plan: 011 Extraction Hardening — Phase 1 Transcript Swap

**Branch**: `011-extraction-hardening` (from `main` @ `e3cb318`)
**Spec**: `specs/011-extraction-hardening/spec.md`
**Scope**: Phase 1 only — replace the DOM-scrape transcript robot with the
`maintained `youtube-transcript` library. F1 (thumbnail) / F2 (description) are
out of scope for this plan (decided after Phase 1).
**Spike**: PASSED — `youtube-transcript@1.3.1` returns 61 clean segments for a
real videoId via `fetch`, typed errors present, no Node `https` (runs in a
Chrome extension `fetch` context). See spec §Review Checklist.

---

## Goal
Remove the UI-racing DOM transcript extractor (`YouTubeExtractor.extractTranscript`)
and source captions from YouTube's canonical InnerTube/timedtext endpoint via
`youtube-transcript`, while preserving the **entire downstream contract** (FR-6):
whole transcript `{start,end,text}[]` retained, summarizer still gets
timestamp-free prose, chunking/embedding/analysis unchanged.

---

## Codebase seams (verified against current tree)

- **Orchestration entry**: `services/TranscriptExtractor.js:57` `extractTranscript`
  → `:197` `_executeContentScriptExtraction` (sends `kind:'extract-transcript'`
  tab message → `YouTubeExtractor.extractTranscript`). Returns
  `{ segments:[{start,end,text}], language }` → `_chunkTranscript` (`:255`).
- **Background path**: `background.js:2374` `_fetchTranscriptFromTab` →
  `:2398` `_requestTranscriptFromTab` → `:2406` tab message.
- **Content path**: `content.js:404` calls `youtubeWatcher.extractor.extractTranscript`.
- **Storage**: `background.js:568` stores `videoMetadata.transcript` (whole
  `{start,end,text}[]`) into `Summarizer.generateSummary`; chunks in
  `TranscriptChunkRepository` via `:1214`.
- **Tests**: `tests/contract/TranscriptExtractor.test.js` (must stay green).

---

## Steps

### P1.0 — Declare dependency
- `npm install youtube-transcript` (adds to `package.json` `dependencies`;
  currently only `idb` is there). Note spec §: `npm audit` reported 3
  high-severity transitive vulns during spike — run `npm ls youtube-transcript`
  and confirm they are dev-only/transitive before committing. If unacceptable,
  fall back to vendoring the single `dist/esm/index.js` file (257 lines, no
  deps of its own) under `services/transcript/vendored/`.

### P1.1 — Add canonical source wrapper
- New file `services/transcript/youtubeTranscriptSource.js`:
  - `import { YoutubeTranscript } from 'youtube-transcript'`
  - `export async function fetchTranscriptSegments(videoId, { lang } = {})`
  - Calls `YoutubeTranscript.fetchTranscript(videoId, { lang })` (uses global
    `fetch` — runs in background worker).
  - Maps each segment `{ text, duration, offset, lang }` →
    `{ start: offset/1000, end: (offset+duration)/1000, text, lang }`
    (ms→s; satisfies FR-2/FR-6 downstream shape).
  - On library `YoutubeTranscriptDisabledError` / `NotAvailableError` /
    `VideoUnavailableError` → throw `TranscriptNotAvailableError` (reuse existing
    class from `services/TranscriptExtractor.js:25`) so `TranscriptExtractor`
    surfaces a user-visible "transcript not available" (FR-3).
  - On `YoutubeTranscriptTooManyRequestError` → throw a typed retryable error
    (so the UI can ask the user to retry, not silently junk).

### P1.2 — Rewire orchestration (no tab message, no DOM)
- In `services/TranscriptExtractor.js`: replace `_executeContentScriptExtraction`
  (`:197-237`) body to call `fetchTranscriptSegments(videoId, { lang })` directly
  (background-worker `fetch`, no `chrome.tabs.sendMessage`, no content-script
  injection). Keep method signature + the `TranscriptNotAvailableError` throw
  contract so `extractTranscript` (`:57`) and `_chunkTranscript` (`:255`) are
  byte-for-byte unchanged downstream.
- `TranscriptExtractor.extractTranscript` (`:57`) and `_chunkTranscript` (`:255`)
  are NOT modified → FR-2/FR-6 preserved by construction.

### P1.3 — Neutralize the dead DOM path (minimal blast radius)
- `YouTubeExtractor.extractTranscript` (`content-scripts/YouTubeExtractor.js:499`)
  becomes unused by the summary/chunk pipeline. Leave the method in place but
  mark `@deprecated` in its JSDoc (do NOT delete — `content.js:404` and legacy
  callers reference it; removing it is a separate cleanup). Confirm no other
  live caller depends on its return shape changing.
- `background.js` `_requestTranscriptFromTab` / `content.js:404` still function
  but are now bypassed for the primary transcript flow; leave them (no behavior
  change to other features). Verify nothing regresses by the test suite.

### P1.4 — Tests
- Update `tests/contract/TranscriptExtractor.test.js` if it mocks the
  content-script path: point the mock at `fetchTranscriptSegments` / assert
  segment shape `{start,end,text}` + language + typed-not-available.
- Add `tests/unit/services/transcript/youtubeTranscriptSource.test.js`:
  - mock `YoutubeTranscript.fetchTranscript` to return the spike-shaped segments
    → assert ms→s mapping (`start:1.36`, `end:3.04` for offset 1360/dur 1680).
  - assert `YoutubeTranscriptDisabledError` → `TranscriptNotAvailableError`.
  - assert junk-free (no "youtube" tokens) — guard the regression we saw.

### P1.5 — CRITICAL FINDING: SW cannot reach YouTube endpoints (403) → in-page fetch
Implemented during build (supersedes the P1.2 SW-fetch assumption).

- **Discovered empirically**: the background **service worker** `fetch` to
  `https://www.youtube.com/youtubei/v1/player` (and timedtext) returns **403
  Forbidden**. Root cause: the SW fetch carries no page session context
  (cookies/origin), so YouTube rejects it. Switching the vendored lib's client
  ANDROID→WEB did not help — the 403 is origin-based, not UA-based.
- **Fix**: move the caption fetch into the **content script (page context)**, where
  `fetch` to `*.youtube.com` is permitted. The content script already has
  `window.ytInitialPlayerResponse` (the same stable source the metadata extractor
  uses). `content.js` now exposes `YouTubeWatcher.fetchTranscriptInPage(lang)`:
  reads `captionTracks[].baseUrl` from `ytInitialPlayerResponse`, `fetch`es the
  timedtext XML **in-page**, parses `<text start dur>` → `{start,end,text}`.
  NO DOM transcript-panel scraping → the old "youtube youtube youtube" junk bug
  cannot occur (canonical source, not UI-scrape).
- `background.js:_fetchTranscriptFromTab` now queries the active YouTube tab and
  sends `{kind:'fetch-transcript-inpage'}`; the content-script listener returns
  `{success, data:{segments, language}}` or `{success:false}`. SW no longer calls
  `fetchTranscriptSegments` (the lib wrapper remains for `TranscriptExtractor`
  node tests + future SW-context use, but is off the save path).
- **Why not the `youtube-transcript` library for the in-page path?** The content
  script is a classic (non-module) script; importing the vendored ESM lib there is
  awkward. The in-page XML fetch+parse is ~15 lines and reads the same
  `ytInitialPlayerResponse` the library would use, so no capability is lost and no
  extra dependency surface is added in the page context.
- Run `npm run test`; expect same baseline (ProviderProfile 34/34, AIClient
  34/35, etc.) + new source suite green.

### P1.5 — Manual browser check (user)
- Load unpacked on a watch page; summarize. Confirm: (a) transcript fetched on
  first try, (b) summary content is real (not "youtube youtube youtube"),
  (c) unavailable-caption video shows the "transcript not available" message.

---

## Verification gates
- [ ] `npm run test` green, no new module/syntax errors (baseline: 0).
- [ ] New `youtubeTranscriptSource.test.js` green; junk-free assertion present.
- [ ] `TranscriptExtractor.extractTranscript` / `_chunkTranscript` unmodified
      (diff shows only `_executeContentScriptExtraction` body changed).
- [ ] `npm ls youtube-transcript` confirms no production-critical vuln, OR
      library vendored.
- [ ] Browser e2e (user) confirms real transcript + clean summary.

## Out of scope (this plan)
- F1 thumbnail validation fix, F2 description normalize — next phase (Phase 2 below).
- Timemark-in-summary change — explicitly NOT in scope (FR-6).

---

# Phase 2 — Thumbnail + Description hardening (F1 + F2)

**Scope**: fix the two local-logic defects found during assessment. No library;
both are small, well-bounded edits to `YouTubeExtractor` + one normalize helper.
**Depends on**: Phase 1 landed (separate commit), but no code dependency between
them — Phase 2 touches different lines.

## Codebase seams (verified)
- **Thumbnail**: `content-scripts/YouTubeExtractor.js:343-346` (main path) +
  `:1451-1452` (meta fallback) + `:1511` (video-element poster fallback). All
  three currently gate on `url.includes(videoId)` then fall to
  `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`.
- **Fixture proof** (`tests/fixtures/ytInitialPlayerResponse-standard-video.json:27-49`):
  playerResponse thumbnails ARE `https://i.ytimg.com/vi/<id>/{default,mqdefault,
  hqdefault,sddefault,maxresdefault}.jpg`. So the canonical, stable URL form is
  `i.ytimg.com/vi/<id>/…` — we should trust it directly, not reject it via a
  brittle `includes(videoId)` string check.
- **Description**: stored raw at `:330` (priority 1 = playerResponse full
  description) → `lib/PreviewDataTransformer.js:46` → `models/VideoEntryRepository.js:288`.
  **No entity decoding exists anywhere in src** (grep: none). HTML entities
  (`&amp;`, `&#39;`, `&quot;`, `&#x27;`), `\n` runs, and chapter-list noise are
  saved verbatim → the "badly formatted" save symptom.

## Steps

### P2.1 — Thumbnail fix (F1)
- Add `services/transcript` sibling helper `content-scripts/ExtractionHelpers.js`
  (or inline in `YouTubeExtractor`): `buildThumbnailUrl(videoId)` →
  `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` (preferred). Keep
  `hqdefault.jpg` as final fallback only when `maxresdefault` is unproven.
- Replace `:343-346` to: use `initialData.thumbnailUrl` **only if it is a real
  `i.ytimg.com/vi/<id>/` URL** (regex `/i\.ytimg\.com\/vi\/<id>\//` or endsWith
  known size), else construct `buildThumbnailUrl(videoId)`. Remove the
  `?.includes(videoId)` gate that rejects valid CDN URLs.
- Apply same logic to `:1451` (meta `og:image`/`twitter:image`) and `:1511`
  (poster) fallbacks so all three paths prefer `maxresdefault`.
- **Gray-placeholder note**: `hqdefault.jpg` for age-restricted/unavailable videos
  is YouTube's placeholder; we cannot detect that client-side reliably. Phase 2
  does not solve unavailable-video thumbnails — only the wrong-URL-rejection bug.
  Record as a known limitation in the spec.

### P2.2 — Description normalize (F2)
- New helper `normalizeDescription(raw)` (add to `ExtractionHelpers.js`):
  - Unescape HTML entities: `&amp;`→`&`, `&lt;`→`<`, `&gt;`→`>`, `&quot;`→`"`,
    `&#39;`/`&#x27;`→`'`, plus a generic `&#(\d+);` / `&#x([0-9a-f]+);` decoder.
  - Collapse 3+ newlines → 2; trim trailing whitespace per line.
  - Optionally strip pure chapter-list lines (`^\d{1,2}:\d{2}(:\d{2})?\s*$`
    lines with no prose) — keep this conservative (off by default; can split
    chapters into their own field later, not in scope).
- Apply at `:330` (the priority-1 source) so storage + transformer + repo all
  receive clean text. Do NOT normalize the meta-tag fallback path's 160-char
  truncation (that's a separate known data-loss; out of scope).

### P2.3 — Tests
- Add `tests/unit/content-scripts/extraction-helpers.test.js`:
  - `buildThumbnailUrl('abc')` → `.../vi/abc/maxresdefault.jpg`.
  - `normalizeDescription('A &amp; B\n\n\nC')` → `'A & B\n\nC'`.
  - `normalizeDescription('&#39;x&#39;')` → `"'x'"`.
- Extend `tests/integration/video-metadata-extraction.test.js` if it asserts the
  old `includes(videoId)` behavior — update expectation to `maxresdefault` form.
- `npm run test` green at baseline.

### P2.4 — Drop description from AnalysisPipeline standard/deep (N1 principle)
Assessment (verified): in `AnalysisPipeline`, `video.description` is used as a
"Summary" stand-in in prompts at `:475` (`_filterRelevant`) and `:501`
(`_focusedRetrieval` query-refine), both reached only by **standard/deep** depth.
Those same paths already drive retrieval/synthesis from the video's transcript
**`sections`** + **`chunks`** (`:516-540`, `:397-402`) — the description there is
redundant marketing-noise, not content. Apply N1 (prefer transcript/summary over
description):
- Remove the `Summary: ${c.video.description?.substring(0,200)}...` line at `:475`
  and the `Summary: "${item.video.description?.substring(0,300)}..."` line at `:501`
  from the **standard/deep** prompts (they are not in the `quick` branch).
- Do NOT touch the **quick** branch (`:154`, `:383-388`): quick skips transcript by
  design and uses `description` as its SOLE source — removing it there would leave
  those prompts empty. Quick stays as the documented fallback path.
- (Optional, not required) If a real `aiInsights.summary` is available on the video
  in standard/deep, it is already surfaced via other prompts; no new fallback branch
  needed — removal is the minimal change.
- Check `_extractConcepts` (`:665-674`): if it runs under standard/deep analysis,
  remove its `Summary: "${video.description}..."` line too; confirm caller depth
  before editing.

## Verification gates (Phase 2)
- [ ] Thumbnail URL for a normal video = `i.ytimg.com/vi/<id>/maxresdefault.jpg`
      (not the gray default, not a rejected CDN URL).
- [ ] `normalizeDescription` unit suite green; entities decoded, whitespace collapsed.
- [ ] `AnalysisPipeline` standard/deep prompts no longer contain `video.description`;
      quick-depth prompts unchanged (still use description as sole source).
- [ ] `npm run test` green, no new module/syntax errors.
- [ ] Browser e2e (user): save a video → thumbnail is the real still (not
      placeholder); saved description reads clean (no `&amp;` / stray `\n`).

## Out of scope (Phase 2)
- F3 metadata hardening — keep `ytInitialPlayerResponse` path (stable).
- Chapter-list → structured chapters field — possible later, not now.
- Timemark-in-summary — FR-6, never in scope.

---

## Phase 2 — Design notes & open questions (assessment, recorded)

### N1. Description is NOT a reliable content source; prefer summary
Assessment confirmed (see trace): the description reaches the LLM/retrieval in
both *paired* and *sole* roles. Sole-source consumers:
- `Summarizer._summarizeSimple` (no-transcript path) — description is the ONLY input.
- `AnalysisPipeline` "quick" depth (`:383-388`, `:152-154`) — uses `v.description`
  as sole material by design (skips transcript).
- `ConnectionDiscovery.analyzeTopicalSimilarity` (`:383-384`) — description is the
  SOLE signal for video-to-video linking (Jaccard over `title + description`).

Where a transcript/summary exists, the description is dominated by it (paired role)
and entity noise is low-impact. Where it is sole source, unescaped entities and
marketing noise directly degrade output.

**Principle to apply going forward (not all in Phase 2):** when an AI `summary`
or transcript is available, it should be preferred over `description` for ANY
context/retrieval use. The description's rightful role is a fallback, not a primary
signal.

### N2. ConnectionDiscovery using description is a known weakness (OUT OF SCOPE here)
`ConnectionDiscovery.analyzeTopicalSimilarity` (`:381-393`) does naive Jaccard over
`title + description` keyword sets. Problems:
- Descriptions are often marketing copy, not content — unreliable for topical link.
- No transcript/summary used even when available.
- This needs its own investigation (how it ranks, whether to use summary/transcript
  chunks, embedding-based similarity). **Explicitly out of scope for 011** — flagged
  for a future spec. F2 only normalizes the text it reads; it does NOT change the
  linking algorithm.

### N3. Does YouTube expose AI-generated summaries we could use instead?
Investigated (web, 2026-08-26). Findings:
- YouTube DOES ship AI-generated summaries (rolling test feature, 2024-2025): feed
  blurbs, "AI carousel", test replacements of titles. They are explicitly positioned
  as a creator-independent alternative to the description.
- **BUT they are UI-rendered, not in structured page data we parse** — not in
  `ytInitialPlayerResponse`, not in `og:`/`twitter:` meta, no public API. They are
  A/B-tested and not globally available.
- Conclusion: **not a viable extraction source today.** Scraping them would
  reintroduce the exact DOM-render fragility we are removing from the transcript
  path (Phase 1). Our own `summary` (from transcript) is already a better, stable,
  self-controlled source.
- **Action**: if YouTube later exposes AI summaries in `ytInitialPlayerResponse` or
  a structured endpoint, revisit as a future enhancement (could replace description
  as the no-transcript fallback). Tracked as a watch-item, not planned work.

### N4. F2 scope refinement (unchanged from steps above)
F2 normalizes `description` at the extraction boundary (`:330`) — improving both the
paired and sole-source consumers. It does NOT alter ConnectionDiscovery's algorithm
(N2) and does NOT pursue YouTube AI summaries (N3). Rationale strengthened: for the
sole-source paths (no-transcript summary, quick analysis, connection linking), clean
description text is a real quality fix, not cosmetic.
