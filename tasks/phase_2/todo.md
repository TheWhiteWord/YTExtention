# Phase 2 — General Library Shell

Status: implemented and verified. Manual browser review is complete; checkpoint ready.
Video detail is moved to `tasks/phase_3` as a separate drill-down.

## Scope

The side panel is chat-only. The Library is a separate full-page view. The general
Library list comes first. No fake production data is shown; the dev-only sample is
clearly labeled, dynamically loaded in dev, and absent from the production Library
bundle. There is no fake chat panel inside the Library and no Library navigation inside
the side panel.

## Current task — Reset to two entries and build the general Library shell

Acceptance:

- [x] Side panel contains only Chat; no Library nav/content, no fake chat panel.
- [x] `library.html` is a separate full-page Library entry; `sidepanel.html` remains
      the manifest default.
- [x] Build emits both entries; production Library default is not-connected; dev sample
      is labeled, dynamically loaded, and not in the production bundle.
- [x] General Library page has header/nav, list grid, cards, and state panels for
      loading/not-connected/empty/error/partial/success.
- [x] Page uses `#3f6668` background and `#f3efe2` cards/search, with 118px
      thumbnails inset by the 2px border + 12px padding and no separate “Videos” heading.
- [x] Search filters title/channel client-side; no-results has a clear-search action.
- [x] 360px is single-column with no horizontal scroll; full width uses the grid.
- [x] Obsolete combined/preview files and tests are removed.
- [x] Component/unit tests cover the side panel, page states, sample gating, retry, and
      the no-fake-data boundary.

Files: `src/sidepanel.html`, `src/main.ts`, `src/features/chat/SidePanel.svelte`,
`src/library.html`, `src/main-library.ts`, `src/features/library/**`,
`vite.config.ts`, `src/app/styles/base.css`.

Verify: `npm run verify:ui`; `npm test`; browser checks at 1440/360; built default and
built sample absence; side-by-side review.

Result:

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds,
  43/43 UI tests pass (33 Library + 10 detail/model/entry/action).
- `npm test`: legacy suite 417/417 passes.
- Library default at 1440: "My shelf", nav, not-connected, 0 articles, no sample
  banner, no search, page `#3f6668`, no horizontal scroll.
- Dev sample at 1440: 6 labeled cards, 3 columns, card 388×241, thumbnail 118, inset
  14px (2px border + 12px padding), search filters to one result and shows
  no-results/clear; no “Videos” heading.
- Dev sample at 360: 1 column, card 321×241, thumbnail 293×118, page width 345,
  scrollWidth 345, search present.
- Side panel at 360: Chat heading, "Chat is not built yet", 0 navs, 0 articles,
  scrollWidth 360.
- Built `/library.html` and `/library.html?sample=library`: both not-connected, no
  sample banner; built `/sidepanel.html`: chat-only.
- Production Library bundle contains no "Sample Channel" sample data.
- Dev sample detail at 1440: title/channel/duration, thumbnail, summary/notes/study,
  Watch on YouTube, All videos back link, no chat panel/actions; 360 single column,
  no horizontal scroll.
- Built `/video.html?video=sample-1` is not-connected; the production video bundle has
  no sample detail text; built Library links carry no sample query.
- Dev action row at 1440: ← All videos, Edit, Delete, Watch on YouTube on one aligned
  line; Edit enabled, Delete wired to the stub and disabled in the design sample;
  summary/notes/study stacked.
- Side-by-side review: Library left, chat panel right; the page has no chat panel and
  the panel has no Library nav.

## Design Queue

- [x] Corrected two-entry model: chat-only side panel; separate full-page Library;
      no fake panel inside the Library.
- [x] General Library page implemented with mock palette, rectangular cards, search,
      and no separate “Videos” heading.
- [x] Video detail implemented as a separate Phase 3 drill-down with its own page,
      detail DTO/bridge, dev-only sample, library links, and tests.
- [ ] Later: panel button opens the full-page Library; Chat/Agent implementation.

## Checkpoint

- [x] Side panel is chat-only.
- [x] Library is a separate full-page view, not embedded in the panel.
- [x] General Library list/state/bridge path is wired; production shows not-connected.
- [x] Mock palette, rectangular cards, search/no-results, and no separate “Videos”
      heading are implemented and verified at 1440/360.
- [x] Dev sample is labeled and production-free.
- [x] Check/lint/format/build/UI tests pass; legacy suite passes.
- [x] Manual browser checks at 1440/360 pass; layout/state checks were clean.
- [ ] Real Chrome unpacked load and real side-panel presentation remain unverified
      (no Chrome/Chromium binary installed).
- [ ] Chat/Agent remain out of scope for this slice; video detail is implemented in
      `tasks/phase_3` and verified.

## Manual Review Artifact

`/home/davide/.hermes/profiles/dev/cache/scratch/018-ui-review/two-entry-review.html`
renders the dev Library sample (left) and chat-only side panel (right) side by side at
1440x900. It is a review artifact, not part of the extension.