# YTExtention Development Guidelines

Auto-generated from all feature plans. Last updated: 2025-10-16

## Active Technologies
- Vanilla JavaScript (ES6+), Chrome Extension Manifest V3 + IndexedDB (idb-compat.js wrapper), Local Ollama API (http://127.0.0.1:11434) (003-update-the-video)
- IndexedDB with enhanced v2 schema (VideoEntry, AIInsights, Categories, Tags, Connections) (003-update-the-video)
- Vanilla JavaScript (ES6+), Chrome Extension Manifest V3 + IndexedDB (idb-compat.js wrapper), VideoEntryRepository, CategoryRepository, TagRepository, PreviewModal (004-fix-entry-saving)
- IndexedDB with v3 schema (YouTubeCollections database, version 3) (004-fix-entry-saving)
- Vanilla JavaScript ES6+ (no build tools, instant edit-reload cycles) + Ollama API (nomic-embed-text model for 768-dim embeddings), idb-compat.js (IndexedDB wrapper) (005-implement-phase-7)
- IndexedDB v3 schema (videoEntries extended with embedding field for 768-dim vectors, session-only cache in Service Worker) (005-implement-phase-7)
- Vanilla JavaScript ES6+ (no TypeScript, no build tools) + Ollama (local AI, embeddinggemma:latest  model), idb-compat.js (IndexedDB wrapper), Chrome Extension Manifest V3 (005-semantic-search-foundation)
- IndexedDB v3 (videoEntries store extended with embedding field: Float32Array[768]) (005-semantic-search-foundation)
- Vanilla JavaScript ES6+ (Chrome Extension MV3 environment) + Chrome Extension APIs (tabs, storage, scripting), IndexedDB (via idb-compat.js wrapper) (006-fix-youtube-metadata)
- IndexedDB v3 schema (VideoEntry with youtubeId, title, channelTitle, description, etc.) (006-fix-youtube-metadata)
- Vanilla JavaScript ES6+ (Chrome Extension Manifest V3 environment) (007-phase-8-conversational)
- IndexedDB v3 schema (YouTubeCollections database) (007-phase-8-conversational)
- Vanilla JavaScript ES6+ (no TypeScript, no build tools) + Ollama API (local AI server), IndexedDB (via idb-compat.js wrapper), Chrome Extension Manifest V3 APIs (008-agentic-knowledge-synthesis)
- IndexedDB (YouTubeCollections database, extending from v3 to v4 schema) (008-agentic-knowledge-synthesis)
- Vanilla JavaScript (ES6+) - Chrome Extension Manifest V3 environment (009-mode-based-pipeline)
- IndexedDB v8 with stores: videoEntries, transcriptChunks, studies, categories, tags, collections, knowledgeConnections, conversations, userQueries, toolExecutions (009-mode-based-pipeline)

## Project Structure
```
src/
tests/
```

## Commands
npm test [ONLY COMMANDS FOR ACTIVE TECHNOLOGIES][ONLY COMMANDS FOR ACTIVE TECHNOLOGIES] npm run lint

## Code Style
Vanilla JavaScript (ES6+), Chrome Extension Manifest V3: Follow standard conventions

## Recent Changes
- 009-mode-based-pipeline: Added Vanilla JavaScript (ES6+) - Chrome Extension Manifest V3 environment
- 008-agentic-knowledge-synthesis: Added Vanilla JavaScript ES6+ (no TypeScript, no build tools) + Ollama API (local AI server), IndexedDB (via idb-compat.js wrapper), Chrome Extension Manifest V3 APIs
- 007-phase-8-conversational: Added Vanilla JavaScript ES6+ (Chrome Extension Manifest V3 environment)
  - Phase 7 simplified from 37 tasks (connection graphs) to 7 tasks (semantic search foundation)
  - EmbeddingService: Generate 768-dim embeddings via Ollama nomic-embed-text at save time
  - EmbeddingStore: Query-time cosine similarity search (no pre-computed connections)
  - Architecture: Matches modern RAG systems (LangChain, LlamaIndex) with query-time retrieval
  - Goal: Enable Phase 8 conversational chat where user questions dynamically find relevant videos

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
