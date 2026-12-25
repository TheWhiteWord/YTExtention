# Library Flow and Composition Rules

Status: confirmed by the user and implemented for the two-entry shell.
Applies to the Library page and every Library view.

## Confirmed model

1. The side panel is chat-only, about 360px, and opens with the extension. It has no
   Library navigation and no Library content.
2. The Library is a separate full-page view. It has its own header/nav and list content.
   It does not contain a fake chat panel.
3. Later, a button in the chat panel can open the full-page Library. That button is not
   wired yet.
4. The Library page can be closed by closing the page/tab; the side panel remains. The
   page is a separate document, not a pane embedded in the panel.
5. There is no standalone Library page that replaces the panel, and no combined
   page+panel composition. The page and panel are separate elements.
6. When the review instrument can render both side by side, the page is left and the
   360px panel is right. Otherwise they are reviewed separately at their target widths.
   Real Chrome side-by-side remains manual/unverified.
7. The general Library list comes first. Video detail is a later drill-down from a
   selected video.

## Composition rules

- The Library page has no chat actions: `Summarize`, `Find related`, and the ask input
  are chat-panel only, and neither is present on the page.
- The side panel has no Library navigation and no fake Library panel.
- The page has no fake chat panel; it is the page.
- No fake production data is shown. Production uses the real DTO/API/state path and the
  not-connected stub. The dev-only sample is clearly labeled and is not in the production
  bundle.
- The page and panel are reviewed separately or side by side in the browser harness. The
  real Chrome side-panel presentation is still manual/unverified.
- At narrow widths, the page uses a single column and no horizontal scroll; the panel
  remains a separate 360px surface.

## Implementation note

Current entry points: `src/sidepanel.html` (chat-only) and `src/library.html` (full-page
Library). Both are build entries. The production Library default is not-connected. The
dev-only sample is `/library.html?sample=library` on the dev server and is labeled. The
panel-to-page button is not wired yet.