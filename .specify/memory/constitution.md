<!--
Sync Impact Report
Version change: 2.0.0 -> 3.0.0
Modified principles: 
- P1: Enhanced to emphasize knowledge management architecture while preserving vanilla JS
- P2: Refined to focus on YouTube integration and progressive enhancement
- P3: Expanded to cover AI-powered knowledge extraction and local-first privacy
- P4: Updated to reflect tiered enhancement strategy (basic → AI → advanced intelligence)
- P5: Completely rewritten to focus on knowledge integrity and learning outcomes
Added sections: Enhanced design constraints for AI integration, knowledge management principles
Removed sections: None
Templates requiring updates:
- ✅ .specify/templates/plan-template.md (constitution check updated for knowledge management principles)
- ✅ .specify/templates/spec-template.md (aligned with AI enhancement and progressive features)
- ✅ .specify/templates/tasks-template.md (aligned with tiered development approach)
Follow-up TODOs: None
-->
# YouTube Knowledge Shelf Constitution

## Core Principles

### P1. Architect for Knowledge Management with Zero Build Complexity

Every change MUST maintain the sophisticated knowledge management architecture (2000+ lines of AI services, relationship discovery, similarity matching) while preserving vanilla JavaScript simplicity. The system MUST enable instant edit-reload cycles without compilation, ensuring rapid iteration on complex AI-powered features.

### P2. Enable Progressive Enhancement Through Seamless YouTube Integration

User flows MUST support three experience tiers: (1) Basic collection without AI, (2) AI-enhanced insights with local Ollama, (3) Advanced conversational knowledge queries. Each tier MUST feel complete and natural, with seamless YouTube page integration that never disrupts the viewing experience.

### P3. Preserve Privacy Through Local-First AI Intelligence

AI enhancements MUST run exclusively on local Ollama models, ensuring user's YouTube knowledge remains private. The system MUST clearly differentiate between local AI processing states (pending, processing, complete, offline) and provide graceful degradation when AI services are unavailable.

### P4. Scale Intelligence Through Tiered Enhancement Strategy

Features MUST follow the three-tier progression: Basic functionality works without AI dependencies, AI enhancement adds automatic insights and categorization, Advanced intelligence enables conversational knowledge interaction. Each tier MUST provide complete value while naturally leading users toward richer capabilities.

### P5. Transform Consumption Into Accessible Knowledge

Every saved video MUST become part of a queryable knowledge base that transforms passive YouTube consumption into active learning. The system MUST maintain source traceability, enable cross-video insight synthesis, and support natural language knowledge retrieval without overwhelming users with complexity.

## Design Constraints

### Core Architecture

- The extension operates as a personal knowledge management system for a single user, functioning gracefully offline with local-first data persistence.
- All AI processing MUST occur locally via Ollama, with no data transmission to external AI services.
- Architecture MUST use vanilla JavaScript with zero build tools, preserving the successful migration from TypeScript while maintaining sophisticated functionality.

### User Experience Tiers

- **Tier 1 (Basic)**: Manual organization and search without AI dependencies - MUST provide complete value independently.
- **Tier 2 (AI Enhanced)**: Automatic tagging, summarization, and categorization via local AI - MUST gracefully degrade when AI unavailable.
- **Tier 3 (Advanced Intelligence)**: Conversational knowledge queries and cross-video synthesis - MUST build naturally from Tier 2 capabilities.

### Technical Boundaries

- Visual design MUST maintain minimalist elegance with consistent interface language across all contexts (capture popup, side panel, management dashboard, chat interface).
- YouTube integration MUST be non-intrusive, adapting to layout changes while preserving seamless video capture workflow.
- Data storage MUST use IndexedDB with clear migration paths for potential future cloud sync options.
- All 8 converted services (DynamicSummarizer, ConnectionDiscovery, SimilarityMatcher, etc.) MUST maintain original sophistication in vanilla JavaScript form.

## Development Workflow

- Plan work in small, reviewable slices that each deliver user-perceivable knowledge management improvements within the three-tier enhancement strategy.
- Document AI behaviors, prompt templates, and graceful degradation paths for each tier before implementation, ensuring offline functionality remains intact.
- Validate complete user journeys from YouTube video discovery through knowledge retrieval in actual browser extension context before declaring work complete.
- Maintain sophisticated AI service architecture (2000+ lines) using vanilla JavaScript for instant edit-reload-test cycles without compilation overhead.
- Test all three experience tiers directly in Chrome extension environment using chrome://extensions/ load unpacked, ensuring seamless tier transitions.
- Preserve and enhance the converted TypeScript functionality while maintaining zero build complexity and instant development feedback.
- Document learning patterns, AI prompt effectiveness, and user knowledge synthesis outcomes in project specifications for continuous improvement.

## Governance

- This constitution supersedes conflicting process guidance within the repository.
- Amendments require recording rationale, updating dependent templates, and bumping the version in semantic order (MAJOR for breaking changes, MINOR for new principles or sections, PATCH for wording clarifications).
- Compliance reviews occur whenever plans, specs, or tasks are created; each MUST reference the principles that shaped decisions.
- Ratification or amendment dates MUST be stored in ISO format and updated alongside version bumps.

**Version**: 3.0.0 | **Ratified**: 2025-10-08 | **Last Amended**: 2025-10-13

**Migration Notes**: Successfully converted from TypeScript + React + Vite to pure vanilla JavaScript (October 2025). All 8 core services (2000+ lines) converted while preserving sophisticated AI-powered knowledge management functionality. Zero build tools required - direct Chrome loading enabled. Constitution updated to reflect YouTube Knowledge Shelf vision with three-tier progressive enhancement strategy.
