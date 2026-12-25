# 05 — Constraints and Feasibility Notes

Purpose: give the designer the constraints that affect layout/interaction feasibility, without turning the brief into an implementation spec.

## Platform / surface

- Chrome extension, primarily the side panel.
- The current side panel is designed around roughly 360px width; assume a narrow, tall surface. Users may resize/maximize depending on Chrome behavior; design for the narrow case and a larger case.
- A larger/full-page view is allowed/encouraged where useful (the current studies viewer is a precedent). Clarify when the UI should stay in the side panel vs open a fuller view, and how context is preserved.
- Desktop-focused Chrome extension; confirm whether any other platforms/browsers are in scope.
- Manifest V3; no remote code at runtime. Dependencies/assets must be bundled or local.

## Implementation context (not a designer task)

The new UI is implemented with **TypeScript + Vite + Svelte**. The designer is not implementing; this is for feasibility/scope and for developers.

The backend and content scripts remain vanilla JavaScript. Concepts should be buildable within that split; flag any assumption that would require a different stack or build approach. Do not make stack-specific visual/component decisions.

## Behavior / performance

- Saving may involve AI generation/progress; users need clear status, cancellation/failure handling, and confidence about what happened.
- Library/detail views may need to handle many items; scanning, scrolling, search/filter, and performance matter.
- Chat/agent responses may stream; progress/partial results/long-running work need a clear pattern.
- AI may be unavailable/slow; design useful empty/error/offline states rather than only success states.
- Side panel can be closed/reopened; decide what state should persist (draft, selected tab, scroll, chat session) vs reset. This is a UX/design consideration.

## Accessibility

- Keyboard navigation, focus states, readable contrast, screen-reader labels, and accessible controls are required.
- Streaming/changing content should not make screen-reader usage impossible; define how updates/actions are announced.
- Touch/target size is less relevant on desktop, but pointer precision and dense layouts still need care.

## Data / backend feasibility

The designer does not need to implement, but should know what the UI can assume and where new support might be needed.

Current high-level capabilities:

- Local data storage (IndexedDB) for videos, collections, tags/categories, studies, connections, and related records.
- A background service worker that handles app actions and AI orchestration; the UI communicates with it via extension messages and can also import data/AI services in places.
- Local AI via an OpenAI-compatible/Ollama-style endpoint; models/endpoints are configurable.
- AI features include summaries/insights, chat/RAG-style answers, analysis/compare/gaps, embeddings/semantic search, and studies.
- Current Chat and Agent have separate flows/histories; the redesign must unify the experience, not necessarily merge backend pipelines immediately.

Feasibility questions to flag in concepts:

- Does the idea need data the current UI/backend does not provide (e.g. aggregate stats, server-side search/pagination, richer relationships, unified history)?
- Does it need new events/streams (unified progress, action results, cancellation/resume)?
- Does it assume a different data/state model (one chat history/context) that would require backend/storage work?
- Is it buildable within the extension/side-panel constraints, or does it need a full-page/separate surface?

If a concept depends on new backend work, say so clearly and estimate/risk it. The designer should not silently propose something unreachable; conversely, a concept that needs a small backend addition is worth exploring if flagged.

## Security / trust

- AI/model output and user/video-derived content can be untrusted; chat/action rendering must avoid unsafe HTML injection and handle links/media sensibly.
- Destructive actions (delete, import/export, collection changes) need clear confirmation/feedback.
- Do not design UI that implies more data privacy/security than the extension actually provides.

## Visual / brand

- Current visual style is not a constraint.
- Existing brand/logo/color/assets, if any, should be listed in `05-references-and-direction.md`; if none, the designer can propose a direction.
- The design should feel appropriate for a desktop extension side panel: focused, usable, and coherent, not just a generic web page.
