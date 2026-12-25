# Next Session Handoff — 2026-12-25

Branch: `design/018-ui-redesign`
Working tree: clean
Latest feature commit: `7c23f8f` — fix: right-align study chip and remove Video eyebrow

## Where things stand

- **Phase 1 — toolchain/shell:** complete.
- **Phase 2 — general Library:** complete. Full-page Library, search, states, dev-only sample, production not-connected.
- **Phase 3 — read-only video detail:** complete. `/video.html`, detail DTO/bridge, dev-only sample, library drill-down, action row, stacked summary/notes, right-aligned study chip.
- **Phase 4 — Chat/Agent:** deferred. Per the 018 spec it is Phase 8 (last), after Studies/Settings. The side panel is still the chat-only placeholder.

Current verification:

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds, **43/43 UI tests** (33 Library + 10 detail/model/entry/action).
- `npm test`: legacy suite **417/417** passes.
- Browser checks at 1440/360 pass for Library and Video Detail, including the action row and study chip.

## Important caveats

- Production data is **not connected**. The built Library and Video pages show honest `not-connected` states; the dev samples are layout-only and absent from the production bundles.
- Edit/Delete on the detail page are disabled placeholders until their contracts are wired.
- Study navigation is not wired yet; the study chip is not a link.
- Real Chrome unpacked load is still unverified (no Chrome/Chromium binary in the environment).
- The side panel has no real chat/Agent implementation yet; it says “Chat is not built yet.”

## Roadmap / next work

Read `tasks/ROADMAP.md`. The implementation spec order is:

1. **Library interactions/editing** — next. Wire Edit/Delete, persistence, confirmation, unsaved changes.
2. **Save flow** — after Library editing.
3. **Studies and Settings** — after Save. Studies list + individual study viewer, then Settings slices.
4. **Unified Chat/Agent** — last (spec Phase 8), after an IA decision.
5. Cutover/cleanup.

The earlier note that Chat/Agent should be next was based on the Phase 2 “later” note and
is superseded by the 018 implementation spec, which puts Studies/Settings at Phase 7 and
Chat/Agent at Phase 8.

## Start tomorrow

1. Read `tasks/ROADMAP.md` and this handoff.
2. Start with **Library editing**: inspect the detail action row, decide Edit/Delete contracts,
   and implement a narrow first slice (probably Edit first, then Delete with confirmation).
3. Add tests and verify at 1440/360 with `npm run verify:ui`.
4. Do not start Studies/Settings or Chat/Agent yet; they are later in the spec.

Useful commands:

```bash
cd /mnt/AI/Projects/Plugins/Chrome/YTExtention
npm run dev
npm run verify:ui
npm test
```