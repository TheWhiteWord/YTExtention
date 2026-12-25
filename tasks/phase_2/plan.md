# Implementation Plan: Phase 2 — General Library Shell

Source spec: `specs/018-ui redesign/implementation-spec.md` (Phase 2)

Companion conventions: `specs/018-ui redesign/frontend-conventions.md`

## Overview

Phase 2 establishes the two-entry base: a chat-only side panel and a separate full-page
Library. The general Library list is the first Library view. Video detail is a later
drill-down from a selected video, not the starting point.

The side panel is chat-only. The Library page is a separate full-page document; it does
not contain a fake chat panel or Library navigation inside the panel. The two surfaces
are separate elements. When the review harness can render both side by side, the page
is left and the 360px panel is right; otherwise they are reviewed separately at their
target widths. Real Chrome side-by-side remains manual.

No fake production data is shown. The production Library path uses the real DTO/API/state
and bridge, which currently returns a clear not-connected state. A dev-only, clearly
labeled sample mode is available for layout review only and is not present in the
production Library bundle.

## Architecture Decisions

- **Two entries:** `src/sidepanel.html` is the chat-only side panel. `src/library.html`
  is the separate full-page Library. The manifest keeps the side panel as its default
  path. A future panel button opens the Library page; it is not implemented yet.
- **General Library first:** the Library page is the list/shelf view. Video detail is
  deferred until the general list exists and a selected video needs a drill-down.
- **No fake panel inside the Library:** the page contains only Library content, its own
  header/nav, list/state regions, and no chat actions or chat stand-in.
- **No Library navigation inside the panel:** the side panel contains only Chat content.
  It is not a combined app shell.
- **Separate review surfaces:** the page and panel are separate documents. They can be
  reviewed side by side in the browser harness (page left, panel right) or separately at
  360px and full width. The real side panel is still not exercised without Chrome.
- **Real data path:** the Library page calls the typed data/state module, which calls the
  typed bridge. The bridge stub returns not-connected. Production therefore shows the
  honest not-connected state, not sample cards.
- **Dev-only sample:** `?sample=library` is gated by `import.meta.env.DEV`, loads the
  fixture dynamically, and renders a visible "Design sample — not real data" banner.
  The fixture is not in the production Library bundle.
- **Status primitives:** loading, empty, error, partial, success, and not-connected states
  use semantic HTML, tokens, `role="status"`/`role="alert"` as appropriate, and retry
  where useful. States are distinguishable without color alone.
- **Bridge boundary:** UI calls the feature data/state module, not IndexedDB/repositories
  or raw `chrome.runtime`. The bridge stub owns the not-connected result.
- **Side-panel state:** the side panel is Chat only. It has no selected Library view and
  no persistence beyond future chat data. The Library page is a separate document.
- **Fonts:** self-hosted Rubik 400/700 (Latin/Latin-ext) with the OFL license; no remote
  fonts.

## Scope Boundaries

In scope:

- Chat-only side-panel placeholder.
- Separate full-page Library entry and build output.
- General Library header/nav, list grid, card metadata, search/title filtering, and state
  panels.
- Mock palette, rectangular card shape, and removal of the separate “Videos” heading.
- Dev-only labeled sample mode for layout review.
- Component/unit tests, check/lint/format/build/UI verification, docs/checkpoint.

Out of scope:

- Video detail, editing/deletion, Save, Studies/Settings functionality, Chat/Agent
  functionality, real production data, collection chips/counts, per-entry category pills,
  sorting, persistence, and a real panel-to-page button.

## Design Queue

- [x] Confirm the corrected two-entry model: chat-only side panel; separate full-page
      Library; no fake panel inside the Library.
- [x] Reset the side panel to chat-only and add the separate full-page Library entry.
- [x] Implement the general Library page: header/nav, list grid, cards, state panels,
      the dev-only sample mode, mock palette, rectangular card shape, and working
      title/channel search.
- [x] Remove the separate “Videos” section heading; the nav carries the active section.
- [x] Manual browser review and checkpoint: 1440 and 360, default not-connected,
      dev sample, built default, built sample absence, side-by-side review.
- [x] Video detail implemented as a separate Phase 3 drill-down; not in this slice.
- [ ] Later: panel button opens the full-page Library; Chat/Agent implementation.

## Task List

### Task 1 — Two-entry reset

Acceptance:

- [ ] The side panel is chat-only and has no Library nav or Library content.
- [ ] `library.html` is a separate full-page Library entry; `sidepanel.html` remains
      the manifest default.
- [ ] The build emits both entries and the library page has no fake panel.
- [ ] Production default is not-connected; the sample is dev-only and labeled.
- [ ] Obsolete combined/preview files and tests are removed.

Files: `src/sidepanel.html`, `src/main.ts`, `src/features/chat/SidePanel.svelte`,
`src/library.html`, `src/main-library.ts`, `src/features/library/LibraryPageEntry.svelte`,
`vite.config.ts`.

Verification: build, check/lint/format/tests, browser checks at 360/full width, built
default and sample absence. Status: done.

### Task 2 — General Library page

Acceptance:

- [ ] The page has a header/nav, a list region, and states for loading, not-connected,
      empty, error, partial, and success.
- [ ] Cards use the Library DTO and include title, channel, duration, and status.
- [ ] The page uses the mock palette (`#3f6668` page, `#f3efe2` cards/search) and
      rectangular cards (118px thumbnail, 12px card padding/gap) with no separate
      “Videos” section heading.
- [ ] Search filters title/channel client-side; no-results has a clear-search action.
- [ ] The dev-only sample is labeled and dynamically loaded; production has no sample data.
- [ ] 360px is single-column with no horizontal scroll; full width uses the grid.
- [ ] Keyboard/screen-reader semantics are usable and tested.

Files: `src/features/library/LibraryPage.svelte`, `LibraryResults.svelte`,
`LibraryGrid.svelte`, `LibraryVideoCard.svelte`, `format.ts`,
`fixtures/sampleLibrary.ts`, tests.

Verification: component/unit tests, browser checks, check/lint/format/build. Status: done.

### Task 3 — Tests, docs, and checkpoint

Acceptance:

- [ ] Behavior tests cover the side panel, page states, sample gating, retry, and no-fake
      production data.
- [ ] `npm run verify:ui` and the legacy suite pass; results are recorded.
- [ ] Manual browser checks pass at 1440/360, including the side-by-side review.
- [ ] Docs/runbook/ledger/spec are updated; stale combined-preview references are removed.
- [ ] Checkpoint: no fake production content, entries are separate, bridge boundary intact.

Verification: commands and manual checks; record actual results.

Files: `src/**/*.test.ts`, `tasks/phase_2/*`, `tasks/ui-preview.md`, `README.md`.

Status: done.

## Verification

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds,
  43/43 UI tests pass (33 Library + 10 detail/model/entry/action).
- `npm test`: legacy suite 417/417 passes.
- Browser harness: Library default at 1440 shows not-connected with 0 cards; dev sample
  shows 6 labeled cards in 3 columns at 1440 (card 388×241, thumbnail 118, inset 14px)
  and 1 column at 360 (card 321×241, thumbnail 293×118), no horizontal scroll; search filters to one
  result and shows a no-results/clear action; side panel at 360 is chat-only; built
  `/library.html?sample=library` still shows not-connected with no sample banner;
  side-by-side review shows page left / panel right with no chat panel inside the page.
- Production Library bundle contains no sample data.
- Dev sample detail at 1440: title/channel/duration, thumbnail, summary/notes/study,
  Watch on YouTube, All videos back link, no chat panel/actions; 360 single column,
  no horizontal scroll.
- Dev action row at 1440: ← All videos, Edit, Delete, Watch on YouTube on one aligned
  line; Edit enabled, Delete wired to the stub and disabled in the design sample;
  summary/notes/study stacked.
- Built `/video.html?video=sample-1` is not-connected; the production video bundle has
  no sample detail text; built Library links carry no sample query.

## Risks and Mitigations

- **Production fixture leakage:** the sample fixture is dynamically imported only under
  `import.meta.env.DEV` and is absent from the production bundle.
- **Fake panel/nav:** the page and panel are separate components; tests assert the panel
  has no Library nav and the page has no chat panel.
- **Preview confusion:** the old combined preview is removed; docs point to the two
  entries and the dev-only sample.
- **Real Chrome still unverified:** no Chrome/Chromium binary is installed; the harness
  approximates the side panel at 360px and uses separate/side-by-side review pages.
- **Later IA:** the panel-to-page button and Chat/Agent work are intentionally deferred.

## Open Questions

- When should the panel's Open Library button be added? Recommendation: after Chat has a
  stable shell, using the same full-page Library URL.
- Should the Library page support URL/query state? Recommendation: keep it simple until
  filters/sort are designed.
- Real side-panel presentation in Chrome remains manual/unverified.