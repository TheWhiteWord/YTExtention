# Feature Specification: Phase 8 - Conversational Chat RAG

**Feature Branch**: `007-phase-8-conversational`  
**Created**: October 27, 2025  
**Status**: Draft  
**Input**: User description: "Phase 8: Conversational Chat RAG - Interactive knowledge assistant with natural language queries, semantic search, RAG synthesis, source attribution, conversation history, and streaming responses"

## Execution Flow (main)
```
1. Parse user description from Input
   → Feature: Transform YouTube Knowledge Shelf into interactive knowledge assistant
2. Extract key concepts from description
   → Actors: End users seeking information from their video library
   → Actions: Ask natural language questions, receive AI-generated answers
   → Data: Video library, embeddings, conversation history, AI responses
   → Constraints: Quality over speed (<20s response time acceptable)
3. For each unclear aspect:
   → All aspects clarified by design documents
4. Fill User Scenarios & Testing section
   → Primary flow: User asks question → AI searches library → Returns synthesized answer
5. Generate Functional Requirements
   → All requirements testable and derived from approved design
6. Identify Key Entities
   → Conversations, Messages, Sources, Query Context
7. Run Review Checklist
   → No implementation details in spec (moved to planning phase)
   → All requirements testable
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## Clarifications

### Session 2025-10-27
- Q: Transcript Retrieval for Follow-Up Questions - Which behavior for Phase 8 MVP? → A: Transcripts available for follow-ups - Initial question uses summaries, but follow-up questions can automatically search transcripts when needed (more complex, better answers)

---

## User Scenarios & Testing

### Primary User Story
As a user with a collection of saved YouTube videos, I want to ask natural language questions about topics covered in my videos, so that I can quickly find and synthesize relevant information without manually searching through my entire library.

**Example User Journey**:
1. User opens extension sidepanel and navigates to Chat tab
2. User types: "explain backpropagation in neural networks"
3. System shows search progress indicators while processing
4. AI response streams in real-time with answer synthesized from user's videos
5. Sources are displayed below answer showing which videos contributed
6. User can click on sources to preview the relevant video segments
7. User asks follow-up question: "can you give me a code example in Python?"
8. AI uses conversation history to provide contextually relevant answer

### Acceptance Scenarios

#### Scenario 1: First Question in New Conversation
- **Given** user has 50+ videos saved in their library with embeddings generated
- **When** user types "what is gradient descent?" and sends
- **Then** system displays "🔍 Searching your library..." progress indicator
- **And** system displays "📚 Finding relevant videos..." after embedding generation
- **And** system displays "✨ Crafting answer..." when AI response begins streaming
- **And** AI response appears token-by-token in chat bubble
- **And** answer synthesizes information from top 5 most relevant video chunks
- **And** sources are displayed below answer with video titles, channel names, chunk numbers, and similarity scores
- **And** entire process completes in under 20 seconds

#### Scenario 2: Follow-Up Question with Conversation Context
- **Given** user has asked a previous question about neural networks
- **When** user asks "can you explain that using a simple analogy?"
- **Then** AI uses conversation history to understand "that" refers to previous topic
- **And** system automatically searches both summary chunks AND video transcripts of the relevant videos for more detailed information
- **And** answer maintains context from earlier in conversation
- **And** sources may include videos referenced in previous answer with transcript-level detail

#### Scenario 3: Source Preview
- **Given** AI has provided an answer with 3 sources
- **When** user clicks "👁️ Preview" button on Source 2
- **Then** preview modal opens showing video metadata
- **And** matched chunk is highlighted in the preview
- **And** user can click "Watch on YouTube" to open video at relevant timestamp
- **And** user can click "Edit Entry" to modify video details

#### Scenario 4: Starting New Conversation
- **Given** user has an active conversation with 8 messages
- **When** user clicks "New Chat" button
- **Then** system shows confirmation: "Start new conversation? Current chat will be saved."
- **When** user confirms
- **Then** current conversation is saved with all messages and metadata
- **And** new conversation session begins with empty chat area
- **And** welcome message appears prompting user to ask a question

#### Scenario 5: Message Actions
- **Given** AI has provided a complete answer
- **When** user hovers over AI message bubble
- **Then** action buttons appear: "📋 Copy" and "🔄 Regenerate"
- **When** user clicks "Copy"
- **Then** answer text is copied to clipboard
- **When** user clicks "Regenerate"
- **Then** AI generates a new answer to the same question with varied phrasing
- **And** new answer replaces the previous one in the message thread

### Edge Cases

#### No Videos in Library
- **What happens when** user tries to ask a question but has no saved videos?
- **Expected**: System shows friendly message: "Sorry, but I couldn't find any saved videos in your library yet. Would you like to start by saving some YouTube videos? Just click the extension icon while watching a video!"

#### No Relevant Matches Found
- **What happens when** user asks about a topic not covered in their library?
- **Expected**: System shows: "Hmm, I couldn't find relevant videos in your library for this question. Would you like to try rephrasing your question? Or maybe the videos you need aren't saved yet?"

#### Ollama Service Offline
- **What happens when** user tries to ask a question but Ollama is not running?
- **Expected**: System shows: "⚠️ Ollama is not running. Please start Ollama to use chat. Run this command: $ ollama serve [Check Again]"

#### Streaming Error During Response
- **What happens when** AI response streaming fails mid-generation?
- **Expected**: System shows: "❌ Something went wrong while generating the answer. This usually means Ollama encountered an issue. [Try Again] [Report Issue]"

#### Very Long Conversation (>10 Messages)
- **What happens when** conversation history exceeds 10 messages?
- **Expected**: System automatically summarizes messages 1-7 and includes full context for last 3 messages to stay within token budget

#### Mobile/Narrow Screen
- **What happens when** user accesses chat on narrow screen?
- **Expected**: Layout adapts with single-column design, source cards stack vertically, input textarea auto-expands (max 5 lines)

#### Transcript Not Available for Follow-Up
- **What happens when** user asks follow-up question but referenced videos lack transcript data?
- **Expected**: System falls back to summary-only search, AI may mention: "I searched the available summaries. For more detail, transcript data would help - would you like me to try extracting it?"

---

## Requirements

### Functional Requirements

#### Core Chat Functionality
- **FR-001**: System MUST allow users to ask natural language questions about their video library through a chat interface
- **FR-002**: System MUST generate embeddings for user queries using the same embedding model as video content
- **FR-003**: System MUST perform semantic search across all video chunks to find relevant content (minimum threshold: 0.7 similarity score)
- **FR-004**: System MUST synthesize AI-generated answers from top-ranked relevant video chunks
- **FR-005**: System MUST stream AI responses token-by-token in real-time for better user experience
- **FR-006**: System MUST complete entire query-to-answer flow in under 20 seconds (99th percentile)

#### Source Attribution
- **FR-007**: System MUST display source attribution for every AI answer showing which videos contributed
- **FR-008**: Each source MUST show: video title, channel name, chunk number, and similarity score
- **FR-009**: Users MUST be able to preview source videos by clicking preview button on any source
- **FR-010**: Source previews MUST highlight the specific chunk that matched the query
- **FR-011**: Source previews MUST provide options to "Watch on YouTube" and "Edit Entry"

#### Conversation Management
- **FR-012**: System MUST maintain conversation history within a session (session-scoped context)
- **FR-013**: System MUST support follow-up questions that reference previous messages in the conversation
- **FR-014**: System MUST include up to 10 messages of conversation history in AI context (full messages for <10, summarized for ≥10)
- **FR-015**: Users MUST be able to start a new conversation at any time
- **FR-016**: System MUST save completed conversations with all messages, timestamps, and source references
- **FR-017**: System MUST generate unique session IDs for each conversation

#### Search Quality & Re-ranking
- **FR-018**: System MUST retrieve top 10 candidate chunks from semantic search
- **FR-019**: System MUST re-rank top 10 candidates using AI model to improve relevance
- **FR-020**: System MUST return top 5 re-ranked sources for answer synthesis
- **FR-021**: Re-ranking process MUST complete in under 1 second
- **FR-022**: System MUST apply metadata soft boosting to similarity scores (tags: +10% per match max 30%, categories: +20%, active collection: +15%)

#### Progress Indicators & User Feedback
- **FR-023**: System MUST show progress indicators during query processing with three phases: "🔍 Searching your library...", "📚 Finding relevant videos...", "✨ Crafting answer..."
- **FR-024**: Progress indicators MUST appear in AI message bubble before streaming begins
- **FR-025**: System MUST replace progress indicator with actual content when streaming starts

#### Message Actions
- **FR-026**: Users MUST be able to copy any AI answer to clipboard
- **FR-027**: Users MUST be able to regenerate any AI answer with varied phrasing
- **FR-028**: Regenerated answers MUST reuse same semantic search results (no re-embedding)
- **FR-029**: Regenerated answers MUST replace previous answer in message thread

#### Error Handling
- **FR-030**: System MUST display conversational, actionable error messages (never blame user)
- **FR-031**: System MUST detect when Ollama service is offline and provide startup instructions
- **FR-032**: System MUST handle streaming errors gracefully with retry option
- **FR-033**: System MUST inform users when no videos exist in library with helpful next steps
- **FR-034**: System MUST inform users when no relevant matches found above threshold with rephrasing suggestion

#### Data Persistence
- **FR-035**: System MUST save all conversation sessions to persistent storage
- **FR-036**: Each saved conversation MUST include: session ID, all messages (user + AI), timestamps, source references, and metadata
- **FR-037**: Users MUST be able to access previously saved conversations (future: conversation history browser)

#### Transcript Search for Follow-Ups
- **FR-045**: System MUST search video transcripts (when available) for follow-up questions to provide more detailed answers
- **FR-046**: System MUST fall back to summary-only search when transcript data is unavailable
- **FR-047**: System MUST extract and chunk video transcripts from previously cited videos when needed for follow-up context
- **FR-048**: Transcript chunks MUST be embedded separately and searchable alongside summary chunks

#### UI/UX Requirements
- **FR-049**: Chat interface MUST be accessible via a dedicated "Chat" tab in sidepanel
- **FR-050**: Chat layout MUST include: scrollable message area, persistent input field, header with "New Chat" button
- **FR-051**: User messages MUST appear as distinct bubbles on one side
- **FR-052**: AI messages MUST appear as distinct bubbles on opposite side
- **FR-053**: Input textarea MUST auto-expand as user types (maximum 5 lines)
- **FR-054**: Chat interface MUST be fully responsive on mobile/narrow screens with single-column layout
- **FR-055**: Source cards MUST stack vertically on narrow screens

### Non-Functional Requirements

#### Performance
- **NFR-001**: Query embedding generation MUST complete in under 100ms
- **NFR-002**: Semantic search across all chunks MUST complete in under 200ms
- **NFR-003**: Re-ranking of top 10 candidates MUST complete in under 1 second
- **NFR-004**: Total latency from question to first streaming token MUST be under 3 seconds for summary-based queries
- **NFR-005**: Follow-up questions requiring transcript extraction MUST complete in under 25 seconds (allowing 5s for transcript fetching)
- **NFR-006**: System MUST support extended context windows (8192-16384 tokens depending on available VRAM)

#### Quality
- **NFR-007**: AI answers MUST cite highly relevant sources in over 80% of queries
- **NFR-008**: System error rate MUST be below 5% of all queries
- **NFR-009**: Conversation summarization MUST preserve important context within 500 token budget
- **NFR-010**: Transcript extraction MUST achieve 95%+ accuracy for supported languages (primarily English)

#### Usability
- **NFR-011**: All error messages MUST use conversational, friendly tone (informal language, no technical jargon)
- **NFR-012**: All user actions MUST provide immediate visual feedback (no "dead air")
- **NFR-013**: Source preview interaction MUST reuse existing PreviewModal component for consistency

---

### Key Entities

#### Conversation
- Represents a chat session between user and AI
- Attributes: unique session ID, creation timestamp, message count, status (active/archived)
- Relationships: Contains multiple Messages

#### Message
- Represents a single exchange in a conversation (user question or AI response)
- Attributes: message ID, sender type (user/AI), content text, timestamp, token count
- Relationships: Belongs to one Conversation, may reference multiple Sources (for AI messages)

#### Source
- Represents a video chunk that contributed to an AI answer
- Attributes: video ID, chunk number, similarity score, re-ranking score, video title, channel name
- Relationships: Referenced by AI Messages, links to Video Entries in library

#### Query Context
- Represents extracted semantic context from user's question
- Attributes: query embedding (768-dim vector), detected topics, related tags, related categories, active collection filter
- Purpose: Used for metadata soft boosting and relevance scoring

#### Conversation Summary
- Represents a condensed version of older conversation messages
- Attributes: summary text, original message IDs covered, token count, creation timestamp
- Purpose: Keep conversation context within token budget for long threads (≥10 messages)

#### Transcript Chunk
- Represents a segment of video transcript with timing information
- Attributes: video ID, chunk number, transcript text, start timestamp, end timestamp, embedding (768-dim vector), extraction date
- Relationships: Linked to Video Entries, searchable alongside summary chunks
- Purpose: Enable detailed follow-up question answering with precise video segment references

---

## Review & Acceptance Checklist

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous  
- [x] Success criteria are measurable
- [x] Scope is clearly bounded (excludes voice I/O, natural language video management, conversation branching)
- [x] Dependencies identified (Phase 7 embedding foundation)

---

## Execution Status

- [x] User description parsed
- [x] Key concepts extracted
- [x] Ambiguities marked (none - design fully specified)
- [x] User scenarios defined
- [x] Requirements generated (48 functional + 13 non-functional)
- [x] Entities identified (6 key entities)
- [x] Review checklist passed
- [x] Clarification session completed (1 question)

---

## Out of Scope (Future Phases)

The following capabilities are explicitly deferred to future development phases:

1. **Natural Language Video Management**: Commands like "save this video about React" (deferred to UI restructure phase)
2. **Voice Input/Output**: Speech-to-text for questions, text-to-speech for answers
3. **Conversation Branching**: Forking conversations at any message to explore alternative discussion paths
4. **Conversation Search**: Finding specific past conversations by keyword or topic
5. **Export Conversations**: Downloading conversation threads as markdown or PDF

**Note on Transcript Search**: Initially planned as Post-MVP, transcript search for follow-up questions is now **included in Phase 8 MVP** per clarification session. Initial questions use summary-only search; follow-up questions automatically leverage transcript data when available for deeper context.

---

## Progressive Enhancement (Post-MVP)

### Multi-Modal Search Expansion
**Status**: **Partially included in MVP** - Automatic transcript search for follow-ups is now in scope

**MVP Behavior** (Phase 8):
1. User asks initial question: "explain backpropagation"
2. AI searches video summaries → Provides fast answer (<16s)
3. User asks follow-up: "can you give me a code example?"
4. AI **automatically** searches transcripts of previously cited videos → Provides detailed answer with code examples

**Post-MVP Enhancement** (Future):
- **Explicit user-controlled deepening**: AI offers "Would you like me to look at the actual video transcript and see if I can find more detail? 🔍" before searching transcripts
- **Multi-modal expansion**: Search across captions, comments, and related videos
- **Summarization of transcript segments**: Condense long transcript sections before presenting

**MVP Requirements** (now in scope per clarification):
- YouTube transcript extraction capability (FR-047)
- Chunked transcript embeddings separate from summary chunks (FR-048)
- Automatic transcript search for follow-up questions (FR-045)
- Fallback to summary-only when transcripts unavailable (FR-046)

**Benefits**:
- Follow-up questions get deeper, more precise answers automatically
- Initial questions remain fast (summary-only)
- No user decision burden (system intelligently escalates to transcripts)

---

## Dependencies

### Phase 7 Foundation (Semantic Search)
This feature requires the following capabilities from Phase 7:
- Video embeddings (768-dim vectors from embeddinggemma model)
- Multi-chunk embedding strategy (~15 chunks per video)
- EmbeddingService for generating query embeddings
- EmbeddingStore for cosine similarity search
- VideoEntryRepository with embedding field support

### Existing Components to Reuse
- PreviewModal (Phase 4): For source video previews
- Summarizer service: For conversation history summarization
- VideoEntryRepository: For retrieving video metadata
- CategoryRepository & TagRepository: For metadata soft boosting

### New Dependencies for Phase 8
- **YouTube Transcript Extraction**: Capability to fetch and parse video transcripts/captions (required for FR-047)
- **Transcript Chunking Strategy**: Logic to split transcripts into semantically meaningful chunks with timestamps
- **Transcript Embedding Storage**: Extended IndexedDB schema to store transcript chunk embeddings separately from summary chunks

---

## Success Metrics

### Quantitative Metrics
- **Latency**: 99th percentile response time < 20 seconds from question submission to complete answer
- **Quality**: >80% of answers cite highly relevant sources (similarity score >0.7)
- **Error Rate**: <5% of queries fail with errors (including Ollama offline, streaming failures)
- **Engagement**: Users ask average of 3+ follow-up questions per conversation session

### Qualitative Metrics
- Users report finding answers faster than manual video searching
- Error messages are helpful and actionable (user feedback/testing)
- Streaming response feels responsive and engaging
- Source attribution builds trust in AI answers

---
