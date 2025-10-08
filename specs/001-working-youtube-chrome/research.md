# Research Log: Working YouTube Video Collections Extension

**Feature Branch**: `001-working-youtube-chrome`  
**Date**: 2025-10-08  
**Compiled By**: GitHub Copilot (Phase 0 deliverable)

---

## 1. MV3 Live Reload Workflow (Vite + React)

### Findings (Tooling)

- `vite-plugin-web-extension` (v4.1) provides MV3-compatible build + HMR by running Vite dev server and automatically reloading extension assets when the bundle changes. It keeps MV3 service workers alive using a lightweight `keepAlive` helper (via `chrome.alarms`) that avoids MV2-style background scripts.
- `crxjs/vite-plugin` offers a similar pipeline but currently requires dual builds (one for content scripts, one for UI) and does not provide built-in React fast refresh for popup/options without additional configuration.
- Live inspection is done by loading the dev build at `chrome://extensions`, enabling Developer Mode, clicking `Load unpacked`, and pointing to `dist`. The plugin rewrites manifest paths to proxy the dev server so changes auto-inject.

### Decision (Tooling)

- Adopt `vite-plugin-web-extension` for dev and build flows. Pair it with React Fast Refresh and Tailwind via standard Vite plugins. Configure `extension.config.ts` with `watchFilePaths` to reload on `manifest.json` and contract edits.

### Implementation Notes (Tooling)

- Use `pnpm run dev:extension` (script to be added) to start Vite with the plugin. On build, run `pnpm run build:extension` which outputs MV3-compliant `dist` zip.
- Keep a manual `Reload` button in `chrome://extensions` for fallback when service worker idle timer (5 minutes) expires.

### Rejected Alternatives (Tooling)

- `crxjs` rejected because HMR setup is more brittle for MV3 service worker reloads and the project’s roadmap focuses on MV2 ↔ MV3 compatibility rather than MV3-only optimization.

### References (Tooling)

- <https://vite-plugin-web-extension.aklinker1.io/>  
- <https://developer.chrome.com/docs/extensions/mv3/getstarted/>

---

## 2. Ollama HTTP API Capabilities

### Findings (Ollama)

- Ollama exposes a local HTTP API on `http://127.0.0.1:11434`. Primary endpoints: `POST /api/tags` (model listing), `POST /api/pull` (download models), `POST /api/generate` (single-turn text generation), `POST /api/chat` (multi-turn conversations), and `POST /api/embeddings`.
- Responses are streamed as newline-delimited JSON chunks with `"done": false` until the final payload (`"done": true`). Server enforces concurrency by queueing; no hard rate limit but CPU usage spikes above ~3 concurrent generations for 7B models on consumer hardware.
- Timeout should be user-configurable; default 60s for summaries and 20s for Q&A expansions is practical. The API supports `stream: false` for blocking calls.
- For security, the API is local-only by default starting with Ollama 0.1.27. Remote access requires explicit `OLLAMA_HOST` override, so the extension can assume local access on `localhost`.

### Decision (Ollama)

- Communicate with `POST /api/generate` for summarization (single prompt) and `POST /api/chat` when guiding the user through follow-up questions. Enable streaming and surface incremental progress to the user (progress ring in popup).
- Respect a hard cap of **3 AI refreshes per video per rolling hour** (manual trigger only). Document messaging when the limit is reached.

### Implementation Notes (Ollama)

- Use Fetch with `ReadableStream` to handle streaming chunks. Cancel requests if the user closes the popup or navigates away.
- Provide fallback messaging when the Ollama service is not running (detect `ECONNREFUSED`). Suggest launching Ollama desktop or CLI.

### Rejected Alternatives (Ollama)

- Cloud LLM APIs rejected (Constitution P3: local AI stewardship, offline-first).

### References (Ollama)

- <https://github.com/ollama/ollama/blob/main/docs/api.md>

---

## 3. Chrome MV3 Standards Review

### Findings (Chrome MV3)

- MV3 requires service workers instead of persistent background pages. Scripts must be registered through `background.service_worker` in `manifest.json`.
- Content scripts must declare explicit `matches` (e.g., `https://www.youtube.com/*`) and optionally `run_at: "document_idle"` to capture `ytInitialPlayerResponse` once available.
- Permissions: `storage`, `tabs`, `scripting`, `alarms`, `notifications`, `identity` (for OAuth), and host permission `https://www.youtube.com/*`. Use optional permissions for cloud providers to honor least privilege.
- IndexedDB is accessible from extension pages and the service worker through the `chrome.storage.session` keep-alive pattern or via `idb` with wrapper support. Service worker must remain alive long enough during DB ops; use the `chrome.runtime.keepAlive` helper from the Vite plugin or a custom heartbeat via `alarms`.

### Decision (Chrome MV3)

- Manifest baseline:
  - `manifest_version: 3`
  - `background.service_worker: "src/background/index.ts"`
  - `permissions: ["storage", "tabs", "scripting", "alarms", "notifications"]`
  - `host_permissions: ["https://www.youtube.com/*"]`
  - `optional_host_permissions: ["https://www.googleapis.com/*", "https://content.dropboxapi.com/*"]`
- Use MV3 messaging via `chrome.runtime.sendMessage` and `chrome.runtime.onMessage` for popup ↔ background communication. Employ `chrome.scripting.executeScript` to inject minimal content script bundles.

### Rejected Alternatives (Chrome MV3)

- Persisting data in `chrome.storage` alone rejected. IndexedDB (via `idb`) offers richer querying and offline capabilities.

### References (Chrome MV3)

- <https://developer.chrome.com/docs/extensions/mv3/intro/>  
- <https://developer.chrome.com/docs/extensions/mv3/service_workers/>

---

## 4. Watch-Progress Thresholds & Data Capture

### Findings (Watch Progress)

- YouTube player exposes `HTMLVideoElement` events (`timeupdate`, `progress`, `ended`) accessible from content scripts. The `video` element provides `currentTime` and `duration`.
- `ytInitialPlayerResponse` contains `playbackTracking` and `playerConfig` but does not reliably report watch percentage; live computation from the `video` element is more accurate.
- Historical watch completion can be approximated by reading YouTube’s History API, but it requires the user to be signed in and is not accessible from content scripts without additional permissions.

### Decision (Watch Progress)

- Implement thresholds: `unwatched` < 20%, `in-progress` between 20% and 89%, `watched` ≥ 90%. Persist the raw percentage and last updated timestamp.
- Capture data via content script that injects a watcher on the `video` element. Persist updates no more than once every 10 seconds to reduce write load.
- When the content script cannot access the player (e.g., YouTube redesign), fall back to manual status selection in the popup.

### Rejected Alternatives (Watch Progress)

- Polling YouTube Data API for watch history rejected because it requires OAuth scopes beyond personal use and violates the offline-first constraint.

### References (Watch Progress)

- <https://developer.mozilla.org/docs/Web/API/HTMLMediaElement>

---

## 5. Sync Strategy (Google Drive & Dropbox)

### Findings (Sync)

- Google Drive REST API v3 supports app-specific folders and resumable uploads. OAuth scopes `https://www.googleapis.com/auth/drive.file` allow access to files created by the app; this suits personal-use backup.
- Dropbox API v2 provides `/files/upload` and `/files/download` with short-lived OAuth tokens obtained via PKCE. Dropbox requires redirect URIs served from `https://` origins; Chrome extensions can use the `chrome.identity.launchWebAuthFlow` approach with `https://<extension-id>.chromiumapp.org/` redirect.
- Both services expect binary uploads; JSON exports can be uploaded as UTF-8 text files. Scheduling periodic sync from a service worker requires `alarms` and user consent.

### Decision (Sync)

- Provide **manual sync** and **user-scheduled sync** (daily or weekly). Default is manual export/import.
- Export schema: single JSON document with top-level metadata version and arrays for `collections`, `videos`, `insights`, and `preferences`. Include incremental timestamp to support merges later.
- Store OAuth tokens via `chrome.identity` using session-based storage; refresh tokens where supported (Drive). Maintain in-memory access tokens with expiry; service worker reacquires tokens on-demand.

### Rejected Alternatives (Sync)

- Real-time sync or background polling rejected to avoid unexpected CPU/network usage (Constitution P4) and to keep local-first behavior.

### References (Sync)

- <https://developer.chrome.com/docs/extensions/mv3/identity_auth>  
- <https://developers.google.com/drive/api/v3/about-auth>  
- <https://www.dropbox.com/developers/documentation/http/documentation>

---

## 6. AI Refresh Policy & User Messaging

### Findings (AI Refresh)

- Continuous regeneration of insights can overburden local hardware. User feedback benefits from clear messaging about remaining refreshes.
- Ollama requests have no built-in quotas, so the extension needs to enforce local limits. A rolling window keyed by video ID is simple to implement in IndexedDB.

### Decision (AI Refresh)

- Allow manual refresh from the saved entry UI. Limit to **3 refreshes per video per hour**. Provide a dialog summarizing the cost (CPU, time) and remind the user to keep Ollama running.
- Track refresh metadata: total refresh count, last refresh timestamp, and last request prompt parameters for audit (Constitution P5).
- When the limit is hit, grey out the refresh button and show tooltip: "Try again in XX minutes".

### Rejected Alternatives (AI Refresh)

- Automatic scheduled refreshes rejected because it violates the user-in-control mandate and risks stale compute usage.

---

## Outstanding Clarifications

All `[NEEDS CLARIFICATION]` markers from the spec are resolved by the decisions above:

- FR-005 watch-progress thresholds defined (Section 4).
- FR-009 sync services, auth flow, and cadence defined (Section 5).
- FR-012 refresh rules defined (Section 6).

No additional unknowns remain.

---

## Next Steps

- Proceed to Phase 1 design deliverables (`data-model.md`, `/contracts`, `quickstart.md`).
- Update plan progress to reflect Phase 0 completion and resolved clarifications.
