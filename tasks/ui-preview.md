# UI preview workflow

The new UI has three entries: a chat-only side panel, a separate full-page Library, and a full-page video detail.
Use the dev server while editing, and the preview server to check the production build.

## Dev preview with HMR

1. Run `npm run dev`.
2. Open `http://127.0.0.1:5173/sidepanel.html` for the chat-only side panel.
3. Open `http://127.0.0.1:5173/library.html` for the full-page Library. It starts in the
   honest not-connected state.
4. Open `http://127.0.0.1:5173/video.html?video=sample-1` for the full-page video
   detail. It starts in the honest not-connected state.
5. For layout review only, open
   `http://127.0.0.1:5173/library.html?sample=library`. This dev-only mode loads a
   clearly labeled sample fixture and is not available in the built app.
6. From the sample Library, open any card; it loads
   `http://127.0.0.1:5173/video.html?sample=library&video=<id>` with the same dev-only
   sample fixture.

The dev server maps `/sidepanel.html`, `/library.html`, and `/video.html` to their
`src/` entries and reloads the UI when Svelte, TypeScript, or CSS changes. The bridge is
still a stub, so the production/default states are not-connected, not empty and not fake
data.

## Built preview

1. Run `npm run build`.
2. Run `npm run preview`.
3. Open `http://127.0.0.1:4173/sidepanel.html` for the chat-only side panel.
3. Open `http://127.0.0.1:4173/library.html` for the full-page Library. It shows the
   not-connected state. `?sample=library` is dev-only and does not show sample data in
   the build.
4. Open `http://127.0.0.1:4173/video.html?video=sample-1` for the full-page video
   detail. It shows the not-connected state; no sample detail is in the build.

This serves `dist/` and checks the built HTML and hashed assets; it does not provide HMR.
`npm run build:watch` rebuilds `dist/` on changes when you need the built output.

## Side-by-side review artifact

The browser harness can render both surfaces in one review frame. Use
`/home/davide/.hermes/profiles/dev/cache/scratch/018-ui-review/two-entry-review.html`
if available; it frames the dev Library sample (left, 1080px) and the chat-only side
panel (right, 360px) at 1440x900. This is a review artifact, not part of the extension.

For a real Chrome check, load the built extension and open the side panel plus the
Library page. The harness approximates the 360px side panel; real side-by-side
presentation remains manual.

## VS Code

- Open the dev URLs in a browser window or VS Code’s Simple Browser.
- Useful extensions: Svelte for VS Code, Prettier, and ESLint.
- Keep the dev server running in a terminal and save files to see updates.
- For an actual Chrome side-panel test, use the built `dist/` entry after the manifest
  wiring step; the dev server is the fastest UI loop.

## Server notes

- Start `npm run dev` or `npm run preview` from the repo root. Running from
  `/home/davide` fails with `ENOENT ... /home/davide/package.json`.
- If port 5173 or 4173 is already in use, find the stale process with
  `ss -ltnp 'sport = :5173 or sport = :4173'` and stop it before starting the new
  server. A stale server on `/home/davide` can return 404 for the entries even though
  the repo build is valid.