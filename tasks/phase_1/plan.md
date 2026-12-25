# Implementation Plan: Phase 1 — Environment/Skeleton

Source spec: `specs/018-ui redesign/implementation-spec.md` (Phase 1)
Companion conventions: `specs/018-ui redesign/frontend-conventions.md`

## Overview

Introduce the target frontend stack (TypeScript + Vite + Svelte) without changing product behavior. Deliver a loadable new side-panel shell, a typed bridge stub/normalized event model, build/test/lint/format tooling, and a clear development path back to the legacy UI for comparison. The old UI remains available as disposable reference material, not a compatibility path.

## Architecture Decisions

- **Build output:** Vite builds the new side panel to `dist/sidepanel.html` + hashed assets. Manifest points to the built new shell. The legacy `sidepanel.html` remains at the repo root for comparison; switching back is a documented development-only manifest change.
- **Scope:** no product behavior changes. The new shell shows an honest “not built yet” state for Library/Studies/Settings. The bridge is a typed stub with a clear not-connected result; no real background calls yet.
- **Stack:** TypeScript strict, Svelte 5, Vite, Vitest, Testing Library, svelte-check, ESLint, Prettier. Exact versions pinned by lockfile after install.
- **Data boundary:** UI does not import IndexedDB/repositories. The bridge owns the future command/event contract; current implementation is a stub.
- **Legacy:** no migration/compat layer. Old UI is reference only. Do not add backward-compat shims.

## Task List

### Task 1 — Toolchain and configuration
Add package scripts/dependencies, TypeScript, Svelte, Vite, Vitest, Testing Library, svelte-check, ESLint, and Prettier configs.

Acceptance:
- [ ] `npm install` succeeds and lockfile is created/updated.
- [ ] `npm run check` runs svelte-check/tsc without errors on the scaffold.
- [ ] `npm run lint` and `npm run format:check` run.
- [ ] `npm run build` produces a usable `dist/` side-panel entry.
- [ ] `npm run test:ui` runs Vitest.

Verification: run install, check, lint, format check, build, test:ui.

Files likely: `package.json`, `tsconfig.json`, `svelte.config.js`, `vite.config.ts`, `eslint.config.js`, `.prettierrc`, `.gitignore` adjustments.

### Task 2 — App shell, navigation, and bridge stub
Add the new side-panel entry, Svelte app, app frame, navigation, honest placeholders, design tokens/base styles, error boundary, and bridge stub with normalized event types.

Acceptance:
- [ ] New side-panel entry builds and renders without console errors.
- [ ] Navigation switches between Library/Studies/Settings placeholders; active state is correct.
- [ ] Placeholders are honest: no fake data, clear “not built yet” copy.
- [ ] Bridge stub exposes typed commands/events and reports “not connected” instead of pretending data exists.
- [ ] Design tokens/base styles exist; no remote fonts/code; accessible semantic structure and focus styles.
- [ ] No old UI behavior is changed.

Verification: build, unit/component tests, manual browser load if available; inspect DOM/accessibility/console.

Files likely: `src/sidepanel.html`, `src/main.ts`, `src/app/App.svelte`, `src/app/shell/*`, `src/shared/bridge/*`, `src/shared/model/events.ts`, `src/app/styles/*`.

### Task 3 — Tests for the shell/bridge contract
Add focused Vitest/Testing Library tests for the bridge stub and app navigation/placeholder behavior.

Acceptance:
- [ ] Bridge stub returns the expected not-connected result and exposes the event types/contract.
- [ ] App renders the active view and switches views via navigation.
- [ ] Placeholders do not fake data.
- [ ] Tests are behavior-focused and isolated.

Verification: `npm run test:ui`; re-run check/lint/build.

Files likely: `src/**/*.test.ts`, `vitest.config.ts` or Vite test config.

### Task 4 — Manifest/build wiring and runbook
Point the manifest at the built new side panel, keep legacy entry point available, and document build/run/legacy-switch steps.

Acceptance:
- [ ] Manifest `side_panel.default_path` points to `dist/sidepanel.html`.
- [ ] Build produces the referenced HTML/assets.
- [ ] Legacy `sidepanel.html` remains at root for reference.
- [ ] Runbook explains build, load, legacy switch, and what is intentionally not implemented yet.
- [ ] No stale docs claim the old UI is the default or a compatibility path.

Verification: build, inspect manifest/built HTML, load new shell in Chrome if possible; confirm no console errors.

Files likely: `manifest.json`, `specs/018-ui redesign/phase-1-runbook.md`.

### Checkpoint — Phase 1 complete
- [ ] Check, lint, format check, build, and UI tests pass.
- [ ] New shell loads and navigates; placeholders are honest.
- [ ] Bridge stub is typed and clearly not connected.
- [ ] Legacy UI remains available as a development reference only.
- [ ] Old test suite still passes (or any impact is documented).
- [ ] Ledger/spec updated with Phase 1 results.

## Risks and Mitigations

- **Extension build/CSP assumptions:** verify built HTML/assets and manifest path in a real browser; adjust Vite output/manifest if needed.
- **Svelte/Vitest tooling friction:** pin compatible versions and use the smallest testing setup that works; do not add a second framework.
- **Scope creep:** placeholders only; no Library/Save/Chat behavior in Phase 1.
- **Legacy access:** document the development-only switch; no in-app compatibility promise.

## Open Questions

None blocking Phase 1. Any tooling preference (e.g. ESLint/Prettier choices) can be corrected during Task 1 without changing product scope.