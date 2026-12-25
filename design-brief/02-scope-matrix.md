# 02 — Scope / Feature Inventory

Purpose: separate what must keep working from what the designer is free to change. This is a working inventory from the current app; correct anything that is outdated or out of scope.

Legend: **P** = preserve behavior/outcomes, container/presentation may change. **F** = free to rethink. **?** = needs a decision.

## Save

- **Current behavior:** On a YouTube video page, the side panel detects the current video and loads a save form with metadata (title/channel/thumbnail), required collection selection, optional tags/notes/AI guidance, validation, generation/progress, preview/confirmation, and save. Handles already-saved and non-YouTube states.
- **Save:** P for steps/outcomes and edge cases. **F** for container (modal/wizard/inline), layout, components, visual style.
- **Edge cases:** no YouTube context; already saved; required collection missing; AI unavailable; no transcript; generation failure/partial results; user closes panel during generation; duplicate save.

## Library / browse

- **Current behavior:** List of saved videos with search/filter by collection/watch status, sorting, recent items, video cards, open detail, delete. Some filtering currently happens in the UI.
- **Save:** F. The underlying data and core actions remain.
- **Edge cases:** empty library; many items; no search results; deleted item; loading/error states; large-library performance.

## Search

- **Current behavior:** Search interface/results, possibly separate from or within Library. Exact current placement should be confirmed.
- **Save:** F, but search/filter behavior and results should remain useful.
- **Edge cases:** no matches; query errors; empty state; combined filters.

## Detail / edit

- **Current behavior:** Detail view for a video with metadata, notes/tags/collections, actions, and editing; preview/confirmation patterns exist elsewhere.
- **Save:** F for layout/presentation. Preserve the ability to inspect and edit core entry data and related actions.
- **Edge cases:** missing fields; pending AI state; unsaved changes; delete/confirm; long content.

## Collections

- **Current behavior:** Create/list/select collections; assign videos to collections; collection filters. Exact CRUD/UI details should be confirmed.
- **Save:** F.
- **Edge cases:** empty collections; duplicate/rename/delete; collection with many videos; required collection on save.

## Studies

- **Current behavior:** Studies list/view and a full-page study viewer. Studies can be created/saved from chat/agent actions.
- **Save:** F for presentation and IA. Preserve the ability to view/use studies; the full-page/larger view is a useful precedent.
- **Edge cases:** empty studies; long content; missing sources/videos; study viewer state/loading.

## Settings

- **Current behavior:** Connection/AI provider/endpoint status and settings, preferences, stats, import/export, updates/connection troubleshooting, etc. Exact list should be confirmed.
- **Save:** F.
- **Edge cases:** AI offline; invalid endpoint; import/export errors; missing data; destructive actions.

## Chat

- **Current behavior:** Natural-language chat with streaming responses, sources/context, session/history, commands (e.g. save study), markdown rendering, errors/offline states.
- **Save:** P for capabilities. **F** for presentation, layout, command syntax, and how it combines with Agent.
- **Edge cases:** AI offline; no relevant videos; no transcript; streaming interruption; long conversation; malformed/model output; context selection.

## Agent / analysis

- **Current behavior:** Command-based analysis entry (`/analyze`, `/compare`, `/gaps`) with progress stages, results, depth options, command history, and actions such as saving a study. Treat these as capabilities, not necessarily as a required UI syntax.
- **Save:** P for capabilities. **F** for presentation, command syntax, progress presentation, and how it combines with Chat.
- **Edge cases:** invalid/missing parameters; AI unavailable; partial/failed analysis; long-running work; large results; saving results; context/selection.

## Combined Chat + Agent

- **Current state:** two separate entry points/modes with separate histories/command histories.
- **Save:** P for all current functionalities in one chat. **F** for IA, integration model, history/context model, action presentation, and command/natural-language entry.
- **Decision needed:** which functionalities are definitely in scope, what should be deferred/dropped, and whether any current command syntax must remain (see `07-open-questions.md`).

## Global / cross-cutting

- **Keyboard shortcuts:** current chat/input shortcuts etc. **F** unless a shortcut is important to preserve; document any must-keep shortcuts.
- **Import/export:** **F**, but preserve data safety and clear success/error states.
- **Stats/dashboard:** **F** if present; preserve useful metrics if kept.
- **Accessibility:** required, not a style choice.
- **Performance:** required, especially large libraries and AI streams.
- **Responsive/side panel:** required; ~360px side panel plus possible larger/full-page views.
- **Data/state:** one chat/history/context concept for the combined experience; current chat/agent state is separate. Designer should propose a coherent model; implementation details are for developers.

## Current implementation notes for context

- Save flow and much of the UI are implemented as tab modules with DOM-coupled code; the visual design is not a constraint, but the behavior inventory above should be treated as the source of truth.
- Chat currently streams text and handles sources/actions; Agent currently emits progress stages/results and is command-driven.
- The backend exposes a large set of message actions; the designer does not need to know all of them, but `04-constraints-and-feasibility.md` should summarize what the UI can assume and what would need new support.
- The current design uses a CSS design system, ad-hoc components, and some inline styles. That is not a requirement to keep; it is a signal that visual/component structure is open.
