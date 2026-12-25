# Save flow contract — current video (proposed)

Status: deferred by user order. Studies/Settings come first; Save depends on the
chat panel, so this contract is parked until Chat/Agent exists. It remains the
target for the later Save slice.

## Goal

Rebuild the Save flow for the current YouTube video while preserving its steps and
outcomes. The new UI should make saving fast, clear, and reliable: show that the
video is savable, collect the required collection and optional fields, show AI
progress/preview where applicable, and never claim success when the bridge or a
required step is unavailable.

The current behavior is the source of truth for sequence and outcomes; the
container, layout, and visual style are free.

## Scope

In scope for this slice:

- Detect the current YouTube video and load its metadata for the form.
- Show a required collection selector and optional tags, notes, and AI guidance.
- Validate before submit, including a required collection and duplicate state.
- Show AI generation/progress where applicable, with a clear failure state.
- Preview/confirm before the final save, or an equivalent explicit review step.
- Save the entry and show a clear success state; return to the entry or Library.
- Handle already-saved, non-YouTube, invalid, no-transcript, AI-unavailable,
  generation-failure, duplicate, and partial-result states.

Out of scope for the first slice:

- Rewriting the backend/AI pipeline or adding a model.
- Bulk save, import/export, collections management, or study creation from Save.
- Changing what studies or collections mean.
- Preserving legacy DOM behavior or the old side-panel module structure.

## Current behavior inventory

From `design-brief/02-scope-matrix.md` and `design-brief/03-flows-and-ia.md`:

1. On a YouTube video page, the extension detects the current video and loads a
   save form with metadata (title/channel/thumbnail).
2. The user selects a required collection and optionally adds tags, notes, and AI
   guidance.
3. Saving triggers AI generation/progress feedback where applicable.
4. The user reviews/confirms and saves.
5. The app shows success, already-saved, non-YouTube, failure, no-transcript,
   AI-unavailable, and partial-result states.

The legacy flow also supports a “Create New Collection” choice, an “Update Video”
action when already saved, form-state restoration in `sessionStorage`, and a
preview modal with category/tag suggestions. The new flow should preserve the
useful outcomes, but can replace the legacy DOM/state mechanics.

## UX decisions

Proposed, to confirm before implementation:

- **Container:** a full-page Save route (`/save.html?video=<id>`) is the best fit
  for the new Library/Video full-page pattern; it is responsive at 360/1440 and
  keeps the form and preview readable. A side-panel Save tab remains a fallback if
  the extension action needs to stay inside the panel.
- **Entry point:** the extension action / a Save CTA on the current YouTube page
  opens the Save route with the current YouTube ID. The page should also accept a
  direct `?video=` link for debugging.
- **Already saved:** open the existing entry instead of creating a duplicate. The
  primary action should be “Open existing”/“Update” with the same explicit review
  gate; do not silently overwrite.
- **Duplicate:** if the backend reports a duplicate for a different reason, show
  the existing entry or a clear “Already saved” state; no silent create/update.
- **Collection creation:** if “Create new collection” is kept, it must persist
  through a collection command and refresh the selector before save; otherwise the
  first slice can require an existing collection. This is a decision to confirm.
- **AI guidance:** keep optional. It feeds the preview generation but is not a
  reason to block the save if AI is unavailable; the user should still be able to
  save without AI, with the limitation shown.
- **No transcript:** treat as a warning/blocked preview state depending on what
  the backend can save. The first slice should show a clear “no transcript” state
  rather than silently producing an empty summary.
- **Partial results:** a partial AI result must not be presented as a complete
  success. Show what was produced, what is missing, and whether the entry was
  actually persisted. If persistence is partial, do not navigate as if complete.
- **Close during generation:** the first slice should either cancel the generation
  and keep the draft (session-scoped) or close with a clear “not saved” state.
  Do not lose the form silently. Decide the draft lifetime explicitly.
- **Success destination:** open the saved video detail, with a short success notice
  and a clear “Back to Library” path. A Library success notice is also acceptable
  if the detail route is not ready.
- **Sample mode:** for review only, a dev sample can run the form and a local
  preview/save simulation. Production must use the bridge and show honest
  not-connected/backend errors. The sample must be visually labeled.

## Bridge/API contract

Add these commands to `BridgeCommand`:

- `collections.list` — returns available collections for the Save form.
- `video.preview` — generates/receives a save preview from metadata and user
  inputs, including AI output and validation/duplicate state.
- `video.save` — persists or updates the entry after preview/confirm.

Proposed DTOs (to align with the real backend):

```ts
type SaveCollection = {
  id: string;
  name: string;
};

type SavePreview = {
  metadata: {
    youtubeId: string;
    title: string;
    channelTitle: string;
    publishedAt?: string | null;
    durationSeconds?: number | null;
    thumbnailUrl?: string | null;
    transcript?: string | null;
  };
  userInputs: {
    collectionIds: string[];
    tags: string[];
    notes: string;
    naturalLanguage: string;
  };
  aiInsights: {
    summary: string;
    sections?: unknown[] | null;
    suggestedCategory?: string | null;
    generatedTags: string[];
    confidence?: number;
    processingStatus: 'pending' | 'complete' | 'partial' | 'failed';
  };
  validation: {
    valid: boolean;
    errors: string[];
    duplicate?: { videoId: string; title: string } | null;
    noTranscript?: boolean;
    aiUnavailable?: boolean;
  };
};

type SaveResult = {
  ok: true;
  video: { id: string; title: string; savedAt: string };
  created: boolean;
};
```

Requests:

```ts
{ videoId: string; collectionIds: string[]; tags: string[]; notes: string; naturalLanguage: string }
{ videoEntryId?: string; metadata: SavePreview['metadata']; collectionIds: string[]; tags: string[]; notes: string; aiInsights: SavePreview['aiInsights'] }
```

The existing `AppEvent` stream can drive progress: `started`, `stage`, `partial`,
`completed`, `failed`, `cancelled`. The UI should not infer progress from elapsed
time.

Errors:

- `INVALID_REQUEST` for missing/non-string/empty IDs or invalid collections.
- `REQUEST_FAILED` for backend failures or unknown errors.
- `BRIDGE_NOT_CONNECTED` when the bridge is not wired.
- `CANCELLED` when the user cancels generation/save.

For Save-specific conditions, either add a stable `SaveErrorCode`/error `code`
field or keep the bridge generic and translate the backend message in the API
wrapper. The UI must not parse raw bridge text as the only source of truth.
The API wrapper should return discriminated `not-connected` / `error` results,
with a typed preview/save result.

## Client flow

1. Save route loads the video metadata and collections.
2. Non-YouTube/missing video → explicit state, no form.
3. Load error/not-connected → explicit state with retry; do not show fake data.
4. Already saved/duplicate → open existing or show “Already saved”; do not submit
   a duplicate create.
5. Form state → required collection; optional tags/notes/AI guidance; validation
   feedback; submit.
6. Submit → preview/generation pending; progress stages if available; disable
   duplicate submits; allow cancel where the backend supports it.
7. AI unavailable/no transcript/partial → show the limitation and the available
   path; do not present incomplete output as success.
8. Preview/confirm → explicit review; confirm sends one `video.save`.
9. Success → close preview, navigate to the saved entry/detail, show a short
   success notice; no stale form.
10. Error/not-connected → stay on the form/preview, show the message, allow retry;
    no navigation and no fake success.

No optimistic create/update before persistence succeeds.

## Data effects

A successful save must:

- Create or update the video entry, metadata, transcript, AI insights/sections,
  and user-supplied collection/tag/notes fields according to the real backend
  contract.
- Add/remove collection membership for the selected collections; never delete a
  collection.
- Add/merge tag usage; do not duplicate tags.
- Generate/persist embeddings and derived search/index data only if the backend
  contract makes that atomic; otherwise the save must not report success until the
  entry is usable.
- Leave studies untouched unless an explicit, separate study action says otherwise.

If the backend cannot do the primary write and required side effects atomically,
it must support idempotent retry; a partial failure must not be reported as a
successful save and must not navigate.

## Tests

- API: preview success/not-connected/error/invalid; save success/not-connected/
  error/invalid; duplicate and partial-result handling where the backend exposes
  them.
- Sample/UI: form loads metadata; required collection blocks submit; tags/notes/
  AI guidance are optional and preserved; validation errors show.
- Progress: pending state disables duplicate submits; cancel/close behavior matches
  the decided draft policy; no duplicate save.
- AI unavailable/no transcript/partial: the UI shows the limitation and does not
  claim a complete success.
- Duplicate/already saved: opens existing or shows a clear state; no silent
  overwrite.
- Success: one save request, navigation to the entry/Library, short success notice,
  form cleared.
- Error: stays on the form/preview, shows the message, allows retry, does not
  navigate.
- Production bundle: no sample-only save behavior; production surfaces
  not-connected honestly.
- Responsive: 360 and 1440 checks; keyboard/screen-reader labels and focus for
  the form, preview, progress, and errors.

## Decisions to confirm

1. Full-page Save route vs side-panel Save tab.
2. Duplicate/already-saved behavior: open existing vs explicit update prompt.
3. Whether “Create new collection” is in the first slice.
4. Draft lifetime when the user closes during generation.
5. Success destination: saved detail vs Library.
6. How partial AI results and persistence are represented by the backend.
7. Whether the dev sample may perform a local preview-only save or must stay
   not-connected; the existing Delete sample uses a local preview, but Save is a
   data-changing action and should be labeled explicitly.