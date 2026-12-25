# Phase 3 — Video Detail

Status: implemented and verified.

## Scope

- [x] Read-only full-page detail at `/video.html?video=<id>`.
- [x] Dev-only sample detail; production default not-connected, no fake data.
- [x] No chat panel or chat actions (`Summarize`, `Find related`, ask).
- [x] Library cards drill down to the detail; back returns to the Library.
- [x] Top action row in mockup order; Edit wired, Delete remains a disabled placeholder.
- [x] Edit wired: modal opens, prefills title, watch status, summary, and notes;
      dirty guard; no discard prompt for simple edits; save through the typed
      `video.update` command. Category and tags show “Not wired yet” and are excluded
      from the save. The stub still returns not-connected, so a save in
      production/dev-without-bridge shows an error instead of pretending it worked.
- [ ] Delete wiring remains open; real detail endpoint/data also remain open.
- [ ] Study navigation remains open.
- [ ] Real Chrome unpacked load remains manual/unverified.

## Notes

- The page is separate from the chat-only side panel; no panel composition.
- The production `video.get` stub reports not-connected, not empty, not fake data.
- Production Library links carry no `sample=library` query; dev sample links do.

Files: `src/features/video/**`, `src/video.html`, `src/main-video.ts`,
`src/features/library/LibraryVideoCard.svelte`, `src/features/library/LibraryPage.svelte`,
`tasks/phase_3/plan.md`.

Verify: `npm run verify:ui` (49/49); `npm test` (417/417); action row at 1440 in
mockup order with Edit enabled and Delete disabled; edit dialog prefill/dirty/
not-connected and summary/notes payload behavior; no discard prompt; category/tags
not-wired note; summary/notes/study stacked; built detail not-connected; no sample
detail in the production bundle; dev sample 1440/360 checks.