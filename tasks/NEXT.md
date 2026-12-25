# Next Session Handoff — 2026-12-25

Branch: `design/018-ui-redesign`
Working tree: clean
Latest feature commit: `7c23f8f` — fix: right-align study chip and remove Video eyebrow

## Where things stand

- **Phase 1 — toolchain/shell:** complete. Build, check, lint, format, tests, manifest wiring.
- **Phase 2 — general Library:** complete. Full-page Library, search, states, dev-only sample, production not-connected.
- **Phase 3 — read-only video detail:** complete. `/video.html`, detail DTO/bridge, dev-only sample, library drill-down, action row, stacked summary/notes, right-aligned study chip.
- **Phase 4 — Chat/Agent:** not started. The side panel is still the chat-only placeholder.

Current verification:

- `npm run verify:ui`: svelte-check 0/0, ESLint clean, Prettier clean, build succeeds, **43/43 UI tests** (33 Library + 10 detail/model/entry/action).
- `npm test`: legacy suite **417/417** passes.
- Browser checks at 1440/360 pass for Library and Video Detail, including the action row and study chip.

## Important caveats

- Production data is **not connected**. The built Library and Video pages show honest `not-connected` states; the dev samples are layout-only and absent from the production bundles.
- Edit/Delete on the detail page are disabled placeholders until their contracts are wired.
- Study navigation is not wired yet.
- Real Chrome unpacked load is still unverified (no Chrome/Chromium binary in the environment).
- The side panel has no real chat/Agent implementation yet; it says “Chat is not built yet.”

## Next task

**Phase 4 — Chat/Agent for the side panel**, then the panel’s Open Library button.

The side panel is the remaining placeholder. The recommended order is Chat first, because the panel-to-Library button is a small addition once Chat has a stable shell.

Start with a narrow slice:

1. Define the chat contract/state and the first conversation UI: message list, input, and honest loading/not-connected/error states.
2. Use the existing typed bridge; do not invent fake replies or fake transcripts.
3. Add component/model tests and verify at 360/1440.
4. After Chat is stable, add the panel button that opens the full-page Library.

Do not start by wiring Edit/Delete, real backend endpoints, or study navigation; those are separate slices.

## Start tomorrow

1. Read `tasks/phase_4/plan.md` and this handoff.
2. Inspect `src/features/chat/SidePanel.svelte` and `src/shared/bridge/protocol.ts`.
3. Create/choose the first Chat slice before writing UI; decide whether the first step is contract/state or a minimal message shell.
4. Run `npm run verify:ui` after each slice; use `http://127.0.0.1:5173/sidepanel.html` for dev and `http://127.0.0.1:4173/sidepanel.html` for the built preview.

Useful commands:

```bash
cd /mnt/AI/Projects/Plugins/Chrome/YTExtention
npm run dev
npm run verify:ui
npm test
```