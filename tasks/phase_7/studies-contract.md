# Studies list and study viewer — contract

Status: the Studies list and individual study reader are built and verified as
read-only dev samples / production not-connected slices. Settings is next.

## Goal

Add a distinct full-page Studies area and an individual study reader, driven by a
real study DTO/bridge path when available. The dev sample lets the layout and
states be reviewed. Production must show honest not-connected/error states and
must not invent studies, sources, or content.

The Studies area is distinct from Videos: a study is something made from several
videos, can cross collections, and remains valid even if a source video is later
deleted.

## Scope

In scope for the first slice:

- Full-page Studies list with a header/nav: `Videos` (link), `Studies` (active),
  `Settings` (link).
- Study cards showing title, rectangular source thumbnails, tags, source channel
  names, version/update, and a clear empty/long/missing-source state.
- A study search bar filtering by title, tags, source titles, and channel names,
  with no-results/clear-search.
- Full-page study reader: metadata, source videos, content, version
  display, back to the Studies list, and loading/error/empty states.
- Source videos render as compact cards with thumbnail, title, collection tag, and
  duration, wrapping to a new row when they do not fit.
- Study cards link to the individual route (sample query in dev).
- Safe Markdown rendering with `marked` + DOMPurify; export/version history remain
  deferred until the backend contract supports them.
- Links from video-detail study pills to the individual study route (with the dev
  sample query in sample mode).
- Search/filter only if the data/backend supports it; otherwise a clear “not
  available” rather than client-side invention.

Out of scope for the first slice:

- Creating/editing studies, deleting studies, or merging studies.
- Chat/Agent-driven study creation.
- Full markdown rendering/export/version history unless the backend provides a
  safe, tested representation. The reader now renders content with a sanitised
  Markdown renderer; export/version actions remain explicit "not wired yet" until
  the bridge/backend contract exists.
- Settings functionality (separate slice).

## Current state

- `studies.list` is declared in `BridgeCommand`, but the production bridge is
  still a not-connected stub. The new UI has the list/detail DTO, normalizer,
  API wrappers, sample fixtures, `/studies.html`, and `/study.html`.
- Video detail renders “Used in N studies” and study pills; the pills are not
  links yet. A study can reference YouTube IDs independent of video-entry UUIDs.
- The legacy `StudyRepository` stores studies in IndexedDB with `studyId`, title,
  content, source YouTube IDs, category/tags, created/last-modified dates, version,
  change history, and optional embedding data. The UI DTO should expose only
  user-facing fields.

## UX

Proposed:

- **Studies list** at `/studies.html` (dev: `?sample=library`), with the same
  canvas/card language as the Library/Video pages.
- List grid: 3 columns at full width, 2 around 1000px, 1 at 360px; gap 18px; card
  `#f3efe2`, 2px border, 8px radius, offset shadow, 12px padding. Study card shows
  title, “Study from N videos”, source thumbnails/count, and version/updated.
- Empty: honest “No studies yet” with next guidance; no fake cards.
- Long list: scroll/page per backend; do not fake pagination.
- Missing source: a source YouTube ID that cannot be resolved shows “Source
  unavailable” and does not break the study; the study remains readable.
- Individual study at `/study.html?study=<id>` (dev sample included), with a back
  link to `/studies.html`, metadata, source videos (links when resolvable), content,
  and version/updated. Loading/error/empty states are explicit.
- The study content must be rendered safely: plain text/paragraphs or a sanitised
  renderer; no raw HTML injection from study content.

## Bridge/API contract

Add/use:

- `studies.list` — request `{}`; success `{ items: readonly StudySummary[]; total:
number }`.
- `studies.get` — request `{ studyId: string }`; success `{ study: StudyDetail }`.

Proposed DTOs:

```ts
type StudySource = {
  youtubeId: string;
  title?: string | null;
  thumbnailUrl?: string | null;
  channelName?: string | null;
  durationSeconds?: number | null;
  watchStatus?: 'unwatched' | 'watching' | 'watched' | 'unknown';
  collectionIds?: readonly string[];
};

type StudySummary = {
  id: string;
  title: string;
  sourceVideoIds: readonly string[];
  sources: readonly StudySource[];
  sourceCount: number;
  tags: readonly string[];
  createdAt: string | null;
  updatedAt: string | null;
  version: number;
};

type StudyDetail = StudySummary & {
  content: string;
  category: string | null;
  tags: readonly string[];
};
```

`studyId` must be a non-empty string; do not trim opaque IDs; reject whitespace-only
values. If the backend returns source metadata, use it; if not, the UI may show
source IDs/count and resolve sources through the video bridge where appropriate.
Missing sources must not make the study unreadable.

Errors:

- `INVALID_REQUEST` for a missing/non-string/empty `studyId`.
- `REQUEST_FAILED` for backend failures/unknown errors.
- `BRIDGE_NOT_CONNECTED` when the bridge is not wired.
- `CANCELLED` if cancelled.

The API wrapper should return discriminated `not-connected` / `error` results, with
typed DTOs; keep bridge messages out of UI code.

## Client flow

1. Studies page loads through the production bridge or dev sample.
2. Loading/not-connected/empty/error states are explicit.
3. List renders study cards; missing sources are labeled.
4. Click a study → individual route with loading; success renders metadata/sources/
   content/version; error/empty states.
5. Back returns to the list, preserving the list state as practical.
6. Video-detail study pills link to `/study.html?study=<id>` (sample query in dev).
7. No optimistic writes or fake success states.

## Data effects

The first slice is read-only. A study list/viewer must not modify studies, videos,
collections, or settings. If a source video is deleted, the study remains; missing
source metadata is shown as unavailable, not as an empty study. Study content and
source IDs must not be rewritten by the UI.

## Tests

- API/normalizer: list/detail success; not-connected; backend error; invalid ID;
  missing source metadata; empty list; duplicate/invalid shape.
- Sample: 3+ studies with multiple sources, one missing source, one empty-content
  or short-content case; cards show count/version; links use the sample query.
- Individual: `/study.html` loading/not-connected/error/empty/success; back to
  list; metadata, source cards with collection/duration, missing-source labels,
  tags, safe Markdown rendering, and sample entry/routing.
- Markdown: headings/lists render, raw HTML is stripped, and external links open
  safely.
- Video detail: study pills are links in sample mode and production links use the
  real route when data exists. (Open: pill wiring is not in this slice.)
- Production bundle: no sample-only studies/content; production defaults to
  not-connected.
- Responsive 360/1440; keyboard/screen-reader labels, focus, and no horizontal
  scroll.

## Decisions

1. Individual viewer included — implemented as a read-only route.
2. Source metadata comes from the study DTO; missing sources are labeled. Video
   resolution is not needed for this slice.
3. Sanitised Markdown rendering is implemented (`marked` + DOMPurify).
4. Export/version history remain deferred; the reader displays version and a
   read-only footer.
5. Settings slice order: connection/provider first, then import/export/stats,
   updates/troubleshooting, destructive actions.
