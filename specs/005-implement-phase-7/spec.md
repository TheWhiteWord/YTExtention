# Feature Specification: Phase 7 Connection Discovery Infrastructure

**Feature Branch**: `005-implement-phase-7`  
**Created**: 2025-10-23  
**Status**: In Clarification  
**Input**: User description: "Implement Phase 7 Connection Discovery with hybrid local-semantic approach using on-the-fly Ollama embeddings"

**Purpose**: Build connection discovery infrastructure to enable Phase 8 conversational knowledge retrieval (RAG chat interface). This phase focuses on creating a robust semantic index of video relationships that can be queried programmatically by future chat features.

## Execution Flow (main)
```
1. Parse user description from Input ✓
   → Feature: Connection discovery infrastructure for conversational RAG
2. Extract key concepts from description ✓
   → Actors: Future chat system (programmatic consumer)
   → Actions: Discover, store, query video relationships
   → Data: Video metadata, similarity scores, connections
   → Constraints: Performance (200-500ms), privacy (all local), accuracy priority
3. Scope clarified via stakeholder discussion ✓
   → Phase 7: Infrastructure only (minimal UI for debugging)
   → Phase 8: Chat interface leveraging these connections
4. User Scenarios & Testing section ✓
   → Focused on programmatic API and backend workflows
5. Functional Requirements refined ✓
   → Removed user-facing UI requirements (FR-16 to FR-22)
   → Added programmatic API requirements (FR-26, FR-27)
6. Key Entities identified ✓
   → VideoConnection, DiscoverySession, SimilarityScore
7. Review Checklist: Ready for planning
8. Status: SUCCESS (spec reframed for infrastructure focus)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers
## User Scenarios & Testing *(mandatory)*

### Primary User Story
**As a** developer building a conversational knowledge retrieval system (Phase 8),  
**I need** a robust connection discovery infrastructure that can programmatically identify and retrieve relationships between videos,  
**So that** the chat interface can expand user queries with relevant connected videos and synthesize comprehensive answers from the user's entire knowledge collection.

### Core Value Proposition (Infrastructure Focus)
This phase builds the **semantic index** that enables conversational interaction in Phase 8. Instead of users manually browsing connections, the system will:
- **Query Expansion**: When user asks "ancient civilizations", retrieve all connected videos on that topic
- **Context Building**: Find prerequisite videos to provide foundational context
- **Multi-perspective Synthesis**: Identify complementary videos offering different angles
- **Citation Discovery**: Track which videos contributed information to chat answers

**Key Principle**: Connections are infrastructure for AI retrieval, not end-user features (yet).

### Acceptance Scenarios

#### Scenario 1: Programmatic Connection Discovery (Primary Use Case)
1. **Given** system has 500 videos indexed
2. **When** Phase 8 chat queries: "Find connections for video ID 'abc-123'"
3. **Then** API returns within 500ms:
   - Top 10 related videos ranked by relevance
   - Connection types (thematic, sequential, complementary, same-creator)
   - Confidence scores and reasoning
   - Evidence (common themes, title similarity, etc.)
4. **And** results are queryable by connection type or minimum confidence threshold

#### Scenario 2: Bulk Connection Retrieval for Context Expansion
1. **Given** Phase 8 chat identified 3 candidate videos matching "React hooks"
2. **When** chat calls: `expandViaConnections(['video-1', 'video-2', 'video-3'], maxDepth=2)`
3. **Then** system returns:
   - Direct connections (1-hop neighbors)
   - Optional: Second-degree connections (2-hop neighbors)
   - Deduplicated and ranked by aggregate relevance
4. **And** processing completes in <2s for typical collections

#### Scenario 3: Background Discovery on Video Save
1. **Given** user saves a new video about "React Hooks Best Practices"
2. **When** video is persisted to collection
3. **Then** system optionally triggers background connection discovery:
   - Discovers connections without blocking save operation
   - Stores results in knowledgeConnections database
   - Future API calls retrieve pre-computed connections (faster)

#### Scenario 4: Graceful Degradation (Offline Mode)
1. **Given** AI service (Ollama) is unavailable
2. **When** API requests connection discovery
3. **Then** system falls back to keyword-based local algorithms
4. **And** returns connections with lower confidence scores
5. **And** clearly marks discovery method as "keyword-matching"

#### Scenario 5: Connection Quality Validation (Testing/Debug)
1. **Given** developer needs to validate connection quality
2. **When** using minimal debug UI or API endpoint
3. **Then** can view:
   - Which videos connect to target video
   - Why each connection was made (reasoning, evidence)
   - Performance metrics (discovery latency, tier used)
   - Quality scores (semantic score, keyword score, hybrid)

### Edge Cases

#### Empty or Small Collection
- **What happens when** collection has fewer than 10 videos?
  - System attempts discovery but returns fewer connections
  - No minimum threshold error (graceful degradation)
  - Log warning for monitoring

#### No Connections Found
- **What happens when** no related videos exist above confidence threshold?
  - Return empty array (not error)
  - Include metadata explaining why (e.g., "no videos above 60% confidence")

#### Performance Degradation
- **What happens when** discovery takes longer than 500ms?
  - Continue processing up to 2s timeout
  - Return partial results if timeout exceeded
  - Log performance metric for optimization analysis

#### Concurrent Discovery Requests
- **How does system handle** multiple simultaneous discovery requests?
  - Queue requests (max 3 concurrent)
  - Remaining requests wait in queue
  - Return 429 (rate limit) if queue exceeds capacity

#### Stale Connections After Video Update
- **What happens when** video metadata changes (title, description, tags)?
  - Flag existing connections as stale (needs refresh)
  - Optional: Auto-refresh on next access or background job
  - API includes `lastUpdated` timestamp for staleness detectiones?
  - Example: Same creator AND topically related
  - Show primary connection type (highest confidence)
  - Indicate additional relationships: "+2 more connection types"

---

## Requirements *(mandatory)*

### Functional Requirements: Discovery Capabilities

- **FR-001**: System MUST discover connections between saved videos based on content similarity
  - Success metric: At least 70% of videos with 10+ candidates find 3+ high-quality connections (>70% confidence)

- **FR-002**: System MUST support three discovery strategies (not subscription tiers - just different algorithms):
  - Fast Keyword Strategy: Tag/category-based matching (< 100ms) - always available for rapid filtering
  - Semantic Strategy: AI-powered content understanding (< 500ms) - runs when Ollama available
  - Cross-Domain Strategy: Multi-signal fusion with adaptive weighting (< 2s) - combines all available data

- **FR-003**: System MUST support automatic background discovery when new videos are saved
  - Non-blocking: Discovery runs asynchronously after save completes
  - Optional: Configurable via system setting (default: enabled)
  - Stores results for future programmatic retrieval

- **FR-004**: System MUST provide programmatic API for connection discovery
  - `discoverConnections(videoId, options)` - Find connections for single video
  - `bulkDiscover(videoIds, options)` - Discover for multiple videos
  - Returns: connections array with scores, types, reasoning, evidence

- **FR-005**: System MUST identify connection types:
  - Thematic similarity (videos about similar topics)
  - Sequential relationships (prerequisites, follow-ups, series)
  - Complementary content (different perspectives on same topic)
  - Same creator/channel (other videos from same source)
  - Temporal patterns (saved around same time, indicating related interest)

- **FR-006**: System MUST explain WHY each connection was discovered
  - Human-readable rationale (e.g., "3 shared topics: React, hooks, performance")
  - Evidence list (e.g., "Title similarity: 85%", "Same creator: Traversy Media")
  - Common themes extracted from both videos

- **FR-007**: System MUST operate entirely locally (no external API calls for embeddings)
  - Uses local Ollama instance for AI features
  - Falls back to keyword algorithms when AI unavailable

### Functional Requirements: Performance & Quality

- **FR-008**: Discovery latency MUST NOT exceed:
  - Fast Keyword Strategy: 100ms (target: 50ms)
  - Semantic Strategy: 500ms (target: 300ms)
  - Cross-Domain Strategy: 2s (target: 1s)

- **FR-009**: System MUST maintain quality thresholds:
  - Precision@10: >0.8 (8 out of top 10 results are relevant based on user thumbs-up feedback)
  - False positive rate: <0.1 (fewer than 10% of connections marked "Not Related" by users)
  - Measured via user feedback (thumbs up/down) with periodic manual spot-checks

- **FR-010**: System MUST gracefully degrade when AI unavailable
  - Automatically fall back to Fast Keyword Strategy only
  - Clearly mark discovery method in connection metadata
  - Maintain core functionality with reduced accuracy

- **FR-011**: Memory usage during discovery MUST NOT exceed 100MB
  - Session-only embedding cache (not persisted to disk)
  - LRU eviction for memory management
  - Monitor and log peak memory usage

- **FR-012**: Storage usage for connections MUST NOT exceed 50MB
  - Periodic cleanup of low-confidence connections (<40%)
  - Configurable storage limits
  - Warning when approaching limit

### Functional Requirements: Programmatic API

- **FR-013**: System MUST provide query API for retrieving stored connections
  - `getConnections(videoId, filters)` - Retrieve connections for video
  - Filters: connection type, minimum confidence, maximum results
  - Returns: cached connections if available, triggers discovery if not

- **FR-014**: System MUST support bulk connection retrieval for context expansion
  - `expandViaConnections(videoIds, maxDepth, maxResults)` - Multi-hop expansion
  - Depth 1: Direct connections only
  - Depth 2: Include second-degree connections
  - Deduplicates and ranks by aggregate relevance

- **FR-015**: System MUST expose connection metadata for debugging/monitoring
  - Discovery strategy used (fast-keyword, semantic, cross-domain)
  - Processing time per strategy
  - Algorithm version and Ollama model used
  - Timestamp of discovery
  - Staleness indicator (video updated since discovery)

- **FR-016**: System MUST support connection refresh
  - `refreshConnections(videoId)` - Rediscover connections for video
  - Useful after: algorithm updates, video metadata changes, adding new videos
  - Replaces old connections with new discoveries

### Functional Requirements: Data & Storage

- **FR-017**: System MUST persist discovered connections across sessions
  - Connections stored in IndexedDB (knowledgeConnections store)
  - Include all metadata: scores, reasoning, evidence, discovery method
  - Connections survive app restarts

- **FR-018**: System MUST handle connection lifecycle
  - When video deleted: Remove all associated connections (source and target)
  - When video metadata updated: Flag connections as stale
  - Periodic cleanup: Remove stale connections older than 30 days

- **FR-019**: System MUST track discovery sessions for monitoring
  - Store DiscoverySession records with performance metrics
  - Track: videos analyzed, connections found, strategy used, processing time, errors
  - Enable performance analysis and strategy effectiveness optimization

### Functional Requirements: Minimal Debug UI (Optional)

- **FR-020**: System MAY provide minimal debug UI for connection validation
  - Simple list view showing connections for selected video
  - Display: connection type, confidence score, reasoning
  - Click to navigate to target video
  - Purpose: Developer testing and quality validation only (not end-user feature)

---

## Key Entities *(data involved)*

### VideoConnection
**Represents**: A discovered relationship between two videos in user's collection

**Key Attributes**:
- Unique identifier
- Source video reference
- Target video reference
- Connection type (thematic, sequential, complementary, same-creator, temporal)
- Discovery method used (semantic-embedding, keyword-matching, hybrid)
- Strength scores (semantic score, keyword score, hybrid score)
- Confidence level (0-100%)
- Reasoning text (human-readable explanation)
- Evidence list (bullet points explaining connection)
- Common themes/topics extracted
- Discovery metadata (timestamp, processing time, algorithm version, AI model used)
- User feedback (accepted, rejected, no feedback)

**Relationships**:
- Belongs to one source video
- Points to one target video
- May have reverse connection (target → source)

### DiscoverySession
**Represents**: A single discovery operation (automatic, manual, or bulk)

**Key Attributes**:
- Session identifier
- Trigger type (auto, manual-single, manual-bulk)
- Start timestamp
- End timestamp
- Duration (milliseconds)
- Videos analyzed count
- Connections discovered count
- Discovery strategy(ies) used (fast-keyword, semantic, cross-domain)
- Performance metrics (per-strategy timing, total duration)
- Status (in-progress, completed, cancelled, failed)
- Error messages (if any)
- User who triggered (if multi-user system in future)

**Relationships**:
- Results in zero or more VideoConnections
- Associated with one or more source videos

### SimilarityScore
**Represents**: Quantified similarity measurement between two videos

**Key Attributes**:
- Semantic similarity score (from AI embeddings, 0-1 float)
- Keyword similarity score (from local algorithms, 0-1 float)
- Hybrid score (weighted combination)
- Component scores breakdown:
  - Title similarity (Fast Keyword Strategy only)
  - Tag overlap count
  - Category match
  - Channel match (for same-creator connection type)
- Calculated timestamp
- Algorithm version used
- Time to compute (performance tracking)

**Relationships**:
- Contributes to one VideoConnection
- Calculated between two specific videos

---

## Review & Acceptance Checklist
*GATE: Automated checks run during main() execution*

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
  - Strategy document references "JavaScript" and "IndexedDB" but spec stays high-level
- [x] Focused on user value and business needs
  - Emphasizes connection discovery for knowledge navigation, not algorithm details
- [x] Written for non-technical stakeholders
  - Uses plain language, explains technical concepts in business terms
- [x] All mandatory sections completed
  - User Scenarios, Requirements, Key Entities present

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
  - All 3 clarifications resolved via stakeholder discussion
- [x] Requirements are testable and unambiguous
  - Each requirement has clear API contract or measurable outcome
- [x] Success criteria are measurable
  - Performance targets, quality thresholds, Phase 8 readiness criteria defined
- [x] Scope is clearly bounded
  - Phase 7 = Infrastructure only, Phase 8 = Chat UI
  - Removed all user-facing UI requirements (FR-014 to FR-023 from original)
- [x] Dependencies and assumptions identified
  - Assumes Ollama available locally, existing video collection, IndexedDB support
  - Assumes Phase 8 will consume programmatic API (not end users directly)

### Missing Sections (Deliberately Omitted)
- **Security/Compliance**: Not applicable (all local, no external data)
- **Integration Requirements**: Uses existing services (AICoordinator, SimilarityMatcher)
- **Migration Strategy**: New feature, no migration needed
- **Monitoring/Analytics**: Covered in FR-016 (user feedback) and DiscoverySession metrics

---

## Execution Status
*Updated by main() during processing*

- [x] User description parsed
  - Feature: Connection discovery with hybrid local-semantic approach
- [x] Key concepts extracted
  - Actors: Video collection users
  - Actions: Discover, suggest, explain connections
  - Data: Videos, connections, similarity scores
  - Constraints: 200-500ms latency, local-only, accuracy priority
- [x] Ambiguities marked
- [x] Ambiguities marked and resolved
  - All 3 [NEEDS CLARIFICATION] markers addressed in Session 2025-10-23
  - Major scope clarification: Infrastructure-only (Option A)
- [x] User scenarios defined
  - 5 programmatic/backend scenarios focused on API usage
  - Edge cases cover infrastructure concerns (concurrency, performance, errors)
- [x] Requirements refined
  - Removed 10 user-facing requirements (FR-14 to FR-23 original)
  - Added 7 new programmatic API requirements (FR-13 to FR-19)
  - Total: 20 requirements focused on infrastructure
- [x] Entities identified
  - VideoConnection, DiscoverySession, SimilarityScore (unchanged)
- [x] Review checklist passed
  - Ready for planning phase
---

## Open Questions for Stakeholders

1. **Relevance Measurement (FR-010)**: How should we measure if a connection is truly relevant?
   - Option A: User feedback (thumbs up/down) with periodic manual spot-checks
   - Option B: Formal evaluation with test corpus and ground truth labels
   - Option C: A/B testing with click-through rates as proxy metric
   - **Recommendation**: Start with Option A (user feedback), iterate based on data


---

## Success Metrics

### Quantitative Targets (Infrastructure Phase)
- **Discovery Speed**: 95th percentile latency < 500ms (Tier 2 with Ollama)
- **Discovery Quality**: Precision@10 > 0.8 (validated via spot-checks and Phase 8 integration testing)
- **System Reliability**: Ollama availability > 95%, graceful degradation working
- **Storage Efficiency**: Average 50 connections per video, <50MB total storage
- **API Performance**: `getConnections()` retrieves cached results in <10ms

### Qualitative Goals (Phase 8 Enablement)
- **Clean API**: Phase 8 developers can integrate connection retrieval without understanding internal algorithms
- **Debuggability**: Clear logging and metadata enable troubleshooting connection quality issues
- **Extensibility**: Adding new connection types or algorithms doesn't break existing API
- **Robustness**: System handles edge cases (empty collection, offline mode, concurrent requests) gracefully

### Phase 8 Readiness Criteria
- Connection quality sufficient for RAG context expansion (validated via test queries)
- API provides all data needed for chat synthesis (connections, reasoning, evidence)
- Performance acceptable for real-time chat interactions (<500ms to expand context)
- Storage and memory constraints compatible with long-running chat sessions

---

## Out of Scope (Deferred to Phase 8+)

**Not included in Phase 7 infrastructure phase:**
- **User-facing connection UI**: Visual connection graph/network view, elaborate visualization
- **User configuration controls**: Connection sensitivity settings, type prioritization, manual discovery triggers
- **User feedback mechanisms**: Thumbs up/down UI, "Why is this wrong?" forms (backend supports it, but no UI)
- **Discovery progress UI**: Progress bars, cancellation buttons, status notifications
- **Connection-based navigation**: Breadcrumb trails, "how did I get here?" tracking
- **Conversational chat interface**: Natural language queries, answer synthesis, multi-turn dialogue (Phase 8)
- **Learning/personalization**: Algorithm tuning based on user feedback (needs data collection first)

**Phase 8 will add:**
- Full conversational RAG chat interface
- Natural language query processing ("What ancient civilizations are in my collection?")
- Answer synthesis leveraging connections for context expansion
- Citation/sourcing showing which videos contributed to answers
- User-facing connection browsing as supplementary feature (curiosity/debugging)

**Future enhancements (Phase 9+):**
- Connection strength decay over time (older connections re-evaluated)
- Cross-collection discovery (if multi-user or shared collections added)
- Export connections as learning roadmap
- Integration with spaced repetition for video review scheduling
- Connection-based content recommendations from YouTube

---

## References

- **Strategy Document**: `docs/T052-phase7-connection-discovery-strategy.md`
- **Related Features**: Phase 1-6 (video capture, AI insights, categories, tags)
- **Existing Services**: `services/ConnectionDiscovery.js`, `algorithms/SimilarityMatcher.js`
- **Article Inspiration**: "Cosine Similarity is Dead. Long Live Cosine Similarity" (Lighthouse Newsletter)

---

## Clarifications

### Session 2025-10-23

- Q: How should the system measure connection relevance for quality validation (FR-009)? → A: User feedback only - thumbs up/down on connections with track acceptance rate and occasional manual spot-checks by maintainers
- Q: When users mark connections as incorrect, how should the system learn? → A: None (just hide) - Hide the connection for that user, log feedback data locally for future analysis, defer learning to Phase 8+ after data-driven evaluation
- Q: Phase 7 scope clarification - connections only or include chat interface? → A: Option A (Connections only) - Phase 7 builds connection discovery infrastructure with programmatic API, Phase 8 will add conversational RAG chat interface
- Q: Connection type prioritization UI? → A: Removed - Not needed for infrastructure phase; Phase 8 chat will handle prioritization contextually based on user queries
- Q: How should Phase 7 prioritize data sources (summaries, notes, tags, categories) for connection algorithms? → A: Multi-Strategy with AI-Orchestrated Selection - Three discovery strategies (Fast Keyword, Semantic, Cross-Domain) with adaptive weighting. AICoordinator selects strategy based on query intent, data richness, and performance constraints. Notes weight adapts dynamically based on content richness (empty notes don't drag scores down).
- Q: Should title and channel/author be included as explicit signals in discovery strategies? → A: Strategy-specific - Fast Keyword uses title explicitly (20% weight), Semantic ignores it (redundant with summary which already captures title semantics), Cross-Domain uses title/channel for tie-breaking and "same-creator" connection type only.
- Q: Are duration and other structural patterns necessary for Cross-Domain Strategy? → A: Minimal - Remove duration entirely (irrelevant for semantic connections). Keep only channel clustering (same creator) as connection type. Temporal data (publish date, save date) deferred to Phase 8 for specific query contexts ("when did I save this?", "was this insight updated in newer videos?").

### Major Scope Revision

**Original Vision**: User-facing connection browsing feature with elaborate UI for manual navigation

**Revised Vision**: Infrastructure layer enabling Phase 8 conversational RAG chat system

**Key Changes**:
1. **Primary Consumer**: Changed from "end users" to "Phase 8 chat system (programmatic API)"
2. **UI Requirements**: Removed 10 user-facing requirements (FR-14 to FR-23 from original spec), kept optional minimal debug UI (FR-20)
3. **API Requirements**: Added 7 new programmatic requirements (FR-13 to FR-19) for Phase 8 integration
4. **Success Metrics**: Shifted from "user engagement" to "Phase 8 readiness" and "API performance"
5. **User Stories**: Reframed from "users browse connections" to "chat system queries connections for context expansion"

**Rationale**: Connections are most valuable as semantic index for conversational retrieval, not as standalone browsing feature. Building infrastructure first enables faster Phase 8 development and avoids premature UI work.

### Data Source Strategy (Q5 Expanded)

**Available Data Fields** (from VideoEntry schema v3):
- `aiInsights.summary` - AI-generated content summary (rich semantic signal, already captures title/description semantics)
- `notes` - User notes (sparse initially, enriches through Phase 8 chat interactions)
- `tags[]` - User-defined tag IDs (explicit categorization)
- `aiInsights.suggestedCategoryId` - AI-suggested category (thematic grouping)
- `title` - Video title (Fast Keyword: 20% weight; Semantic: redundant; Cross-Domain: tie-breaking only)
- `channelName` - Video creator (used for "same-creator" connection type)
- `publishDate`, `createdAt` (saved date) - Temporal data (deferred to Phase 8 for time-based queries)

**Three Discovery Strategies** (not subscription tiers - just different algorithms):

**1. Fast Keyword Strategy** (<100ms target)
- **Weighting**: Tags (40%) + Categories (40%) + Title keywords (20%)
- **Purpose**: Initial filtering, rapid candidate selection, real-time UI responsiveness
- **Use When**: Fast thematic coherence needed, background pre-filtering
- **Data Used**: Exact tag matches, category matches, title keyword overlap (TF-IDF/BM25)

**2. Semantic Strategy** (<500ms with Ollama)
- **Weighting**: Summaries (70%) + Notes if non-empty (30%)
- **Purpose**: Deep content understanding, quality context expansion
- **Use When**: Ollama available, accuracy prioritized over speed, query needs depth
- **Data Used**: Semantic embeddings (nomic-embed-text), cosine similarity on summary/notes text
- **Adaptive Notes Handling**: If notes empty/sparse (<50 chars), summaries get full 100% weight
- **Title/Channel**: Ignored - redundant with summary which already captures title semantics and content provenance

**3. Cross-Domain Strategy** (<2s multi-strategy)
- **Weighting**: Adaptive based on query context
  - Thematic queries ("ancient civilizations"): Tags/Categories heavy (50/30/20)
  - Detailed queries ("explain React hooks"): Summaries heavy (70/20/10)
  - Exploratory queries ("surprise me"): Equal weighting (33/33/33) to find unexpected insights
- **Purpose**: Serendipitous discovery, cross-thematic connections, comprehensive analysis
- **Use When**: User wants exploratory results, "unrelated topics may hold insights" scenarios
- **Data Used**: All available fields combined, channel clustering (same creator connections)
- **Title/Channel**: Used for tie-breaking and "same-creator" connection type identification
- **Temporal Data**: Publish date and save date deferred to Phase 8 for query-specific contexts (e.g., "when did creator X hold this view?", "was this insight updated in newer videos?")
- **Excluded**: Video duration (irrelevant for semantic similarity)

**AI-Orchestrated Selection** (Phase 7 capability, Phase 8 leverages):
- AICoordinator receives query intent from Phase 8 chat system
- Selects optimal strategy (or combination) based on:
  - Query intent (thematic/detailed/exploratory)
  - Available data richness (% of entries with notes, summary quality scores)
  - Performance constraints (user waiting vs background job)
  - Historical effectiveness (which strategy performed best for similar queries)
- Returns: connections + metadata explaining strategy choice and reasoning

**Example Phase 8 Integration**:
```javascript
// Phase 8 chat calls Phase 7 API:
const result = await connectionAPI.discover({
  videoIds: ['abc-123'],
  queryIntent: 'exploratory', // extracted from user's natural language
  constraints: { maxLatency: 500, minConfidence: 0.7 }
});
// Returns: { strategy: "cross-domain", connections: [...], reasoning: "..." }
```

**Notes Evolution Path**:
- Phase 7: Notes currently sparse, low initial weight
- Phase 8: Users ask questions → AI retrieves context → in-depth dialogue → create enriched notes
- Post-Phase 8: Notes become progressively richer, semantic weight increases automatically
- Future: Notes may rival or exceed summaries as primary signal for highly-interacted entries

---

**Status**: Clarification complete, ready for planning phase  
**Next Step**: Run `/plan` to break down into implementation tasks
