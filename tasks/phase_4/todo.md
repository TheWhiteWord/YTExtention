# Phase 8 — Chat/Agent (deferred)

Status: deferred; not the next slice. Per the 018 spec, unified Chat/Agent is Phase 8
after Studies/Settings. The side panel currently shows “Chat is not built yet.”

- [ ] Define chat contract/state and first conversation UI.
- [ ] Add honest loading/not-connected/error/empty states.
- [ ] Add tests; run `npm run verify:ui`; check 360/1440.
- [ ] After Chat is stable, add panel-to-Library button.
- [ ] Update handoff/phase records.

Notes:

- Side panel currently shows “Chat is not built yet.”
- No fake chat content or replies.
- Production data remains not-connected until a real bridge/backend exists.
- Real Chrome unpacked load remains unverified.

Files: `src/features/chat/**`, `src/shared/bridge/**`, `src/sidepanel.html`,
`src/main.ts`, `tasks/phase_4/**`, `tasks/NEXT.md`.