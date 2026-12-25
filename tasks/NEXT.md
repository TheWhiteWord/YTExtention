# Next Session Handoff — 2026-12-25

Branch: `design/018-ui-redesign`
Working tree: clean
Latest feature commit: `cbdc22d` — fix: keep the section card box while editing

## Where things stand

- **Phase 1 — toolchain/shell:** complete.
- **Phase 2 — general Library:** complete. Full-page Library, search, states, dev-only sample, production not-connected.
- **Phase 3 — video detail:** complete for read-only layout, library drill-down, and
  Edit. Delete remains a disabled placeholder pending its contract.
- **Phase 4 — Chat/Agent:** deferred. Per the 018 spec it is Phase 8 (last), after Studies/Settings. The side panel is still the chat-only placeholder.

Current verification:

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds, **53/53 UI tests** (33 Library + 20 detail/model/entry/action/edit/dialog/section).
- `npm test`: legacy suite **417/417** passes.
- Browser checks at 1440/360 pass for Library and Video Detail, including the action row and study chip. The popup was checked in the browser harness (title/watch only, no section fields); the inline Summary editor was checked for prefill, the not-connected save error, and cancel/back to the old value.

## Important caveats

- Production data is **not connected**. The built Library and Video pages show honest `not-connected` states; the dev samples are layout-only and absent from the production bundles.
- Edit is wired: the popup has title/watch status only; Summary and My notes are
  edited inline with pencil buttons at the right end of their card headers. The study
  card has no edit control. Category/tags are “Not wired yet” and excluded from saves.
  There is no discard prompt; saves use a partial `video.update` and the stub returns
  not-connected, so they show an honest error and leave the old value in place. The
  section component owns the `.detail-card` box, so it persists while editing.
- Delete remains a disabled placeholder; a contract has been drafted at
  `tasks/phase_3/delete-contract.md` and is awaiting review.
- Study navigation is not wired yet; the study chip is not a link.
- Real Chrome unpacked load is still unverified (no Chrome/Chromium binary in the environment).
- The side panel has no real chat/Agent implementation yet; it says “Chat is not built yet.”

## Roadmap / next work

Read `tasks/ROADMAP.md`. The implementation spec order is:

1. **Library interactions/editing** — Delete is the remaining detail-page edit action.
   Wire Delete with confirmation/feedback, persistence, and unsaved changes.
2. **Save flow** — after Library editing.
3. **Studies and Settings** — after Save. Studies list + individual study viewer, then Settings slices.
4. **Unified Chat/Agent** — last (spec Phase 8), after an IA decision.
5. Cutover/cleanup.

The earlier note that Chat/Agent should be next was based on the Phase 2 “later” note and
is superseded by the 018 implementation spec, which puts Studies/Settings at Phase 7 and
Chat/Agent at Phase 8.

## Start tomorrow

1. Read `tasks/ROADMAP.md` and this handoff.
2. Start with **Delete**: read `tasks/phase_3/delete-contract.md`, review its five
   decisions, then implement a narrow first slice (confirmation, feedback,
   return to the Library, honest not-connected error).
3. Add tests and verify at 1440/360 with `npm run verify:ui`.
4. Do not start Studies/Settings or Chat/Agent yet; they are later in the spec.

Useful commands:

```bash
cd /mnt/AI/Projects/Plugins/Chrome/YTExtention
npm run dev
npm run verify:ui
npm test
```