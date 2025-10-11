<!--
Sync Impact Report
Version change: none -> 1.0.0
Modified principles: (initial rollout of P1–P5 defined below)
Added sections: Core Principles, Design Constraints, Development Workflow, Governance
Removed sections: None
Templates requiring updates:
- ✅ .specify/templates/plan-template.md (aligned with principles; no changes required)
- ✅ .specify/templates/spec-template.md (aligned with principles; no changes required)
- ✅ .specify/templates/tasks-template.md (aligned with principles; no changes required)
Follow-up TODOs: None
-->
# Working YouTube Chrome Extension Constitution

## Core Principles

### P1. Craft Clean, Maintainable Vanilla JavaScript Code

Every change MUST keep the vanilla JavaScript codebase small, readable, and directly debuggable without build tools so the personal-scale extension stays reliable through rapid iterations. Zero build complexity enables instant development feedback.

### P2. Deliver Consistent, Delightful Interactions

User flows MUST feel familiar, responsive, and accessible across the extension, ensuring a cohesive experience that respects focus time and minimizes friction.

### P3. Honor Local AI Stewardship

AI enhancements MUST run on local Ollama models, preserve user privacy, and clearly state when automation is pending or complete, reinforcing trust in the personal knowledgebase.

### P4. Pursue Simple Power Through Zero Build Complexity

Features MUST start minimal, solve a concrete user problem, and scale in depth through guided prompts or refinements instead of broad, unfocused surface area. Direct vanilla JavaScript enables instant testing and deployment without compilation overhead.

### P5. Preserve Knowledge Integrity

Saved entries MUST remain accurate, traceable to their YouTube sources, and enriched with insights that make rediscovery effortless without overwhelming detail.

## Design Constraints

- The extension operates for a single user and MUST function gracefully offline, syncing externally only when explicitly enabled.
- Data storage MUST favor local-first persistence with explainable migration paths for future sync options.
- Visual design MUST stay lightweight, icon-driven, and adaptable to evolving YouTube layouts.
- Architecture MUST use vanilla JavaScript with zero build tools for instant development and deployment.
- All converted TypeScript services MUST maintain original functionality while eliminating compilation complexity.

## Development Workflow

- Plan work in small, reviewable slices that each deliver user-perceivable improvement or clarity.
- Document AI behaviors, prompts, and fallback paths directly in specs or tasks before coding.
- Validate flows in the browser extension context before declaring work complete.
- Use vanilla JavaScript for instant edit-reload-test cycles without build steps.
- Test directly in Chrome extension environment using chrome://extensions/ load unpacked.
- Preserve all sophisticated functionality while maintaining zero build complexity.
- Capture learnings in project docs to keep personal conventions discoverable.

## Governance

- This constitution supersedes conflicting process guidance within the repository.
- Amendments require recording rationale, updating dependent templates, and bumping the version in semantic order (MAJOR for breaking changes, MINOR for new principles or sections, PATCH for wording clarifications).
- Compliance reviews occur whenever plans, specs, or tasks are created; each MUST reference the principles that shaped decisions.
- Ratification or amendment dates MUST be stored in ISO format and updated alongside version bumps.

**Version**: 2.0.0 | **Ratified**: 2025-10-08 | **Last Amended**: 2025-10-11

**Migration Notes**: Successfully converted from TypeScript + React + Vite to pure vanilla JavaScript (October 2025). All 8 core services (4000+ lines) converted while preserving full functionality. Zero build tools required - direct Chrome loading enabled.
