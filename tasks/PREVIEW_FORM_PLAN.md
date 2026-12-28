# Preview form and session plan

Status: video full/targeted preview modals and a saved-entry host are implemented with manual fields, per-field regenerate/AI edit, bulk regenerate-all, stage/error/retry, and save/discard. Host wiring covers saved full saves, targeted regeneration/AI edit, full regenerate-all (summary first, then category/tags), targeted save patches, and dispatch from the video detail page. New-entry save and study support are still open.

Implemented so far: `src/features/preview/session.ts` plus `session.test.ts` (8 passing tests). It covers video full/targeted session creation, manual edits, targeted regeneration/AI edit success/failure, old-value retention on failure, full switching, multi-field pending state, preservation of field states outside a multi-field request, and save/discard. `VideoPreviewModal.svelte` plus `VideoPreviewModal.test.ts` (9 passing tests) provides full and targeted forms, manual fields, per-field regenerate/AI edit actions, bulk regenerate-all, inline stage/error states, retry, targeted save patches, and save/discard. `background.js` adds `previewRegenerateAIField`, `previewRegenerateAll`, and `previewAiEditField`; `src/features/video/api/video.ts` exposes `regenerateVideoFieldPreview`, `regenerateVideoAllPreview`, and `aiEditVideoFieldPreview`. The background suite has 25 passing tests, including proof that preview regeneration/AI edit never call `updateAIInsights`, that regenerate-all threads the new summary into category/tags, and that the AI-edit prompt stays transcript-free. `VideoPreviewHost.svelte` plus `VideoPreviewHost.test.ts` (4 passing tests) connects the modal to `updateVideoDetail`, `regenerateVideoFieldPreview`, `regenerateVideoAllPreview`, and `aiEditVideoFieldPreview`: a full saved save sends the whole draft, a targeted regeneration saves only `{ summary }`, a bulk regenerate-all updates all three fields and saves them, and an AI edit saves only the targeted field. `VideoPage.svelte`/`VideoDetailView.svelte` add a **Preview form** action and a `saved-full` host; `VideoPage.test.ts` covers opening the modal, editing the title, and saving through the video API.

Verification after this slice: **234/234 UI tests** across 44 files, **416/416 legacy tests**, svelte-check 0 errors with 5 initial-value warnings, ESLint/Prettier clean, build succeeds.

## Dev-only preview gallery

`/preview-gallery.html` is a development-only harness for the modal. It is mapped by the Vite dev middleware and is not a build input, so it is absent from `dist/`. It opens six cases: full saved ready, full saved partial bulk failure, targeted summary regeneration, targeted summary AI edit, new entry with no summary, and full saved save failure. The gallery lets you open each case, click through the actions, and see the resulting draft/errors. Browser checks at 1440x1000 confirmed the full form, bulk success (`3 changed fields`), partial failure (category error + old `Machine learning`), new-entry disabled Regenerate all, and save failure (error + open form).

Baseline before this plan: 203/203 UI tests across 41 files, 413/413 legacy tests, svelte-check 0/0, build succeeds.

## Goal

Replace the chat review block with a standalone modal preview form. The same preview host handles new entries and saved entries, with two shapes:

- **Full preview**: new entry save, or saved regenerate-all.
- **Targeted preview**: one section/field, for targeted regeneration or AI edit.

The preview owns iteration and Save/Discard. Chat and library dispatch actions into the same preview path.

## Locked decisions

- Popup is a modal/dialog overlay over the current view, for both chat and library.
- Full preview is used for:
  - new entry save;
  - saved regenerate-all.
- Targeted preview is used for one section/field:
  - targeted regeneration;
  - AI edit.
- Full preview includes the editable entry fields and iterative actions. Targeted preview shows only the targeted field/section and its iterative actions.
- Targeted regeneration shows manual edit and AI edit. Targeted AI edit shows manual edit and AI edit, but not regenerate.
- Full preview also has regenerate-all. Targeted preview does not.
- Chat can accumulate multiple targeted requests in one session. Full regenerate-all switches the session to full/whole-entry save. Library actions are one action per session.
- One Save/Discard per preview session. Save writes successful/dirty fields; full/new/regenerate-all saves the whole entry; a multi-field targeted session saves only those fields.
- Failed fields keep their previous value when one exists. They are blank only when there is no previous value (for example a new entry). Save can proceed with successful fields and a warning; the failed module keeps Retry. Manual editing a failed field clears that failure.
- Failed fields are not silently written as blank for saved entries.
- Regeneration is source-led for summary/study: transcript/sources + optional instruction. AI edit is the refinement path.
- Regeneration of tags/category uses summary/study content + current tags/category + advisory taxonomy. Existing categories/tags are preferred; a new one may be created only when there is no high-confidence existing match.
- Disable summary/study regeneration when there is no summary/content. A video with no transcript should disable summary/tags/category regeneration; AI edit may still work if current content exists.
- AI edit summary/study uses current content + instruction only for now. Keep a future context mode open for “source-checked” AI edit via chat tools.
- AI edit tags/category uses current values + advisory taxonomy + instruction only.
- Regenerate all reuses the new-entry generation pipeline. For a saved entry, skip transcript extraction when the transcript/sources are already available. One instruction applies to all fields. Order: summary/study first, then tags/category using the new summary/study.
- Loading stages belong in the preview and should come from pipeline events. Targeted previews show relevant stages only. Errors belong in the preview, with basic reasons and per-module Retry.
- Chat: explicit actions/tool calls for now. Natural language, chat tools, and a skill/workflow reference are later. Commands remain for library.
- If chat is navigated away from or closed, discard the session. Library follows the same discard behavior.
- No version for videos.
- Study history: reuse the legacy change-history behavior as much as practical. Do not rewrite the legacy study repository. Keep one study save path that increments version and appends one change-history entry. No snapshots/undo now.
- Temporary transcript/sources/IDs should not be rendered in the UI. Use a preview session/job that references existing content where possible, stores only the candidate/draft and session state, and is deleted on discard or promoted on Save. Do not create a fake library entry.

## Field/action matrix

Proposed; confirm Notes/AI edit if it should differ.

| Field | Manual | Regenerate | AI edit | Notes |
|---|---|---|---|---|
| Title | yes | no | no | Full preview only |
| Collection / watch status (video) | yes | no | no | Full preview only |
| Summary (video) | yes | yes | yes | Source-led regen; local AI edit |
| Study content (study) | yes | yes | yes | Source-led regen; local AI edit |
| Category | yes | yes | yes | Taxonomy advisory |
| Tags | yes | yes | yes | Taxonomy advisory |
| Notes (video) | yes | no | no? | Manual only |
| Sources (study) | read-only | no | no | Source list/context, not editable in v1 |

Regenerate-all applies to summary/study content, category, and tags. It does not apply to title, collection/watch status, or notes.

## Session model

A preview session should be the single owner of draft, dirty fields, results, errors, and stage state.

- `entryId`: null for a new entry; otherwise the real entry ID.
- `entryType`: video or study.
- `mode`: new-full, saved-full, or saved-targeted.
- `base`: the snapshot the session started from.
- `draft`: current editable fields.
- `dirtyFields`: fields changed in this session.
- `results`: per-field status/value/error for regeneration/AI edit.
- `stage`: current loading stage and optional progress.
- `requestedFields`: fields requested in a multi-target chat session.

Session rules:

- Chat multi-target: append targeted requests; keep successful results; keep per-field errors; full regenerate-all switches mode to full/whole-entry save.
- Library: one action per session.
- Save: full/new/regenerate-all writes the whole entry; targeted writes only dirty/successful fields. Failed fields retain old/blank per the rule above.
- Discard: close modal, discard draft/session, delete temporary context.
- Save failure: keep modal open with error; allow retry of Save. Discard closes.
- Escape/backdrop: discard (per current answer), unless a later decision adds a dirty-state confirm.

## Study history approach

Use the existing legacy path where possible:

- `StudyRepository.update` already increments `version` and appends `{ timestamp, operation, contentLength, videosAdded }`.
- The validator expects `version === changeHistory.length`.
- `changeHistory` is an audit/counter log, not full-content snapshots or undo. It does not store the content itself.
- Minimal rule: one study save function owns writes. Create => version 1 plus one create entry. Successful content-changing update => increment version and append one update/edit entry. No-op => no bump.
- The current Svelte study page only increments version locally and does not append history. It should not write through the legacy repository until the real study save path exists. When it does, use one save function, not scattered increments.
- If metadata-only saves should not bump, put that rule in the one save function. The legacy implementation currently bumps on updates; confirm whether title/category/tags count as content for versioning.
- Do not implement full snapshots/rollback/undo now. That is separate.

## Work breakdown

### Phase 0 — Contract and skeleton

- [ ] Create the shared preview component/controller and modal host.
- [ ] Define the field/action matrix and session state shape.
- [ ] Define the preview API/bridge operations needed:
  - non-persisting candidate regeneration for saved videos;
  - AI edit with explicit context mode (no context for now);
  - study content regeneration/AI edit when study support starts;
  - real study save/update with change history.
- [ ] Add tests for the session reducer/state transitions before UI wiring.

### Phase 1 — Video full preview (new entry)

- [ ] Full preview form: title, collection/watch status, summary, notes, category, tags.
- [ ] Manual edits, regenerate per field, AI edit per field, regenerate-all.
- [ ] Loading stages from pipeline events.
- [ ] Save creates a new entry; discard closes/deletes draft/temp context.
- [ ] Save/discard closes modal; save failure keeps it open.
- [ ] Tests: save payload, discard, regenerate-all order, per-field failures/retry.

### Phase 2 — Video targeted preview and saved entries

- [ ] Targeted preview for summary, category, or tags.
- [ ] Non-persisting candidate regeneration/AI edit for saved videos.
- [ ] Save writes only dirty/successful fields; failed field retains old value.
- [ ] Chat multi-target accumulation and full-regenerate-all switch.
- [ ] Library one-action session.
- [ ] Tests: no persistence before Save; targeted save patch; failed old value; retry; manual edit clears failure; full switch.

### Phase 3 — Integration and polish

- [ ] Chat trigger/tool boundary (explicit actions first).
- [ ] Library trigger and modal host.
- [ ] Loading/error/empty states; no source/transcript rendering.
- [ ] Keyboard/accessibility pass for modal and modules.
- [ ] Regression tests and manual browser checks.

### Phase 4 — Study support

- [ ] Study full/targeted preview with content, category, tags, sources read-only.
- [ ] Study content regeneration/AI edit backend.
- [ ] Real study save/update bridge command using legacy repository/history.
- [ ] Version/change-history invariant tests.
- [ ] Targeted study save writes only content/category/tags as applicable.
- [ ] Tests for version/history, failed fields, save/discard.

### Phase 5 — Docs/handoff

- [ ] Update `tasks/NEXT.md` with implementation status, file map, and verification counts.
- [ ] Record any legacy study-history decisions.
- [ ] Final full verification: svelte-check, ESLint/Prettier, UI tests, legacy tests, build.

## Backend/bridge gaps to resolve

Current gaps found:

- `regenerate-ai-field` persists immediately; `previewRegenerateAIField` / `preview-regenerate-ai-field` now provide a non-persisting candidate path for saved videos and is covered by a background test that asserts `updateAIInsights` is not called.
- `generate-ai-field` is non-persisting and supports summary/category/tags for videos, but it is context-based; it is not a no-context AI-edit path.
- There is no dedicated AI-edit command/mode yet.
- There is no study content regeneration/AI-edit path yet.
- The bridge declares `studies.list`/`studies.get`, but the current Svelte study save is local; a real study update/create bridge command is needed if studies are in scope.
- `VideoEditDialog` only regenerates category/tags; the preview form will need summary/study content too.

## Tests/verification

- Existing baseline: 203/203 UI, 413/413 legacy, svelte-check 0/0, build.
- Add:
  - session reducer tests: multi-target accumulation, full switch, save/discard, failed-field retention, retry, manual-edit-clears-failure.
  - preview UI tests: full/targeted shapes, action visibility, loading stages, errors, modal close behavior.
  - backend/API tests: candidate regeneration does not persist; Save persists the intended patch; regenerate-all order; AI-edit no-context prompt inputs; taxonomy advisory/new creation policy.
  - study tests: version/change-history invariant, create/update entries, targeted save patch, failed fields.
- Manual checks at desktop/mobile widths: chat and library triggers, modal layout, long content, failed module, retry, save/discard, no context leakage.

## Risks/open questions

- Major/minor version rule for studies: default “every successful content-changing save bumps minor”; confirm if regenerate-all/new entry should bump major.
- Whether title/category/tags-only study saves count as content changes for versioning.
- Whether Notes should support AI edit; proposed no.
- Full-preview Save with a failed required field: proposed allow with warning; confirm product rule.
- Chat target resolution when the requested entry is not in context: ask/confirm rather than guess.
- Temporary session persistence: in-memory for the modal is enough for the current discard-on-close behavior; add a transient store only if reload/long-job resilience is required.