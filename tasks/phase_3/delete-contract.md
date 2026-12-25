# Delete contract — video detail (implemented)

Status: implemented. Production uses the bridge; the design sample has a local
preview delete and a four-second Library notice.

## Goal

Wire **Delete** on `/video.html` so it removes the selected video from the library,
gives a clear confirmation and feedback, and never fakes a success when the bridge
is not connected.

## Scope

- Delete the current video entry from the library.
- Confirmation, pending state, success/error feedback, and return to the Library.
- Decide what happens to inline unsaved Summary/My notes edits.
- Delete must not delete studies, collections, settings, or anything else.

Out of scope for the first slice: bulk delete, undo, deleting studies/collections,
and changing the detail page layout.

## UX

- Delete is enabled when the detail is loaded. In production the bridge currently
  returns `not-connected`, so clicking Delete should show that honest error; it
  should not silently pretend the video was deleted.
- In dev sample mode, Delete is enabled and performs a local preview deletion: it
  removes the card from the sample Library and shows the notice without calling
  the bridge. This exists so the action can be reviewed. Production still uses the
  bridge.
- Clicking Delete opens a confirmation dialog using the existing dialog language:
  - Title: **Delete this video?**
  - Body: the video title, plus “This removes the video from your library. Any
    unsaved Summary/My notes changes will be discarded. Studies that use this
    video stay in your library.”
  - Actions: **Cancel** / **Delete video**.
- Cancel closes the dialog and makes no bridge request.
- Confirming sends one `video.delete` request. The button becomes busy
  (`Deleting…`) and disabled; the dialog stays open until the result arrives.
- Not-connected or backend error: keep the dialog open (or return to the page),
  show the bridge message, and allow retry/cancel. Do not navigate.
- Success: close the dialog and navigate to the Library. The Library shows a
  transient “Video deleted” notice for this specific video, built from the shared
  `AutoDismissNotice` component (text and colors as props; fit-content width).
  In sample mode the deleted card is filtered from the local sample preview and the
  notice disappears after four seconds. In production the list is re-fetched, so the
  absence must be real; if a notice is shown, it uses the same four-second lifetime.
- If an inline editor is open or dirty, the delete confirmation is the discard
  gate. Cancel leaves the editor and its text untouched. Confirm discards the
  edits as part of deleting the video.

## Bridge/API contract

Add `video.delete` to `BridgeCommand`.

Request:

```ts
{ videoId: string }
```

`videoId` must be a non-empty string. Do not trim opaque IDs; reject
whitespace-only values.

Success:

```ts
{ ok: true; videoId: string; deleted: boolean }
```

- `deleted: true` when the entry existed and was removed.
- `deleted: false` when the entry was already absent. Delete is idempotent; an
  already-missing video is still a successful no-op and the page may navigate.
  This is not a permission or backend failure.
- The response does not need to return the full library. The client navigates and
  re-fetches.

Errors:

- `INVALID_REQUEST` for a missing/non-string/empty `videoId`.
- `REQUEST_FAILED` for a backend failure or unknown error.
- `BRIDGE_NOT_CONNECTED` when the bridge is not wired.
- `CANCELLED` if the request is cancelled.

Add an API wrapper `deleteVideoDetail(videoId)` that returns the same result
shapes as `updateVideoDetail`: success with `videoId`, or a discriminated
`not-connected` / `error` result. Keep bridge messages out of UI code.

## Data effects

The video entry is the library record. Deleting it must:

- Remove the entry from the library list/collection membership.
- Remove transcript chunks keyed by the entry ID. The existing
  `VideoEntryRepository.delete` already does this.
- Remove knowledge connections where the video is source or target. The existing
  delete path already does this.
- Decrement tag/category usage. The existing delete path already does this.
- Remove any derived embeddings/search/index rows keyed by this video or YouTube
  ID. This cleanup must be explicit and tested; it is not enough to leave ghost
  rows that still surface in search.

If the backend cannot do the primary delete and cascades atomically, it must
support idempotent retry. A partial failure must not be reported as success and
must not navigate the UI.

### Studies

Studies must **not** be deleted, updated, or rewritten by a video delete.

Studies are independent artifacts: they store YouTube IDs, not internal video-entry
UUIDs. A study can reference a video that is no longer in the library, and the
study remains valid. If the deleted video was the only source, the study stays
visible; future Studies wiring may show the source as unavailable, but this slice
must not auto-delete or empty studies.

### Collections

Deleting the video removes it from collections. Do not delete collections. If a
collection becomes empty, it may remain empty; that is not a delete operation.

### Undo

No undo in the first slice. The confirmation dialog is the guard.

## Client flow

1. Detail is loaded in the success state; sample mode is not active.
2. Click Delete → confirmation opens.
3. Confirm → pending state, one request.
4. Success → close dialog, navigate to Library, show the deletion notice if built.
5. Failure/not-connected → keep the page/dialog, show the error, no navigation.
6. Cancel → close, no request.

No optimistic removal from the UI before a successful response.

## Tests

- API: success returns `videoId`; not-connected returns `not-connected`; backend
  error returns `error`; malformed ID returns `invalid-request`.
- Sample: Delete bypasses the bridge, removes the matching card from the sample
  Library, shows the notice, and hides it after 4000 ms.
- Page: Delete opens confirmation; Cancel makes no request; Confirm makes one
  production request (or the sample local deletion) with the correct `videoId`.
- Pending disables the Delete action and prevents double submits.
- Not-connected/backend error leaves the page unchanged and does not navigate.
- Success navigates to the Library and does not call any study/collection command.
- Unsaved inline edits are discarded only after the delete confirmation is
  confirmed; cancel preserves them.
- Missing video is a successful no-op (`deleted: false`); backend failure is an
  error.
- If a real backend exists: transcript chunks, knowledge connections, tag/category
  usage, and derived index rows are removed; the study record is untouched.

## Decisions to confirm

1. **Studies stay intact.** This is intentional from the existing study design;
   deleting a video is not a study deletion.
2. **Success returns to the Library** with a transient deletion notice. The design
   sample performs a local preview deletion and filters the card; production uses
   the bridge. The notice disappears after four seconds.
3. **Unsaved inline edits are discarded after confirming delete**, not before.
4. **Missing video is an idempotent success no-op**; only real backend failures
   are errors.
5. Delete is enabled in production and surfaces the not-connected bridge error
   rather than being disabled indefinitely.