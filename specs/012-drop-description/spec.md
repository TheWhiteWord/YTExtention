# Spec 012 — Drop video `description` from every process

## Problem

YouTube video descriptions have degraded into SEO/promo noise (links, CTAs,
`@handle` spam, view counts). They carry no signal about *what is said in the
video* — which is the entire point of this extension. Extracting, storing, and
summarizing them is pure clutter that also creates a fragile fallback path:
when a transcript is unavailable, the summarizer falls back to the description,
producing a summary of the promo text instead of the content.

## Decision (confirmed with user)

Remove the video `description` field from the entire pipeline:

1. **No scraping** — stop reading `description` / `shortDescription` from any source.
2. **No storage** — drop `description` and `filteredDescription` columns from `VideoEntry`.
3. **No fallback** — the summarizer produces a summary **only from a transcript**.
   No transcript ⇒ no summary ("do it right or don't do it"). The
   description/filteredDescription/title fallback chain is removed.
4. **No scoring input** — similarity matching and search drop `description`.
5. **Retire `DescriptionFilter`** — the service exists only to clean descriptions;
   with no descriptions it is dead code. Delete the module and its tests.

## Scope

In scope: `description` / `shortDescription` / `filteredDescription` as a
**video** field. Out of scope: `collection.description` (background.js:1924) —
that is a collection, not a video, and stays.

## Files touched (blast radius, line-referenced)

- `content-scripts/YouTubeExtractor.js` — `initialData.description` derivation
- `content-scripts/content.js:316-409` — dead description selectors + logging
- `sidepanel.js` `getVideoDataFromTab` — `getDescription()` returns shortDescription
- `sidepanel/SaveTab.js:240,372,663` — writes `description` into VideoEntry
- `models/VideoEntryRepository.js:288,302-303,520,526-527` — persists `description` + `filteredDescription`
- `services/SimilarityMatcher.js:157-162,209-210,395-396,412,435-436,466,493,511` — uses `video.description`
- `background.js:1854` (search), `:1575` (legacy AI prompt `Description:` line), `:578-579`/`:2404` (fallback logs)
- `sidepanel/LibraryTab.js:113` — search `v.description`
- `services/Summarizer.js:8,71,182-203,194` — fallback chain → transcript-only
- `services/DescriptionFilter.js` — DELETE (no production caller)
- Tests: `description-filter.test.js`, `unified-summarization.test.js`,
  `save-workflow.test.js`, `video-entry-schema-v3-extended.test.js`,
  `test-scenario-7-method-fallback.js`, `extraction-helpers.test.js` (if any)
- Docs: `tests/manual/*.md`, `tests/fixtures/README.md` (informational — trim)

## Status: COMPLETE (local, push gated on browser OK)

All phases committed on `012-drop-description`. Final grep: **zero** `video.description` /
`filteredDescription` reads remain in active source or tests (archive/ + `Category.description`
intentionally kept — collection, not video). `npm run test` → 12 suites, no description regression.

### Commits (local, branch `012-drop-description` off `main` @ `31f0a0a`)
- P1 stop extracting description (content.js, YouTubeExtractor.js, sidepanel.js)
- P2 drop description/filteredDescription from VideoEntry storage
- P3 drop description from SimilarityMatcher + search (renormalized weights 0.5/0.25/0.25)
- P4 summarizer transcript-only, no fallback (throws without transcript)
- P5 remove description from AI prompt + dead fallback logs
- P6 retire DescriptionFilter service (dead code) + its 2 test files
- P7+P8 remove description from tests/docs + all residual consumers (DetailView, VideoEntryRepository search, ConnectionDiscovery, PromptTemplates, AIConfiguration, EmbeddingStore, PipelineOrchestrator, AnalysisPipeline, Summarizer)
- P8b fix last two live reads (DetailView metadata, EmbeddingStore result)
- P9 final test alignment (no-transcript rejects; drop description fixtures)

### Acceptance check
- [x] No scraping of description/shortDescription
- [x] No storage of description/filteredDescription (columns removed from VideoEntryRepository)
- [x] No summarizer fallback — transcript-only, throws otherwise
- [x] No description in similarity/search/AI prompts
- [x] DescriptionFilter deleted
- [x] npm run test green (12 suites)
- [ ] Browser confirm: save a video with no transcript → no summary, panel shows title/thumbnail only; saved entry has no description field

