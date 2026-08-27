# Plan 012 — Drop video `description`

Branch: `012-drop-description` (off `main` @ `31f0a0a`). Push to `main` after browser OK.

## Phases

### P1 — Extraction sources (no more description read)
- `content-scripts/YouTubeExtractor.js`: stop assigning `initialData.description`
  into `metadata.description` (the `initialData?.description` line in the
  combine block ~330). Leave `description: ''` or omit.
- `content-scripts/content.js:316-409`: remove the dead description selector
  block + the `hasDescription`/`descriptionLength`/`descriptionPreview` logging.
- `sidepanel.js` `getVideoDataFromTab`: delete `getDescription()`; stop returning
  `description` from the injected fn.

### P2 — Storage (VideoEntry drops the columns)
- `sidepanel/SaveTab.js:240,372,663`: stop writing `description`.
- `models/VideoEntryRepository.js:288` (create `description`), `:302-303`
  (`filteredDescription`, `descriptionFilteredAt`), `:520` (update `description`),
  `:526-527` (update `filteredDescription`/`descriptionFilteredAt`) — remove.

### P3 — Similarity + search (drop description signal)
- `services/SimilarityMatcher.js`: remove every `video.description` usage
  (157-162, 209-210, 395-396, 412, 435-436, 466, 493, 511). Rely on title + tags
  + transcript embed.
- `background.js:1854`: drop `video.description` from search filter.
- `sidepanel/LibraryTab.js:113`: drop `v.description` from search.

### P4 — Summarizer: transcript-only, no fallback
- `services/Summarizer.js:71` — replace `filteredDescription || description || title`
  with: if no transcript, throw `No transcript available — summary requires transcript`.
- `:182-203` `_selectSourceAndStrategy` — only transcript/chapters/transcript
  paths; remove filteredDescription/description/title branches.
- `:194` filteredDescription branch — remove.
- Update header doc (`:8` priority comment).

### P5 — AI prompt + dead logs
- `background.js:1575` — remove `Description: ${...}` line from legacy prompt.
- `background.js:578-579` and `:2404` — drop "proceeding with description only" /
  "falling back to description" logs (no fallback exists anymore).

### P6 — Retire DescriptionFilter
- `services/DescriptionFilter.js` — DELETE (no production caller; only tests import).
- `services/index` / barrels / `globalThis` exposure — drop if present.
- Tests: delete `tests/integration/description-filter.test.js` and
  `tests/unit/services/description-filter.test.js`.

### P7 — Tests + docs
- `tests/integration/unified-summarization.test.js` — remove DescriptionFilter
  import/usage (`:38,:66,:363`); update summary tests to assert transcript-only
  (no-transcript ⇒ throws / summary null).
- `tests/integration/save-workflow.test.js:104,339,396,877` — drop description
  assertions.
- `tests/unit/models/video-entry-schema-v3-extended.test.js:76,130,190,216` —
  drop `filteredDescription` assertions.
- `tests/integration/test-scenario-7-method-fallback.js:181,183` — remove DOM
  description test (FR-013) since description no longer extracted.
- `tests/manual/*.md`, `tests/fixtures/README.md` — trim description-extraction
  claims (informational; don't over-invest).

## Per-phase gate
- `node --check` on edited files.
- `npm run test` green (12 suites, no new failure).
- Commit locally; do NOT push until browser OK.

## Risks / notes
- `VideoEntryRepository` is the DB schema; removing `description`/`filteredDescription`
  means existing stored entries keep the old columns (IndexedDB is schemaless per
  record) — harmless, not migrated. New records simply omit them.
- `unified-summarization.test.js` currently exercises the description fallback;
  must be rewritten to assert the new "no transcript ⇒ no summary" contract.
