# Phase 0: Research & Technical Decisions

**Feature**: Mode-Based Pipeline Architecture  
**Date**: 2025-10-30  
**Status**: ✅ Complete

---

## Research Overview

This refactor is based on the comprehensive [Mode-Based Pipeline Architecture](./Mode-Based Pipeline Architecture.md) document which has already resolved all technical unknowns. This research phase validates those decisions against the constitution and existing codebase.

---

## 1. Architecture Pattern: Pipeline Orchestration

### Decision
Replace multi-tier orchestration (AICoordinator → ChatService → RAGService → ToolCallingAgent) with single PipelineOrchestrator that routes to specialized pipeline classes.

### Rationale
- **Simplicity**: 1 orchestrator vs 4 coordinators = clearer control flow
- **Explainability**: Fixed pipeline stages vs runtime tool discovery = visible progress
- **Performance**: Parallel LLM calls within pipelines vs sequential coordination overhead
- **Testability**: Deterministic pipelines vs dynamic tool selection = easier to test
- **Maintainability**: Add new pipeline = add new class vs add tool + schemas + validation

### Alternatives Considered
1. **Keep existing architecture, add pipelines alongside**
   - Rejected: Maintains complexity, doesn't address root problem
2. **Refactor incrementally, keep tool-calling**
   - Rejected: Tool-calling overhead still present, unclear when/why tools fire
3. **Use state machine pattern for pipelines**
   - Rejected: Overkill for fixed-stage flows, adds abstraction without value

### Supporting Evidence
- Architecture document shows 30% codebase reduction estimate
- LangChain, LlamaIndex use similar pipeline patterns for RAG systems
- Existing ToolCallingAgent has 5 tools, only 3 frequently used (per architecture doc analysis)

---

## 2. LLM Strategy: Single Model (qwen3:4B)

### Decision
Use single qwen3:4B model for all operations, removing ModelTierManager and tier selection logic.

### Rationale
- **Data Sufficiency**: "The 4B model is capable enough because the data is all there" (architecture doc insight)
- **Reduced Complexity**: No tier management, no fallback logic, no model switching overhead
- **Predictable Performance**: Single model = consistent timing, no surprises
- **Simpler Prompts**: No need to adjust prompts per tier
- **Local Resource Management**: One model loaded = more stable memory usage

### Alternatives Considered
1. **Keep multi-tier, default to 4B**
   - Rejected: Still pays complexity cost, unclear when to escalate
2. **Use 8B as primary, 4B as fallback**
   - Rejected: 4B sufficient per testing, 8B slower without quality gain for our use case
3. **Use different models per pipeline**
   - Rejected: Adds complexity back, no evidence specialized models needed

### Supporting Evidence
- Current 4B usage shows adequate quality for retrieval, synthesis, analysis
- Embedding model (embeddinggemma) remains separate for vector search (appropriate specialization)
- Consolidation aligns with P1 (simplicity) and P3 (local-first with clear boundaries)

---

## 3. UI Pattern: Mode-Based Interaction

### Decision
Implement two distinct modes (Chat Mode, Agent Mode) with explicit toggle, rather than single unified interface.

### Rationale
- **Clear Intent**: User explicitly chooses interaction pattern (conversational vs structured)
- **Appropriate UI**: Chat Mode = streaming + context bar; Agent Mode = progress tree + result viewer
- **Reduced Ambiguity**: No AI trying to guess if user wants quick answer vs deep analysis
- **Mode-Specific Features**: Each mode can have specialized commands without cluttering the other
- **Progressive Disclosure**: New users start with familiar chat, discover Agent Mode later

### Alternatives Considered
1. **Single unified interface with auto-detection**
   - Rejected: Intent detection adds LLM call, can guess wrong, confusing when mode switches
2. **Command-only interface (no chat)**
   - Rejected: Loses conversational flexibility, higher learning curve
3. **Separate windows/tabs for each mode**
   - Rejected: Navigation overhead, breaks flow, harder to discover

### Supporting Evidence
- IDEs use similar patterns (debug mode vs edit mode)
- GitHub Copilot uses chat vs inline completion (different intents)
- User testing would validate, but architecture doc provides strong rationale

---

## 4. Progress Visibility: Real-Time Tree

### Decision
Display expandable progress tree with stage status (pending/in-progress/completed/failed) and live details during Agent Mode execution.

### Rationale
- **Transparency**: Users see exactly what's happening with their query
- **Perceived Performance**: Progress updates make 20-second operations feel faster
- **Debug Visibility**: When pipeline fails, users see which stage failed
- **Educational**: Users learn what "analysis" means by seeing stages
- **Trust Building**: Visible AI reasoning reduces "black box" concern

### Alternatives Considered
1. **Simple spinner with percentage**
   - Rejected: No context on what's happening, boring
2. **Log output stream**
   - Rejected: Too technical, overwhelming, not scannable
3. **Post-execution summary only**
   - Rejected: Long wait feels longer without feedback

### Supporting Evidence
- Package managers (npm, cargo) use similar progress displays
- Build systems (webpack, vite) show module compilation progress
- Users prefer any feedback over silent waiting (UX research consensus)

---

## 5. Data Model: No Schema Changes

### Decision
Keep existing IndexedDB v8 schema unchanged, only add new patterns for service layer usage.

### Rationale
- **Zero Migration Risk**: Existing user data works immediately
- **Constitutional Alignment**: "Write clean implementations without backward compatibility" (P1)
  - But: This means no *breaking* changes, not no *compatible additions*
- **Focus on Service Layer**: Problem is orchestration complexity, not data model
- **Existing Schema Sufficient**: Studies store already supports both pipeline and chat origins

### Alternatives Considered
1. **Add new stores for pipeline state**
   - Rejected: Pipelines are ephemeral, no need to persist in-progress state
2. **Version bump to v9 with new fields**
   - Rejected: No new fields needed, studies store already flexible
3. **Separate DB for pipeline results**
   - Rejected: Splits knowledge graph, complicates search

### Supporting Evidence
- Architecture doc explicitly states "No database schema changes needed"
- Existing studies store has flexible metadata field for pipeline parameters
- Constitution says avoid migrations unless necessary - this qualifies as unnecessary

---

## 6. Context Selection: Unified Modal

### Decision
Build single ContextSelector modal component used by both Chat and Agent modes, rather than mode-specific implementations.

### Rationale
- **Code Reuse**: One search implementation, one UI, one set of tests
- **Consistent UX**: Users learn selection pattern once, applies everywhere
- **Easier Maintenance**: Bug fixes benefit both modes
- **Constitutional Alignment**: DRY principle supports P1 (simplicity)

### Alternatives Considered
1. **Separate selectors per mode**
   - Rejected: Duplicates code, inconsistent UX, harder to maintain
2. **Inline search (no modal)**
   - Rejected: Limited space in sidepanel, harder to compare results
3. **Dropdown selection only**
   - Rejected: Poor UX for 100+ video libraries, no search/filter

### Supporting Evidence
- File pickers, emoji pickers use modal pattern successfully
- Existing PreviewModal.js shows modal pattern works in extension context
- Modal allows full-screen search with rich filtering without leaving current context

---

## 7. Pipeline Depth Variants: Three-Tier System

### Decision
Implement three depth levels for analysis pipelines (quick/standard/deep) with different stage counts and LLM call patterns.

### Rationale
- **User Control**: Power users choose thoroughness vs speed tradeoff
- **Resource Management**: Quick depth uses less Ollama resources
- **Progressive Enhancement**: Aligns with P2 (three-tier strategy)
- **Appropriate Defaults**: Standard depth balances quality/speed for most queries

### Alternatives Considered
1. **Single depth only**
   - Rejected: No flexibility, forces one-size-fits-all
2. **Continuous slider (1-10)**
   - Rejected: Too many options, unclear what each level does
3. **Auto-adaptive depth**
   - Rejected: Removes user control, unpredictable timing

### Supporting Evidence
- Search engines offer "quick answer" vs "deep dive"
- IDEs offer quick lint vs full analysis
- Architecture doc provides concrete timing targets (5s/10s/20s)

---

## 8. Service Archival Strategy: Move, Don't Delete

### Decision
Move deprecated services (ToolCallingAgent, ModelTierManager, AICoordinator, ChatService) to `services/archive/` directory during Phase 1.

### Rationale
- **Rollback Safety**: Easy to restore if critical issue found
- **Reference Material**: New developers can see old approach
- **Git History Preservation**: Less git noise than deletion
- **Constitutional Alignment**: Migration strategy explicitly mentions archival

### Alternatives Considered
1. **Delete immediately**
   - Rejected: Too risky, no safety net
2. **Keep in place with deprecation comments**
   - Rejected: Clutters codebase, unclear what's active
3. **Feature flag to toggle old/new**
   - Rejected: Adds complexity, harder to test, eventual removal still needed

### Supporting Evidence
- Architecture doc section "Migration Strategy" recommends gradual cutover with archival
- Common pattern in codebase refactors (see TypeScript → vanilla JS migration)
- Aligns with P1 (simplicity) by keeping archive separate from active code

---

## 9. Test Strategy: Integration-First

### Decision
Focus on integration tests for pipeline execution flows rather than extensive unit tests for each service method.

### Rationale
- **Behavior Coverage**: Pipelines define the behavior, stages are implementation details
- **Refactor Safety**: Integration tests survive internal refactoring
- **Constitutional Alignment**: Manual browser testing mentioned in Technical Context
- **Pragmatic**: Chrome extension environment makes unit testing harder

### Alternatives Considered
1. **Unit test every pipeline method**
   - Rejected: Brittle, slows refactoring, less valuable than end-to-end
2. **Manual testing only**
   - Rejected: Regression risk, no CI/CD validation
3. **Snapshot testing for outputs**
   - Rejected: LLM outputs vary, snapshots would be noisy

### Supporting Evidence
- Existing test structure focuses on integration (per codebase scan)
- Pipeline contract tests (Phase 1) will validate stage interfaces
- Architecture doc emphasizes user scenarios as acceptance tests

---

## 10. Performance Optimization: Parallel LLM Calls

### Decision
Use Promise.all() for independent LLM calls within pipeline stages (e.g., per-video analysis in Stage 2 of Analysis Pipeline).

### Rationale
- **Time Reduction**: 5 parallel calls ~= 1 call duration vs 5x serial duration
- **Ollama Support**: Local Ollama can handle multiple concurrent requests
- **User Experience**: Faster overall pipeline completion
- **Constitutional Alignment**: Performance goals require optimization

### Alternatives Considered
1. **Serial execution only**
   - Rejected: Unnecessarily slow, poor UX
2. **Worker pool pattern**
   - Rejected: Overkill for extension context, adds complexity
3. **Batch LLM requests**
   - Rejected: Ollama doesn't have batch API, would need custom implementation

### Supporting Evidence
- Architecture doc explicitly mentions "parallelize independent LLM calls" (FR-051)
- Performance goals show timing requirements that need parallelization
- Ollama server handles concurrent requests (per documentation)

---

## Constitutional Compliance Review

**P1 (Knowledge Management Architecture)**: ✅  
- Maintains vanilla JavaScript (all decisions avoid build tools)
- Simplifies architecture while preserving AI sophistication
- Edit-reload cycles intact (no compilation, no bundling)

**P2 (Progressive Enhancement)**: ✅  
- Three-tier depth system supports progressive use
- Graceful degradation in error cases
- No changes to YouTube integration (focus on sidepanel)

**P3 (Local-First AI Privacy)**: ✅  
- All AI via local Ollama (no external calls)
- Single model simplifies privacy model
- Progress tree shows users what's happening

**P4 (Tiered Enhancement Strategy)**: ✅  
- Chat Mode works without Agent Mode (complete at Tier 2)
- Agent Mode adds structured analysis (Tier 3 enhancement)
- Each depth level provides complete value

**P5 (Knowledge Transformation)**: ✅  
- All pipelines produce studies (queryable knowledge)
- Source traceability via citations in all outputs
- Connection/Timeline/Gap pipelines enhance discoverability

---

## Risks & Mitigations

### Risk 1: Pipeline Complexity Creep
**Risk**: Pipelines become as complex as tool-calling they replace  
**Mitigation**: Architecture doc has fixed stage definitions, resist scope expansion  
**Indicator**: Pipeline class exceeds 500 lines → split into sub-stages

### Risk 2: Single Model Insufficiency
**Risk**: qwen3:4B can't handle all use cases adequately  
**Mitigation**: Architecture in `services/archive/` available if rollback needed  
**Indicator**: User feedback shows quality issues → re-evaluate model choice

### Risk 3: Progress Tree Performance
**Risk**: Real-time updates cause UI lag with large result sets  
**Mitigation**: Debounce updates (500ms max), limit detail string lengths  
**Indicator**: FPS drops below 30 during pipeline execution → optimize

### Risk 4: Context Modal Overwhelming
**Risk**: 100+ video search results slow/confusing  
**Mitigation**: Paginate results (20 per page), aggressive relevance filtering  
**Indicator**: Search takes >1 second → add indexing/caching

### Risk 5: Migration Breaking Changes
**Risk**: Archiving services breaks dependent code not in scope  
**Mitigation**: Grep codebase for imports before archiving, update all references  
**Indicator**: Browser console errors after Phase 1 → audit dependencies

---

## Implementation Notes

1. **Phase Boundaries**: Research complete enables Phase 1 (design). Phase 1 complete enables Phase 2 (task planning).

2. **Agent File Updates**: Use `.specify/scripts/bash/update-agent-context.sh copilot` (no args) to add tech stack incrementally.

3. **Testing Entry Point**: `quickstart.md` (Phase 1 output) will be executable test scenario validating both modes end-to-end.

4. **Documentation Priority**: Pipeline stage documentation more important than API docs (stages are user-visible, API is internal).

5. **UI Prototyping**: Consider building ContextSelector modal first (both modes depend on it) even though it's Phase 4 in roadmap.

---

## Next Steps

✅ Research complete → Ready for Phase 1 (Design & Contracts)

Phase 1 will generate:
- `data-model.md`: Entity relationships for Study, Pipeline, Context, etc.
- `contracts/`: Pipeline interfaces (input/output contracts for each pipeline type)
- Contract tests (failing tests for pipeline contracts)
- `quickstart.md`: End-to-end test scenario (Chat Mode + Agent Mode user journey)
- `.github/copilot-instructions.md`: Updated with Mode-Based Pipeline tech stack
