# Next Session Handoff — 2026-12-25

Branch: `design/018-ui-redesign`
Working tree: clean
Latest feature commit: `a588f43` — refactor: refine studies cards and add search

## Where things stand

- **Phase 1 — toolchain/shell:** complete.
- **Phase 2 — general Library:** complete. Full-page Library, search, states, dev-only sample, production not-connected.
- **Phase 3 — video detail:** complete for read-only layout, library drill-down,
  Edit, and Delete wired to the stub. Delete uses a local preview in the design
  sample and shows the honest not-connected error in production; a real backend
  endpoint is still open.
- **Phase 7 — Studies list:** page built and verified as a read-only dev sample /
  production not-connected slice. The individual study viewer and Settings are next.
- **Phase 4/8 — Chat/Agent:** next after the individual viewer/Settings under the
  user-reordered working order; it is a prerequisite for Save. The side panel is
  still the chat-only placeholder.

Current verification:

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds,
  **84/84 UI tests** (35 Library + 29 detail/model/entry/action/edit/dialog/section/API + 2 notice + 15 studies + 1 Library nav).
- `npm test`: legacy suite **417/417** passes.
- Browser checks at 1440/360 pass for Library and Video Detail, including the action
  row and study chip. `/studies.html?sample=library` shows 3 study cards with titles
  above rectangular thumbnails, tags, channel details, and the search bar; it also
  shows the four-source count, the missing-source warning, and the sample Library
  back link. `/studies.html` shows the honest not-connected state. The popup was checked in
  the browser harness (title/watch only, no section fields); the inline Summary
  editor was checked for prefill, the not-connected save error, and
  cancel/back to the old value. Delete was checked in the sample by driving the
  dialog: it returned to the sample Library with 5 cards and the notice, and the
  notice disappeared after four seconds; the production not-connected path is
  covered by unit tests because the stub is not connected.

## Important caveats

- Production data is **not connected**. The built Library and Video pages show honest `not-connected` states; the dev samples are layout-only and absent from the production bundles.
- Edit is wired: the popup has title/watch status only; Summary and My notes are
  edited inline with pencil buttons at the right end of their card headers. The study
  card has no edit control. Category/tags are “Not wired yet” and excluded from saves.
  There is no discard prompt; saves use a partial `video.update` and the stub returns
  not-connected, so they show an honest error and leave the old value in place. The
  section component owns the `.detail-card` box, so it persists while editing.
- Delete is wired: `video.delete` + typed wrapper, a confirmation dialog, pending
  state, honest errors, and a return to the Library with a “Video deleted.” notice.
  Production surfaces the not-connected bridge error. The dev sample performs a
  local preview deletion, filters the card, and auto-dismisses the notice after
  four seconds. Studies are not deleted or modified, collections lose only the
  video membership, and inline edits survive a canceled delete. The notice is the
  shared fit-content `AutoDismissNotice`; delete uses the Watch on YouTube red
  `#dda596`. The contract is recorded
  in `tasks/phase_3/delete-contract.md`.
- Study navigation is not wired yet; the study chip is not a link.
- Real Chrome unpacked load is still unverified (no Chrome/Chromium binary in the environment).
- The side panel has no real chat/Agent implementation yet; it says “Chat is not built yet.”

## Roadmap / next work

Read `tasks/ROADMAP.md`. The user-reordered working order is:

1. **Library interactions/editing** — Delete is wired; remaining work is the real
   endpoint/data.
2. **Studies and Settings** — the Studies list page is built; next is the
   individual study viewer, then Settings slices from
   `phase_7/settings-contract.md`.
3. **Unified Chat/Agent** — after Studies/Settings; it is a prerequisite for Save.
4. **Save flow** — after Chat/Agent, because Save depends on the chat panel. The
   contract is drafted in `tasks/phase_6/save-contract.md`; implementation is not
   started.
5. Cutover/cleanup.

This supersedes the implementation-spec order (Studies/Settings Phase 7, Chat/Agent
Phase 8, Save Phase 6). Scope is unchanged; only the sequence is.

## Start tomorrow

1. Read `tasks/ROADMAP.md` and this handoff.
2. Continue **Studies**: build the individual study viewer from
   `phase_7/studies-contract.md`, then Settings slices from
   `phase_7/settings-contract.md`.
3. After Studies/Settings, build the Chat/Agent panel; Save stays parked until it
   exists.
4. Add tests and verify at 1440/360 with `npm run verify:ui`.
5. Do not start Save yet; it depends on the chat panel.

Useful commands:

```bash
cd /mnt/AI/Projects/Plugins/Chrome/YTExtention
npm run dev
npm run verify:ui
npm test
```