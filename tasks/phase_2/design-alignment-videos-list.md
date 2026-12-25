# Design Alignment — General Library Videos List

Status: design alignment complete; the general Library page is implemented with the mock
palette, rectangular cards, and a working title/channel search. Collection chips/counts
and per-entry category pills are deferred until the collection metadata exists.
Sources: `specs/018-ui redesign/mockups/Videos.html`, `Videos.png`,
`design-alignment-library-flow.md`.

## Scope and composition

- This is the full-page general Library list. It is a separate document from the
  chat-only side panel; there is no fake chat panel inside it and no Library navigation
  inside the panel.
- The page has its own header/nav, a list region, and state panels. It has no chat
  actions.
- The side panel is separate. It can be reviewed beside the page in the browser harness
  (page left, 360px panel right) or separately at target widths. Real Chrome
  side-by-side is manual/unverified.
- The general list is the first Library view. Video detail is a later drill-down.
- No fake production data: the production default is not-connected. The dev-only sample
  is labeled and is not in the production bundle.

## Page specification

### Layout

- Full-page canvas `#3f6668`, with `#f3efe2` cards/search and white page text.
  The page is not constrained by the side panel width.
- Header: “My shelf” (or the agreed shelf name), 28px, with a nav row of `Videos`
  (active), `Studies`, and `Settings`.
- The list region starts below the header and uses the full page width. At 360px it is a
  single column; at 1440 it is a 3-column grid.
- There is no separate “Videos” section heading; the nav carries the active section.
  A search bar is present above the grid in list states. Collection chips and sorting
  are not implemented yet.

### Header and navigation

- Heading: `My shelf`, 28px, no margin.
- Navigation pills: `Videos` (active), `Studies`, `Settings`. Studies/Settings are
  disabled/not built in this slice.
- Pill style from the design: background `#f3efe2`, text `#1d2f30`, 2px border, 99px
  radius, padding `8px 14px`, 700 weight, 13px. The active `Videos` pill uses
  `#dda596`; the page/header text is `#ffffff` on `#3f6668`.

### Collection chips and search

- Search is implemented now: a real labeled search input above the grid, placeholder
  `Search by words or meaning`, filtering title/channel client-side. No results shows a
  clear-search action.
- Design reference for the deferred collection chips: `All collections`,
  `Machine learning 24`, `Cooking 11`, `Design 9`, `+ New`.
- Collection chips/counts are not implemented yet. Do not invent counts or make them
  look functional until the collection metadata/count contract exists.

### Video grid

- Grid: 3 columns at full width, 2 columns around 1000px, 1 column at 360px; gap 18px.
- Card: `#f3efe2` surface, 2px border, 8px radius, `4px 4px 0 #2a4748` shadow,
  12px padding, 12px gap. Thumbnail height is 118px and is inset by the card border
  plus padding, leaving the card background visible as a frame around it. With real
  thumbnails and a neutral placeholder otherwise, the thumbnail is not full-bleed.
  The mock uses 118px and 12px card padding; at the current 1200px content width the
  card is 388×241, while the mock’s 329×219.8 card sits in its 1080px main column
  beside a 360px panel.
- Title is 14px/700; the card/title color is `#1d2f30`, matching the mock’s `.c`
  color. Channel and metadata are 12px at 80% opacity, matching the mock’s `<b>`/`.m`
  text. The mock’s per-category thumbnail colors and category pills are deferred with
  the collection metadata; the sample currently uses one thumbnail color and also shows
  channel/status.
- No fake videos in production. The dev-only sample is clearly labeled.

### States

- Loading: accessible loading state; no fake grid.
- Not-connected: honest not-connected state with retry; the production default.
- Empty: honest empty state with next guidance; no fake rows.
- Error: safe message and retry where useful.
- Partial: show only available data and label it partial; do not present incomplete data
  as complete.
- Search no-results: distinct from empty, with a clear-search action; do not render a
  fake grid.
- Success: real list data from the DTO/state path. The dev-only sample is separate and
  labeled.

## Side panel

The side panel is chat-only and separate. It has no Library nav and is not a composition
required by the page. Review it at 360px or beside the page in the browser harness. Do
not place chat actions, a chat stand-in, or Library navigation inside the page.

## Data and integration notes

- Reuse the Library list DTO and normalizer: items, total, video fields, collection IDs,
  watch status. The production bridge stub returns not-connected.
- Search filters title/channel client-side; collection metadata/counts and per-entry
  category labels are deferred. The production bridge stub returns not-connected.
- The page entry is the full-page Library URL; closing it leaves the side panel open. A
  future panel button opens this full-page view.
- Video detail needs a separate detail DTO/bridge command; not part of this slice.

## Open questions

1. 360px adaptation: single column and no horizontal scroll is the current behavior; a
   real Chrome check remains manual.
2. Collection chips/counts and per-entry category pills: add the collection metadata
   contract, then wire them; search is already implemented as a client-side filter.
3. Panel-to-page button: when the Chat shell is stable, add a button that opens
   `/library.html`; it is not wired yet.
4. Real side-by-side presentation: the harness can render both documents side by side;
   Chrome’s actual side-panel/tab arrangement remains manual.