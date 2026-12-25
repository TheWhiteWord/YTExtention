# Backend / Feasibility Notes

Purpose: summarize what the UI can currently assume, what is separate, and where a redesign concept may need new support. The designer does not need to implement; developers would use this to assess feasibility.

## Architecture in one paragraph

The extension is client-side: a Chrome service worker (`background.js`) coordinates app actions and AI orchestration, while the side panel/study viewer UI and content script communicate with it and access data/services. Data is stored locally in IndexedDB (`YouTubeCollections`, schema v3) through repositories. AI calls go to a configured local/OpenAI-compatible endpoint (e.g. Ollama). There is no separate application backend server.

## What the UI can currently assume

- Video entries with metadata, user notes/tags/collections/rating/watch state, and AI-generated insights/summaries/sections, depending on what was processed.
- Collections and tags/categories can be listed/selected; collection filtering is supported.
- Studies can be listed/viewed; a full-page study viewer exists.
- Chat can send messages and receive streamed/assembled responses with sources/context in the current flow.
- Agent commands can run analysis pipelines (`/analyze`, `/compare`, `/gaps`) and emit progress stages/results; some actions (e.g. saving a study) exist.
- Settings/provider/endpoint/connection state can be read/updated through existing flows.
- Import/export and stats/debugging capabilities exist in some form.
- Background emits progress/stream messages for AI/chat/agent work; the UI listens for them.

## What is not a clean unified API

- The background uses a large switch of message actions rather than a versioned REST/API contract. Some actions return a result; some emit progress; some are long-running; some are fire-and-forget-ish.
- UI sometimes talks to the background via messages and sometimes imports repositories/services directly. This works today but makes a single unified data/state model less obvious.
- Chat and Agent currently have separate flows/histories/command history. Combining them into one chat is a UX/product requirement; backend/state unification may or may not be needed for v1 depending on how much shared history/context the design requires.
- Filtering/search may be performed client-side after loading items. Concepts requiring server-side pagination/filters/aggregates may need new data access or query support.
- Progress/stream semantics differ across chat, agent, and AI generation. A unified chat/action UI would benefit from a normalized event/model (text, status/stage, result, error), even if the underlying pipelines stay separate.
- Data shapes are nested and not fully consistent across features; a design/frontend DTO/normalization layer may be needed.

## Potential new support to flag in concepts

- Unified chat/agent session/context/history model if the design requires one conversation thread with shared state.
- Normalized progress/event stream for chat, agent actions, and generation.
- Aggregated/stats data, better search/fetch/pagination, or richer relationship data.
- Action catalog/confirmation/audit behavior if actions can modify library data.
- Cancellation/resume for long-running jobs and handling service-worker suspension/reconnect.
- Any new storage model or migration if the design changes data ownership/shape.

These are flags, not automatic rejections. A concept can propose them; the designer/developer should mark the risk and rough implication.

## Service worker / runtime considerations

- The service worker is event-driven and can be terminated when idle. Current code uses keepalive mechanisms and message channels; long-running streams/jobs need explicit handling.
- If the side panel closes/reopens, in-memory UI state is lost; persistent state (drafts, sessions, selected context) must be stored if the design requires it.
- AI requests depend on the configured endpoint being available; design/error states for offline/slow/failed models are required.

## Build/deployment notes

- The extension root loads unpacked. The new side panel is built with Vite to `dist/sidepanel.html`; run `npm run build` before loading.
- The backend and content scripts remain vanilla JavaScript and do not need the Vite build.
- The new UI stack is **TypeScript + Vite + Svelte**; the designer is not implementing. This affects how the side panel is built/packaged, not the backend.
- MV3 constraints: no remote code at runtime; assets/dependencies must be bundled/local.
