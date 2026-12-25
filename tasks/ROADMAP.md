# UI Roadmap — 018 redesign

Source: `specs/018-ui redesign/implementation-spec.md`, section 5.
Rule: one page at a time. A page is done when its real data path, required states,
keyboard/screen-reader behavior, and cleanup are verified.

## Target order — working order (user-reordered)

| Order | Work                         | Status                                                              |
| ----- | ---------------------------- | ------------------------------------------------------------------- |
| 1     | Environment/skeleton         | done                                                                |
| 2     | Minimal functional shell     | current shell exists; only Library/Video Detail are built           |
| 3     | Library list (read-only)     | done                                                                |
| 4     | Library detail (read-only)   | done                                                                |
| 5     | Library interactions/editing | **in progress:** Edit + Delete wired to the stub; real backend open |
| 6     | Studies and Settings         | next                                                                |
| 7     | Unified Chat/Agent           | next after Studies/Settings; prerequisite for Save                  |
| 8     | Save flow                    | deferred; depends on the chat panel                                 |
| 9     | Cutover/cleanup              | later                                                               |

This is a user-reordered working order. The implementation spec labels
Studies/Settings Phase 7, unified Chat/Agent Phase 8, and Save Phase 6; scope is
unchanged, but the sequence is not. Save is deferred because it depends on the
chat panel; do not start it before Chat/Agent exists.

## Phase 5 — Library interactions/editing (next)

- Edit is wired on `/video.html`: popup for title/watch status, inline pencil editing
  for Summary/My notes, and a read-only study card. Delete is wired to the stub:
  confirmation, pending/errors, a local sample deletion with a four-second
  shared `AutoDismissNotice` notice in fit-content width (delete uses the Watch on
  YouTube red `#dda596`), and a Library return; a real delete endpoint remains open.
- Edit core entry data, delete with confirmation/feedback, and handle unsaved changes.
- Preserve list/filter/selection behavior where applicable.
- This is the current real-data slice; the next working slice is Studies/Settings.

## Phase 6 — Save flow (deferred until Chat/Agent)

The current behavior inventory and proposed UX/bridge/data/test contract remain in
`phase_6/save-contract.md`. Deferred by user order: Save depends on the chat panel,
so it comes after Studies/Settings and Chat/Agent. The main open decisions are the
container (full page vs side panel), duplicate/already-saved behavior, draft
lifetime during generation, and success destination.

- Cover generation/progress/cancel, validation, duplicates, no-transcript, failure/partial,
  and close-during-generation.
- Remove old preview/save behavior only after the new path passes its matrix.

## Phase 7 — Studies and Settings (next)

Status: the Studies list and individual study reader are built and verified as
read-only dev samples / production not-connected slices. Settings is next.
Contracts: `phase_7/studies-contract.md`, `phase_7/settings-contract.md`; task plan:
`phase_7/plan.md`.

### Studies list and individual study

- Full-page Studies view/tab, distinct from Videos.
- Study cards with source thumbnails/count/version; empty/long/missing-source states.
- Study cards link to the individual reader.
- Full-page study reader: metadata, sources/videos, sanitised Markdown content,
  version display, back to the list, loading/error/empty states.
- Export/version behavior remains deferred until the backend contract supports it.
- Links from video-detail study pills to the individual route are still open.

### Settings

Settings are broad; split them instead of doing one giant pass:

1. Connection/provider/endpoint status and basic preferences.
2. Data import/export and stats.
3. Updates, troubleshooting, and advanced/settings controls.
4. Destructive actions with confirmations; clear AI-offline/invalid-endpoint states.

The legacy `SettingsTab`/background actions are reference material; the new UI still
needs bridge commands and a parity decision for every setting.

## Dependencies/notes

- Studies need a `studies.list`/`studies.get` bridge contract, a study DTO, and a full-page
  route; the study cards link to the reader, while the current study chip is a non-link.
- Settings need settings/provider/connection/import-export/stats commands and real
  backend parity; the current bridge is a not-connected stub.
- Production data is not connected; dev samples are layout-only. Real Chrome unpacked
  load remains unverified.

## Current caveat

The new UI has a full-page Library, Video Detail, Studies list, and individual
study reader; the side panel is still the chat-only placeholder. Settings is not
built in the new UI yet.
