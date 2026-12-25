# Settings — contract (proposed)

Status: proposed, after the Studies list/viewer under the user-reordered working
order. Settings are broad and should be sliced; this document defines the target
and the first slice, not a single giant pass.

## Goal

Give the new UI a real Settings area with honest connection/provider status,
preferences, data operations, stats, updates/troubleshooting, and safe destructive
actions. Production must not fake settings values or success; the current bridge is
a not-connected stub.

## Scope and slices

Do not treat Settings as one screen pass. Slice it:

1. **Connection/provider/endpoint status and basic preferences** — first slice.
   Show configured endpoint/provider/status, test connection where the backend
   supports it, and basic preferences the backend actually owns.
2. **Data import/export and stats** — formats, dry-run/confirmation, progress,
   partial/failed imports, export safety, and read-only/accurate stats.
3. **Updates, troubleshooting, and advanced controls** — update status/check,
   logs/diagnostics where available, advanced settings with parity decisions.
4. **Destructive actions with confirmations** — clear data/settings actions,
   AI-offline/invalid-endpoint states, and explicit undo/no-undo behavior.

Out of scope for the first slice: rewriting the backend/AI provider, changing
storage formats, or adding settings the real backend does not support.

## Current state

- `settings.get` is declared in `BridgeCommand`, but the bridge is a typed stub
  returning `BRIDGE_NOT_CONNECTED`.
- The side panel is still the chat-only placeholder; there is no new Settings page.
- The legacy `SettingsTab`/background actions are reference material. Every new
  setting needs a bridge command/backend parity decision; do not invent UI controls
  that only exist in the old DOM.

## UX

Proposed full-page Settings route (or a stable Settings tab in the side panel; the
container is not decided yet) with the same nav/canvas language:

- Header/nav: `Videos`, `Studies`, `Settings` (active).
- Sectioned layout, not a giant form: connection/provider, preferences, data,
  stats, updates/troubleshooting, advanced, destructive actions.
- Loading/not-connected/empty/error/partial states for each section; a broken
  section must not hide the rest.
- Connection/provider status: current endpoint/provider, connected/disconnected/
  invalid/offline, and a test action where supported. Show the result honestly.
- Preferences: only persisted backend settings; no fake toggles.
- Import/export: format, source/target, confirmation, progress, partial/failure,
  and a clear success/failure state. Export must not claim success until the file/
  result is available.
- Stats: only real data; label unavailable counts rather than zeros.
- Updates/troubleshooting: update status/check results; safe copy/diagnostics where
  supported.
- Destructive actions: explicit title/body/confirm/cancel, pending state, error
  handling, and no navigation/optimistic removal until success. State whether undo
  exists; do not imply it if it does not.
- AI-offline/invalid-endpoint states are distinct from a generic error.

## Bridge/API contract

Add/use commands as the backend supports them, at minimum:

- `settings.get` — current settings/connection status.
- `settings.update` — validated preference updates; one field/group at a time.
- `connection.test` — probe the configured endpoint/provider and return a typed
  result (connected/error/invalid/offline), not a boolean-only guess.
- Import/export/stats/update commands as later slices require.

The API wrappers should return discriminated `not-connected` / `error` results with
typed DTOs; keep bridge messages out of UI code. Destructive/import commands need
explicit idempotency/retry semantics where possible. Partial imports must not be
reported as full success.

## Data effects

- Settings writes must persist through the backend and be re-readable; optimistic
  UI changes are not success.
- Import must validate, report counts/partial failures, and not partially apply
  without a clear state. Export must produce a real artifact/result.
- Stats must reflect real records; missing data is “unavailable”, not invented.
- Destructive actions must not affect unrelated data; confirmations are the guard.

## Tests

- API/normalizer: settings success/not-connected/error/invalid; connection test
  connected/error/invalid/offline; update success/error/not-connected.
- UI: section states; connection status/test; preference save/retry; import/export
  progress/failure/partial; stats unavailable vs real; destructive confirm/cancel/
  pending/error; no duplicate submits.
- Production bundle: no fake settings/connection values or sample data; production
  defaults to not-connected.
- Responsive 360/1440; keyboard/screen-reader labels/focus; destructive controls
  are clearly named.

## Decisions to confirm

1. Settings page vs side-panel tab, and whether the first slice is connection/provider
   only or includes basic preferences.
2. Which settings the backend actually owns before exposing controls.
3. Import/export formats and whether dry-run/preview is required.
4. Stats granularity and unavailable-data wording.
5. Destructive action scope and undo policy.
6. Update/troubleshooting integration and whether the extension can check updates
   without a backend command.