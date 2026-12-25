# Phase 8 — Unified Chat/Agent (next after Studies/Settings)

Status: next after Studies/Settings under the user-reordered working order. It is
a prerequisite for Save. The implementation spec still labels this Phase 8 (last),
but the user has moved it before Save because Save depends on the chat panel.
The older `tasks/phase_4` label is a working draft; use `tasks/ROADMAP.md` for the
current order.

## Why

The side panel is still a chat-only placeholder. The general Library and video detail are implemented and verified in Phases 2–3. The panel-to-Library button is recommended after Chat has a stable shell.

## Scope

- Replace the chat placeholder with a real chat conversation shell: message list, input, and loading/not-connected/error/empty states.
- Use the existing typed bridge contract. Do not show fake replies, fake transcripts, or fake streaming.
- Add component/model tests for the chat states and the bridge boundary.
- After Chat is stable, add a panel action that opens the full-page Library (`./library.html` or the appropriate URL).

## Out of scope for the first slice

- Real agent/backend integration unless a bridge/backend contract exists.
- Edit/Delete wiring and study navigation on the video detail page.
- Real Chrome unpacked load verification.
- Any fake production data.

## Task list

- [ ] Define the chat contract/state and the first conversation UI.
- [ ] Add honest loading/not-connected/error/empty states.
- [ ] Add tests; run `npm run verify:ui` and browser checks at 360/1440.
- [ ] After Chat is stable, add the panel-to-Library button.
- [ ] Update `tasks/NEXT.md` and the phase records.

## Files likely

`src/features/chat/**`, `src/shared/bridge/**`, `src/sidepanel.html`, `src/main.ts`, `tasks/phase_4/**`.

## Open questions

1. Chat history/source of truth: bridge-backed records vs local session state.
2. First slice: contract/state first, or a minimal message shell?
3. Panel-to-Library target: the full-page Library URL, with or without query state.