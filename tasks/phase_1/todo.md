# Phase 1 Tasks

- [x] Task 1 — Toolchain and configuration
  - Acceptance: install/check/lint/format/build/test:ui commands work on scaffold.
  - Verify: `npm install`, `npm run check`, `npm run lint`, `npm run format:check`, `npm run build`, `npm run test:ui`.
  - Files: `package.json`, `tsconfig.json`, `svelte.config.js`, `vite.config.ts`, `eslint.config.js`, `.prettierrc`.

- [x] Task 2 — App shell, navigation, and bridge stub
  - Acceptance: new side panel builds/renders; nav works; placeholders honest; bridge stub typed/not connected; no product behavior changes.
  - Verify: build, component/unit tests, manual browser load if available.
  - Preview: `tasks/ui-preview.md`; `npm run dev` at `http://127.0.0.1:5173/sidepanel.html`, or `npm run build && npm run preview` at `http://127.0.0.1:4173/sidepanel.html`.
  - Files: `src/sidepanel.html`, `src/main.ts`, `src/app/**`, `src/shared/bridge/**`, `src/app/styles/**`.

- [x] Task 3 — Tests for shell/bridge contract
  - Acceptance: bridge stub and app navigation/placeholder tests pass; no fake data.
  - Verify: `npm run test:ui`, then check/lint/build.
  - Files: `src/**/*.test.ts`, Vitest config if separate.

- [x] Task 4 — Manifest/build wiring and runbook
  - Acceptance: manifest points to `dist/sidepanel.html`; legacy remains at root; runbook documented.
  - Verify: build, inspect manifest/built HTML, load new shell in Chrome if possible.
  - Files: `manifest.json`, `specs/018-ui redesign/phase-1-runbook.md`.

## Verified — Tasks 1–4

- `npm run verify:ui`: `svelte-check` 0 errors/0 warnings, ESLint clean, Prettier clean, build succeeds, 6/6 UI tests pass.
- Built `dist/sidepanel.html` + hashed assets; loaded in a browser at 360×600. Library/Studies/Settings navigation switches correctly and marks the active view with `aria-current`.
- Dev preview: `http://127.0.0.1:5173/sidepanel.html` loads the new shell; HMR was verified by changing and reverting an accent token. Built preview: `http://127.0.0.1:4173/sidepanel.html` loads the build and navigates.
- `npm test`: existing vanilla suite 417/417 passes after Task 4 changes.
- Manifest: `side_panel.default_path` is `dist/sidepanel.html`; the built entry exists after build. `build-extension.sh` and `install.sh` were updated and run successfully. The runbook is at `specs/018-ui redesign/phase-1-runbook.md`.
- Legacy root `sidepanel.html` remains for manual comparison; the runbook documents the development-only manifest switch.
- Built HTML loaded via the preview server at `http://127.0.0.1:4173/sidepanel.html`; navigation and active states work.
- `npm audit --omit=dev`: 0 vulnerabilities. Full `npm audit` reports 3 high-severity dev-only advisories in the jsdom/parse5/ws test tooling; they are not in the production bundle.
- No Chrome/Chromium binary was available in this environment, so the unpacked extension load itself was not exercised; the built entry was verified through a local browser/preview server.

## Checkpoint — Phase 1 complete

- [x] Check/lint/format/build/UI tests pass.
- [x] New shell loads/navigates; placeholders honest.
- [x] Bridge stub typed and clearly not connected.
- [x] Legacy UI available as a development reference only.
- [x] Old test suite still passes (417/417).
- [x] Ledger/spec updated with Phase 1 results.