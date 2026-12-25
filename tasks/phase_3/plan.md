# Phase 3 — Video Detail (read-only drill-down)

Status: implemented and verified. A real production endpoint is still needed; the
production bridge intentionally reports not-connected instead of inventing data.

## Scope

A full-page read-only video detail view reached by a drill-down from the general Library.
The page shows title/channel/duration/watch status, thumbnail, summary, notes, and study
usage when the source supplies them. The mockup's right-hand chat panel stays out of
scope: no `Summarize`, `Find related`, ask input, or chat panel on the Library/detail
page. The top action row is ← All videos, Edit, Delete, Watch on YouTube; Edit opens a
popup with title and watch status only. Summary and My notes are edited inline via
pencil buttons at the right end of their card headers; the study card stays read-only.
Category and tags show a “Not wired yet” note and are excluded from saves. Delete remains
a disabled placeholder until its contract is added. Watch is live. Delete remains out
of scope. Production data is not faked.

## Delete contract (proposed)

A contract has been drafted at [`delete-contract.md`](./delete-contract.md) but is
not implemented. It proposes `video.delete` with `{ videoId }`, a success result
with `deleted`, an idempotent no-op for an already-missing video, cascade cleanup
for transcript chunks/connections/index rows, and studies left intact. It also
proposes confirmation, pending state, honest errors, and a return to the Library.
The decisions are pending review before any UI or bridge change.

## Architecture

- `src/video.html` + `src/main-video.ts` mount `VideoPageEntry`.
- `VideoPageEntry` reads the `video` id, chooses the dev-only dynamic sample when
  `?sample=library` is present, and otherwise loads through the production bridge.
- `VideoPage` owns the loading/not-connected/empty/error/success states and the back
  link to the Library.
- `VideoDetailView` is the read-only layout: dark teal canvas, white title, off-white
  cards, thumbnail, watch link, study pills.
- `video.get` is a typed bridge command. The production stub returns `not-connected`;
  the dev sample is dynamically imported only under `import.meta.env.DEV`.
- Library cards link to `/video.html?video=<id>`; sample Library links add
  `&sample=library`.

Files: `src/features/video/**`, `src/video.html`, `src/main-video.ts`,
`src/shared/bridge/protocol.ts`, `src/features/library/LibraryVideoCard.svelte`,
`src/features/library/LibraryPage.svelte`, `src/features/library/LibraryPage.test.ts`.

## Task List

### Task 1 — Detail page/contract

- [x] Add `VideoDetail`, `normalizeVideoDetail`, `video.get`, and a detail page/entry.
- [x] Add loading/not-connected/empty/error/success states; production stub returns
      not-connected.
- [x] Add the read-only layout, thumbnail, summary, notes, study usage, watch link, and
      back link.
- [x] Add the top action row in the mockup order: ← All videos, Edit, Delete,
      Watch on YouTube; Edit is wired, Delete is a disabled placeholder.

### Task 2 — Library drill-down and tests

- [x] Link cards to the detail page (with sample query in dev sample mode).
- [x] Add model/component/entry tests; 10 new UI tests.

### Task 4 — Edit dialog

- [x] Add `VideoEditDialog` with title/watch-status fields, dirty tracking,
      not-connected errors, and a typed `video.update` path. The popup no longer
      contains summary/notes fields; category/tags are shown as not wired and not saved.
- [x] Wire Edit in `VideoPage`; add tests for prefill, blank title, no-discard close,
      and not-connected save. 53/53 UI tests.

### Task 5 — Inline section editing

- [x] Add `EditableDetailSection` with a pencil button, textarea, Save/Cancel, and
      partial `video.update` saves for Summary and My notes. The component owns the
      `.detail-card` box, so it persists while editing.
- [x] Render pencil buttons at the right end of the Summary/My notes card headers;
      the study card has no edit control. Add component/page tests for prefill, save,
      cancel, read-only study behavior, and the same card element in view/edit.
      53/53 UI tests.

### Task 3 — Docs and verification

- [x] Update README/UI preview and the video design implementation record.
- [x] Run full verification and production-leakage/browser checks.

## Verification

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds,
  53/53 UI tests pass (33 Library + 20 detail/model/entry/action/edit/dialog/section).
- `npm test`: legacy suite 417/417 passes.
- Dev sample detail at 1440: title/channel/duration, thumbnail, summary/notes/study,
  Watch on YouTube, All videos back link, no chat panel/actions; 360 single column,
  no horizontal scroll.
- Action row at 1440: ← All videos, Edit, Delete, Watch on YouTube on one aligned line;
  Edit enabled with dialog, Delete disabled; summary/notes/study stacked; production video
  bundle has no sample detail text; built Library links carry no sample query.
- Edit popup: title/watch status prefill; no summary/notes fields; no discard prompt;
  category/tags not-wired note; not-connected save leaves the page unchanged.
- Inline sections: Summary/My notes pencils at the right end of card headers; textarea
  prefill; Save/Cancel; partial save; study card has no edit control; not-connected
  save leaves the old section visible; the same `.detail-card` element and box styles
  persist from view into edit (browser computed-style check).

## Open Questions

1. Real detail endpoint/summary/notes/study data ownership; map real records before
   relying on the sample.
2. Study link behavior and whether study navigation is part of the later phase.
3. Real Chrome unpacked load and presentation remain manual/unverified.