# YTExtention Development Guidelines

Auto-generated from all feature plans. Last updated: 2025-10-16

## Active Technologies
- Vanilla JavaScript (ES6+), Chrome Extension Manifest V3 + IndexedDB (idb-compat.js wrapper), Local Ollama API (http://127.0.0.1:11434) (003-update-the-video)
- IndexedDB with enhanced v2 schema (VideoEntry, AIInsights, Categories, Tags, Connections) (003-update-the-video)
- Vanilla JavaScript (ES6+), Chrome Extension Manifest V3 + IndexedDB (idb-compat.js wrapper), VideoEntryRepository, CategoryRepository, TagRepository, PreviewModal (004-fix-entry-saving)
- IndexedDB with v3 schema (YouTubeCollections database, version 3) (004-fix-entry-saving)
- Vanilla JavaScript ES6+ (no build tools, instant edit-reload cycles) + Ollama API (nomic-embed-text model for 768-dim embeddings), idb-compat.js (IndexedDB wrapper) (005-implement-phase-7)
- IndexedDB v3 schema (knowledgeConnections store for persisted connections, session-only embedding cache) (005-implement-phase-7)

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
- 005-implement-phase-7: Added Vanilla JavaScript ES6+ (no build tools, instant edit-reload cycles) + Ollama API (nomic-embed-text model for 768-dim embeddings), idb-compat.js (IndexedDB wrapper)
- 004-fix-entry-saving: Added Vanilla JavaScript (ES6+), Chrome Extension Manifest V3 + IndexedDB (idb-compat.js wrapper), VideoEntryRepository, CategoryRepository, TagRepository, PreviewModal
- 003-update-the-video: Added Vanilla JavaScript (ES6+), Chrome Extension Manifest V3 + IndexedDB (idb-compat.js wrapper), Local Ollama API (http://127.0.0.1:11434)

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
