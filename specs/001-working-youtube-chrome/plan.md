# Implementation Plan: Working YouTube Video Collections Extension

**Branch**: `001-working-youtube-chrome` | **Date**: 2025-10-08 | **Spec**: `specs/001-working-youtube-chrome/spec.md`
**Input**: Feature specification from `/specs/001-working-youtube-chrome/spec.md`

## Execution Flow (/plan command scope)

```text
1. Load feature spec from Input path
   → If not found: ERROR "No feature spec at {path}"
2. Fill Technical Context (scan for NEEDS CLARIFICATION)
   → Detect Project Type from context (web=frontend+backend, mobile=app+api)
   → Set Structure Decision based on project type
3. Fill the Constitution Check section based on the content of the constitution document.
4. Evaluate Constitution Check section below
   → If violations exist: Document in Complexity Tracking
   → If no justification possible: ERROR "Simplify approach first"
   → Update Progress Tracking: Initial Constitution Check
5. Execute Phase 0 → research.md
   → If NEEDS CLARIFICATION remain: ERROR "Resolve unknowns"
6. Execute Phase 1 → contracts, data-model.md, quickstart.md, agent-specific template file.
7. Re-evaluate Constitution Check section
   → If new violations: Refactor design, return to Phase 1
   → Update Progress Tracking: Post-Design Constitution Check
8. Plan Phase 2 → Describe task generation approach (DO NOT create tasks.md)
9. STOP - Ready for /tasks command
```

**IMPORTANT**: The /plan command STOPS at step 7. Phases 2-4 are executed by other commands:

- Phase 2: /tasks command creates tasks.md
- Phase 3-4: Implementation execution (manual or via tools)

## Summary

Build a Chrome MV3 extension that lets a single user capture any YouTube video page into a collection, automatically enrich entries with local Ollama insights (summary, takeaways, related topics, Q&A), and surface a responsive management UI with search, filtering, and offline-first storage plus optional cloud sync.

## Technical Context

**Language/Version**: TypeScript 5.x (strict)  
**Primary Dependencies**: Vite 5 + `vite-plugin-web-extension`, React 18, Tailwind CSS, `idb` for IndexedDB, local HTTP client for Ollama  
**Storage**: IndexedDB (local-first) with optional Google Drive / Dropbox sync via user-triggered OAuth JSON export  
**Testing**: Vitest + React Testing Library for unit, Playwright for extension E2E smoke flows  
**Target Platform**: Chrome Desktop (latest stable, MV3) on Linux/macOS/Windows  
**Project Type**: single (extension-focused front-end + background scripts)  
**Performance Goals**: Capture + baseline enrichment acknowledgement within 2s; search/filter latency <150ms for 500 entries  
**Constraints**: Offline-first, local Ollama inference only, memory footprint under 150MB in popup, background concurrency capped to avoid CPU spikes  
**Scale/Scope**: Personal knowledgebase (~1000 saved videos, tens of collections)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **P1 Clean Code**: Strict TypeScript, modular Vite build, and automated tests keep the footprint maintainable.
- **P2 Consistent UX**: Shared Tailwind theme and reusable components guarantee cohesive extension interactions.
- **P3 Local AI Stewardship**: Background worker talks only to the local Ollama host with retries and clear status indicators.
- **P4 Simple Power**: MVP focuses on capture, enrich, search, and manage workflows with deeper actions surfaced via guided prompts.
- **P5 Knowledge Integrity**: Persist canonical YouTube metadata, transcript snapshots, and AI rationale logs for provenance.
- **Design Constraints**: Offline-first behavior, explicit sync opt-in, lightweight icon-led UI, and personal-use focus are embedded in the plan.

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/plan command output)
├── research.md          # Phase 0 output (/plan command)
├── data-model.md        # Phase 1 output (/plan command)
├── quickstart.md        # Phase 1 output (/plan command)
├── contracts/           # Phase 1 output (/plan command)
└── tasks.md             # Phase 2 output (/tasks command - NOT created by /plan)
```

### Source Code (repository root)

```text
# Option 1: Single project (DEFAULT)
src/
├── models/
├── services/
├── cli/
└── lib/

tests/
├── contract/
├── integration/
└── unit/

# Option 2: Web application (when "frontend" + "backend" detected)
backend/
├── src/
│   ├── models/
│   ├── services/
│   └── api/
└── tests/

frontend/
├── src/
│   ├── components/
│   ├── pages/
│   └── services/
└── tests/

# Option 3: Mobile + API (when "iOS/Android" detected)
api/
└── [same as backend above]

ios/ or android/
└── [platform-specific structure]
```

**Structure Decision**: Adopt **Option 2** with `frontend/` (popup UI, options page, React components) and `backend/` (service worker, content scripts, IndexedDB services) separation to enable clear separation of concerns and parallel development.

## Phase 0: Outline & Research

### Research Objectives

- Validate live-reload workflow for MV3 using Vite (compare `vite-plugin-web-extension` vs. `crxjs`).
- Document latest Ollama HTTP API capabilities, rate limits, and streaming options for local operation.
- Review Chrome MV3 standards for content scripts, service workers, permissions, and IndexedDB usage.
- Define watch-progress thresholds (unwatched <20%, in-progress 20–89%, watched ≥90%) via YouTube player events and history APIs.
- Determine minimal-yet-flexible sync strategy for Google Drive and Dropbox (JSON export format, background auth flow, scheduling).
- Establish AI refresh limits (manual trigger with three full regenerations per hour per video) and conversational prompt patterns that respect local compute.

### Deliverable Expectations

- `research.md` captures decisions, rationales, and rejected alternatives for each objective.
- All Technical Context unknowns and spec-level `[NEEDS CLARIFICATION]` markers are resolved or explicitly scoped with rationale.

### Completion Criteria

- Dev environment recipe (Vite + MV3 live reload) proven viable.
- Ollama endpoint contract (prompt structure, streaming/timeout handling) documented.
- Chrome extension permissions and data-access patterns listed with least-privilege justification.
- Watch status thresholds and data capture approach confirmed.
- Sync export cadence, file schema, and opt-in UX defined.
- AI refresh policy and user-facing messaging finalized.

## Phase 1: Design & Contracts

Prerequisite: `research.md` is complete with resolved decisions and no outstanding blockers.

1. Document entities and relationships in `data-model.md` (VideoEntry, Collection, InsightBundle, SyncProfile, UserPreference).
2. Define extension-internal contracts (popup↔background messaging, content script payloads, Ollama request schema, sync export schema) within `/contracts/` using TypeScript interfaces and JSON Schema companions.
3. Author contract-first Vitest suites that assert payload validation and background worker behaviors (tests initially fail, guiding implementation).
4. Map acceptance scenarios into `quickstart.md`, verifying capture → enrich → search, duplicate handling, offline persistence, and sync opt-in.
5. Run `.specify/scripts/bash/update-agent-context.sh copilot` to update assistant context with new tools and constraints.

**Outputs**: `data-model.md`, `/contracts/*.ts` (with schemas and failing tests), `quickstart.md`, updated agent context file.

## Phase 2: Task Planning Approach

This section describes what the `/tasks` command will do—do **not** execute during `/plan`.

**Task Generation Strategy**:

- Load `.specify/templates/tasks-template.md` as base.
- Derive tasks from Phase 1 artifacts (contracts, data model, quickstart scenarios).
- Each contract → contract test task `[P]`.
- Each entity → model/service implementation task `[P]`.
- Each user story → integration test task.
- Add implementation tasks to satisfy failing tests and finalize UX polish.

**Ordering Strategy**:

- Follow TDD order (tests before implementation).
- Respect dependencies (data models → background services → popup UI).
- Mark `[P]` for tasks that can proceed in parallel without shared files.

**Estimated Output**: 25–30 numbered tasks in `tasks.md`.

## Phase 3+: Future Implementation

These phases lie beyond the `/plan` command scope.

- **Phase 3**: Execute `/tasks` to generate `tasks.md`.
- **Phase 4**: Implement tasks while honoring constitutional principles.
- **Phase 5**: Validate via automated tests, manual quickstart walk-through, and performance spot checks.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| — | — | — |

## Progress Tracking

**Phase Status**:

- [x] Phase 0: Research complete (/plan command)
- [x] Phase 1: Design complete (/plan command)
- [x] Phase 2: Task planning complete (/plan command - describe approach only)
- [x] Phase 3: Tasks generated (/tasks command)
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:

- [x] Initial Constitution Check: PASS
- [x] Post-Design Constitution Check: PASS
- [x] All NEEDS CLARIFICATION resolved
- [ ] Complexity deviations documented

---
*Based on Constitution v1.0.0 - See `/memory/constitution.md`*
