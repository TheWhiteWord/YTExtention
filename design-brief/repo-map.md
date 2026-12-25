# Repo Map — YouTube Knowledge Shelf

One-page map for anyone reviewing the redesign or its feasibility. This is not a full code guide.

## Project shape

- Chrome Extension, Manifest V3.
- Main UI: new side panel built to `dist/sidepanel.html` (`src/`, TypeScript + Vite + Svelte); legacy `sidepanel.html` remains reference.
- Separate study viewer page: `study-viewer.html` / `lib/StudyViewer.js`.
- YouTube page integration: `content.js` / `content-scripts/`.
- Background/orchestration: `background.js` (service worker).
- Data: IndexedDB via repositories under `models/`.
- AI/services: `services/`.
- Similarity/relationship algorithms: `algorithms/`.
- Tests: `tests/` (Node-based, some with fake IndexedDB/jsdom); `research/` for harnesses/experiments.
- The extension backend and content scripts remain build-free vanilla JS; `package.json` includes dev/test dependencies. There is no application backend server.
- Current implementation stack for the new side panel: **TypeScript + Vite + Svelte**. The designer is not implementing; this is for feasibility/developer context.

## Entry points

- `manifest.json` — extension config, permissions, side panel entry (`dist/sidepanel.html`), content script, web-accessible resources.
- `background.js` — service worker entry; message router/action handler; initializes repositories/services; handles save/update/chat/agent/settings actions; emits progress/stream messages.
- `dist/sidepanel.html` — built new side panel entry; `src/` is its source.
- `sidepanel.html` — legacy side panel shell and static panes for tabs/views (reference only; not the manifest default).
- `sidepanel.js` — side panel controller/orchestrator; initializes tab modules, messaging, AI status, initial data.
- `sidepanel/*.js` — tab/feature modules:
  - `SaveTab.js`, `LibraryTab.js`, `SearchTab.js`, `CollectionsTab.js`, `StudiesTab.js`,
  - `ChatTab.js`, `AgentTab.js`, `SettingsTab.js`, `DetailView.js`, `utils.js`.
- `lib/*.js` — reusable UI/helpers: `ChatUI.js`, `PreviewModal.js`, `ConversationManager.js`, `StudyViewer.js`, etc.
- `content.js` — YouTube page script; detects video context/metadata and communicates with the extension.
- `study-viewer.html` + `lib/StudyViewer.js` — standalone/full-page study viewing.

## Data layer

- Database: IndexedDB `YouTubeCollections` (schema version 12 in the current code).
- `models/BaseRepository.js` — shared database/connection helpers.
- Repositories include video entries, collections, tags, categories, studies, knowledge connections, transcript chunks, user queries, tool executions, etc.
- `models/validators.js` — validation helpers.
- `db_utils/` — maintenance/debug scripts (not runtime extension UI).

Data shapes are nested in places (e.g. AI insights, user inputs, collections/tags). The UI and background may access repositories directly in places; not every read/write goes through a single message contract. This is relevant to design feasibility if a concept needs new aggregated data or a unified chat/action history.

## Background / services

- `background.js` — large coordinator/service worker. It routes message actions and orchestrates saves, updates, collections, searches, AI generation, chat, agent commands, settings, import/export, etc.
- `services/PipelineOrchestrator.js` — orchestrates chat/analysis/agent pipelines, parses agent commands, detects intents, emits/progress callbacks.
- `services/Summarizer.js`, `services/PromptTemplates.js`, `services/AIClient.js`, `services/OllamaAPIClient.js` — AI generation/prompt/client logic.
- `services/EmbeddingService.js`, `EmbeddingStore.js`, `ReRankingService.js`, `RAGService.js` — embeddings/semantic search/retrieval support.
- `services/ConnectionDiscovery.js`, `ProviderProfile.js`, `AIConfiguration.js`, `EndpointHealthMonitor.js` — endpoint/provider/config/health handling.
- `services/TranscriptExtractor.js`, extraction/pipeline services — transcript/metadata extraction and caching.
- `algorithms/SimilarityMatcher.js` and related algorithm code — similarity/relationship logic.
- Background sends progress/stream messages such as `ai-progress`, `chat-stream-chunk`, and `agent-progress`; UI modules listen and update their panes.

## UI / presentation

- `styles/design-system.css` — design tokens/base/components (large; includes a dark-mode placeholder).
- `styles/sidepanel.css`, `styles/chat.css` — side panel/chat-specific styles.
- UI is largely DOM-coupled: tab modules reference element IDs and the parent `sidePanel` object; some rendering uses string templates/`innerHTML`.
- Current visual style is explicitly not a design constraint for the redesign; current behavior/technical constraints are.

## Build / test

- The new side panel is built with Vite; run `npm run build` before loading the extension. The backend/content scripts need no build.
- `npm test` runs Node-based tests (`tests/run-all.js`); unit/contract/integration suites; some use `fake-indexeddb`/`jsdom`.
- Real-model/Ollama tests are optional.
- `research/` contains experiments/evals/probes, not part of the normal test suite.

## Useful starting points for a design/feasibility review

- Save flow: `sidepanel/SaveTab.js`, `lib/PreviewModal.js`, background save/AI actions.
- Library: `sidepanel/LibraryTab.js`, `DetailView.js`, video repository.
- Chat: `sidepanel/ChatTab.js`, `lib/ChatUI.js`, background chat action, pipeline orchestration.
- Agent: `sidepanel/AgentTab.js`, background `execute-agent-command`, `PipelineOrchestrator.executeAgent`/command parsing.
- Studies: `sidepanel/StudiesTab.js`, `lib/StudyViewer.js`, `study-viewer.html`.
- Settings: `sidepanel/SettingsTab.js`, provider/config/connection services.
