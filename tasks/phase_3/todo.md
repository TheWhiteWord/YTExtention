# Phase 3 — Video Detail

Status: implemented and verified.

## Scope

- [x] Read-only full-page detail at `/video.html?video=<id>`.
- [x] Dev-only sample detail; production default not-connected, no fake data.
- [x] No chat panel or chat actions (`Summarize`, `Find related`, ask).
- [x] Library cards drill down to the detail; back returns to the Library.
- [x] Top action row in mockup order; Edit wired, Delete wired to the stub and
      enabled in the design sample for a local preview deletion.
- [x] Edit popup: title and watch status only; summary/notes removed from the popup.
- [x] Inline section editing: pencil buttons on Summary and My notes, save through a
      partial `video.update`, study card stays read-only. The `.detail-card` box is
      owned by the section component and persists in view and edit modes. Category/tags
      remain a “Not wired yet” note. The stub returns not-connected, so saves show an
      honest error instead of pretending they worked.
- [x] Delete contract approved and implemented: `video.delete` + typed wrapper,
      `DeleteVideoDialog`, confirmation/pending/errors, success return to the Library
      with a notice, local sample deletion, studies untouched, inline edits preserved on
      cancel, and a four-second shared notice. 68/68 UI tests.
- [ ] Real detail endpoint/data and a real delete backend also remain open.
- [ ] Study navigation remains open.
- [ ] Real Chrome unpacked load remains manual/unverified.

## Notes

- The page is separate from the chat-only side panel; no panel composition.
- The production `video.get` stub reports not-connected, not empty, not fake data.
- Production Library links carry no `sample=library` query; dev sample links do.

Files: `src/features/video/**`, `src/video.html`, `src/main-video.ts`,
`src/features/library/LibraryVideoCard.svelte`, `src/features/library/LibraryPage.svelte`,
`tasks/phase_3/plan.md`.

Verify: `npm run verify:ui` (68/68); `npm test` (417/417); action row at 1440 in
mockup order with Edit enabled and Delete enabled in the design sample; popup
prefill/dirty/not-connected with title/watch status only; no popup section fields;
inline Summary/My notes pencil and save behavior; card box persists in view and edit;
no discard prompt; category/tags not-wired note; summary/notes/study stacked; built
detail not-connected; delete confirmation/no-request-on-cancel/success return/not-connected
error/local sample delete and 4000 ms notice/inline-edit preservation; no sample detail in the production
bundle; dev sample 1440/360 checks.