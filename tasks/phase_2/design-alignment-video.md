# Design Alignment — Library Video Detail (later view)

Status: design analysis complete; implementation completed in a separate Phase 3
(`tasks/phase_3`) after the general Library page.
Sources: `specs/018-ui redesign/mockups/Video.html`, `Video.png`, and the 018 design brief.
Flow: see `design-alignment-library-flow.md` — the side panel is chat-only; the Library is a separate full-page view; the page and panel are separate elements, reviewed side by side in the harness when possible.
Priority: the general Library list was implemented first. Video detail is now a
separate Phase 3 drill-down from a selected video, not the starting point.

## Scope decision

- Video detail is a later Library view, not the first implementation.
- The mockup is a full-page 1440×800 desktop layout. Treat that as the high-fidelity
  target for a later page, with a compact 360px reading variant or a full-page route.
- Keep the view read-only for now. Editing, deletion, and AI actions are not implemented
  unless their contracts are approved.
- The Library page itself has no AI actions. `Summarize`, `Find related`, and the ask
  input are chat-panel actions only. The right sidebar in the mockups is the chat panel;
  it is separate/out of scope and is not page content.
- The `Videos.html` mockup shows the Library page and chat panel together. Focus on the
  page; the panel is a separate review surface, not a page requirement.
- Separate-surface rule: the page and panel are separate elements. Review them separately
  at target widths, or side by side in the browser harness when possible (page left,
  panel right). There is no page+panel composition and no fake panel inside the page.
- Library is opened from a future chat-panel button, not as a standalone top-level entry
  or a panel-internal route.
- Close control: the full-page Library can be closed by closing the page/tab; the side
  panel remains. A page-internal Close is not required for this slice.
- The mockup’s play-icon thumbnail is a design stand-in. The real view should use the real
  thumbnail when the source provides one; use a placeholder only when it does not.
- Self-host Rubik 400/700 (Latin and Latin-ext) as WOFF2 with the SIL Open Font License;
  no remote fonts.

## Visual specification

### Layout

- Full-page canvas: 1440×800, flex row, background `#3f6668`, text `#ffffff`, Rubik 14px/1.4.
- Main column: flexes, `min-width: 0`, padding `22px 28px`, vertical gap `12px`.
- Sidebar: fixed `360px`, `flex: none`, padding `16px`, background `#d8ba7a`, text `#1d2f30`, vertical gap `12px`. This sidebar is the mockup’s chat panel, which is separate/out of scope; the page itself is a full-page view.
- Content is not capped by a narrow measure in the mockup; use a readable measure when adapting to smaller widths.

### Primary column

1. Top action row of pills: `← All videos`, `Edit`, `Delete`, `Watch on YouTube`.
2. Thumbnail area: 250px tall in the mockup, background `#a3bdb6`, 2px border `#1d2f30`, 8px radius, 4px 4px 0 `#2a4748` shadow, centered play glyph `▶` at 30px in `#171445`.
3. Title: `How transformers work`, 28px, no margin.
4. Tag row: `Machine learning`, `ai`, `attention`.
5. `Summary` card.
6. `My notes` card.
7. `Used in 1 study` row with a right-side `Attention, compared` pill.

### Cards

Card style shared by Summary, My notes, Used in Study, and the sidebar card:

- Background `#f3efe2`, text `#1d2f30`, 2px border `#1d2f30`, 8px radius, `4px 4px 0 #2a4748` shadow, padding `12px`.
- Card headings 18px; body 14px; paragraph top margin `4px`.
- The `Used in 1 study` row is a flex row with the label taking the available space and the study pill on the right.

### Pills and tags

Pill style:

- Background `#f3efe2`, text `#1d2f30`, 2px border `#1d2f30`, 99px radius, padding `4px 12px`, 700 weight, 13px.
- Active state in the list mockup uses `#dda596`; collection colors in the list mockup are `#a3bdb6`, `#dcc591`, and `#d5ab9e`.
- The video mockup does not show an active collection chip; keep the same pill language.

### Right sidebar (chat panel, out of scope)

The right sidebar is the chat panel, not part of the Library page. It is separate/out of
scope for this slice. It includes a library header/status area and chat controls:

- Top card: title `How transformers work`, subtitle `Viewing in library` (12px, 80% opacity), and a `Library` pill.
- Flexible spacer.
- Pills: `Summarize`, `Find related`.
- Input-like card: `Ask, type / for actions, or @ to add`.

The panel is separate from the page. Do not place chat actions on the page. A stand-in is not needed for the page review; if the harness needs a spacing reference, use the real chat-only side panel as a separate 360px surface.

### Spacing, type, color

- Column gap: 12px. Row gap: 10px. Card padding: 12px. Sidebar padding: 16px. Main padding: 22px 28px.
- Base: 14px/1.4. H2: 28px. H3: 18px. Pills: 13px/700. Metadata: 12px/80% opacity.
- Borders are 2px; cards use 8px radius; pills use 99px radius; shadow is `4px 4px 0 #2a4748`.
- Core colors: `#3f6668`, `#f3efe2`, `#1d2f30`, `#d8ba7a`, `#a3bdb6`, `#dda596`, `#dcc591`, `#d5ab9e`, `#171445`.

## States and adaptation

- Loading: use the existing accessible loading state; no fake video/content.
- Empty/no video: honest empty state with a next action; do not invent a video.
- Error: error state with a safe message and retry where useful.
- Partial: show only available fields and label the result partial; do not present incomplete content as complete.
- Thumbnail: real thumbnail when available; play/placeholder only when the source lacks one.
- Chat-panel actions are out of scope. Do not place `Summarize`, `Find related`, or the ask input on the Library page.
- Study usage: show `Used in 1 study` only from real data; if no study exists, use an empty/hidden state rather than inventing a count.
- Full-page 1440×800 first; then adapt to 900–1100 and 360px. The page is a full-page view; the chat panel is a separate 360px surface. At 360px, use the required single-column page behavior without horizontal scrolling; do not add a fake panel.

## Data and integration notes

- Reuse the Library video DTO for list/detail fields: id, YouTube ID, title, channel, thumbnail, published date, duration, watch status, collection IDs.
- Phase 3 adds a detail DTO and a `video.get` bridge command for summary, notes, and
  study usage; the production stub returns not-connected rather than inventing content.
- The list DTO and normalizer are in place; the detail DTO/normalizer and bridge command
  are also in place in Phase 3.

## Implementation record

- Phase 3 implementation: `/video.html` + `VideoPageEntry`, `VideoPage`,
  `VideoDetailView`, `normalizeVideoDetail`, `video.get`, the detail DTO/bridge, and the
  dev-only sample fixture. Library cards link to `/video.html?video=<id>` (with
  `&sample=library` in dev sample mode). The top action row is ← All videos, Edit,
  Delete, Watch on YouTube; Edit is now wired to a modal dialog with prefill for title,
  watch status, dirty tracking, no discard prompt for simple edits, and a typed
  `video.update` save. Summary/notes moved to inline pencil editing; the popup has
  no section fields. The section component owns the card box, so it persists in view
  and edit modes. Category and tags show a “Not wired yet” note and are excluded
  from the save; Delete is wired to the stub with confirmation, pending/errors,
  a local sample deletion with a four-second shared fit-width notice, and a Library return notice;
  a real delete endpoint remains open.
  Summary, notes, and study cards stack vertically. Production detail defaults to
  not-connected, the production bundle contains no sample detail text, and the
  full-page UI suite is 68/68 with the legacy suite at 417/417.
- Video detail is a separate Phase 3 drill-down, implemented after the general Library.
- Do not restore the old preview as the base; the two-entry model is the source of truth.

## Open questions

1. Full-page detail route/new tab vs side-panel-only detail view. Recommendation: a
   full-page detail route, reached by drill-down from the general Library list.
2. Chat-panel action scope is out of scope for the Library page. When the chat panel is
   built, define its contracts separately.
3. Detail data ownership: Phase 3 maps the dev sample and a typed `video.get`
   contract; production data/ownership still needs a real endpoint. Recommendation: map
   real records first, add a detail bridge command only where needed.
4. Study link behavior: Phase 3 renders study pills for the sample without navigation;
   real study links remain a later decision.
5. Library/page entry: a future chat-panel button opens the full-page Library URL. The
   page and panel are separate elements; there is no panel-internal Library route.
6. 360px page behavior: single column, no horizontal scrolling; the chat panel is a
   separate 360px surface. Real Chrome side-by-side remains manual/unverified.