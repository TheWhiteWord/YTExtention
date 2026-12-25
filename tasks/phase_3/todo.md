# Phase 3 — Video Detail

Status: implemented and verified.

## Scope

- [x] Read-only full-page detail at `/video.html?video=<id>`.
- [x] Dev-only sample detail; production default not-connected, no fake data.
- [x] No chat panel or chat actions (`Summarize`, `Find related`, ask).
- [x] Library cards drill down to the detail; back returns to the Library.
- [ ] Real detail endpoint/data and study navigation remain open.
- [ ] Real Chrome unpacked load remains manual/unverified.

## Notes

- The page is separate from the chat-only side panel; no panel composition.
- The production `video.get` stub reports not-connected, not empty, not fake data.
- Production Library links carry no `sample=library` query; dev sample links do.

Files: `src/features/video/**`, `src/video.html`, `src/main-video.ts`,
`src/features/library/LibraryVideoCard.svelte`, `src/features/library/LibraryPage.svelte`,
`tasks/phase_3/plan.md`.

Verify: `npm run verify:ui` (42/42); `npm test` (417/417); built detail not-connected;
no sample detail in the production bundle; dev sample 1440/360 checks.