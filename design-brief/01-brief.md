# 01 — Design Brief

## Project

Redesign the UI for the YouTube Knowledge Shelf Chrome extension. The current product is a side-panel extension for saving YouTube videos, organizing them, managing collections/studies, and asking questions/getting analyses from a local AI setup.

This is a design-only engagement. The designer should not implement the UI or rewrite the backend. The output should be concepts and enough specification for a developer to build them.

## Goal

Make the extension feel more modern, coherent, and pleasant to use while preserving the things that make it useful. The redesign should reduce friction in the main jobs: capturing a video, finding/using videos in the library, working with collections/studies, and getting useful help from the AI.

## Primary users and jobs

- **Savers:** quickly save a video they are watching, with minimal friction and confidence that it was saved correctly.
- **Browser/organizer:** find, review, filter, and organize saved videos and collections.
- **Learner:** review studies/notes and use the AI to explain, compare, or identify gaps in what they know.
- **Power user:** use settings, imports/exports, and advanced features without fighting the interface.

These are working assumptions; validate or correct them in `07-open-questions.md`.

## Success criteria

A good redesign should:

- make saving a video fast, clear, and reliable;
- make the library easy to scan and navigate, even with many items;
- make detail/study views comfortable rather than cramped;
- make the combined chat/agent capability understandable: users should know what they can ask/do, what is happening, and what resulted;
- keep the visual style coherent and modern without sacrificing clarity or accessibility;
- remain realistic to build within the extension/backend constraints.

“Modern” should be defined concretely by the concepts, not assumed to mean a particular visual trend.

## Scope

### Must preserve

- The Save flow’s steps and outcomes:
  1. On a YouTube video page, the extension detects that the current video can be saved and loads the form.
  2. The user can choose a collection (required), add tags/notes/optional AI guidance.
  3. Saving triggers AI generation/progress feedback where applicable.
  4. The user can review/confirm and save.
  5. Success, already-saved, non-YouTube, failure, no-transcript, AI-unavailable, and partial-result states remain understandable.
- All current Chat and Agent functionalities, now delivered as one chat surface.
- Core data and technical constraints (see `04-constraints-and-feasibility.md`).

### Free to change

- Visual style, typography, color, spacing, iconography, and component language.
- Tab structure and information architecture.
- Library layout, including the option to open a larger/full-page view similar to the current studies view.
- Settings and all other non-Save screens.
- How the combined Chat + Agent experience is structured: one tab, a mode inside chat, inline actions, a command/action palette, or another approach. The designer should propose and compare options.

### Out of scope for this design pass

- Rewriting the backend/AI pipelines.
- Deciding final implementation stack/build tooling, unless feasibility notes require a design decision.
- New product features that are not part of the current app, unless clearly proposed as an optional idea with rationale.

## The combined Chat + Agent requirement

The invariant is: **one chat surface containing all current chat and agent functionalities**. The designer is not required to choose a particular integration pattern.

The designer should consider things such as:

- how a user starts a normal answer vs an analysis/action;
- how actions, progress, results, sources, and follow-ups appear inside the same conversation;
- whether actions are inline, expandable, sidebar/panel-based, command-driven, or something else;
- how history/context is managed so it feels like one chat, not two modes;
- how to preserve the current capabilities without preserving the current slash-command syntax unless it proves useful.

Present at least two or three distinct approaches if possible, with tradeoffs. A recommendation is welcome, but the user should be able to choose or merge ideas.

## Save-flow note

The Save flow is the one behavior-preserving exception. Keep the sequence and outcomes; the container is free. The designer may propose a modal, multi-step wizard, inline panel, or another pattern, provided the user can still:

- recognize that the current YouTube video is savable;
- complete the required collection choice and optional fields;
- see AI/progress status where applicable;
- review/confirm before the save is finalized;
- understand success, duplicates, failures, and edge cases.

## Deliverables expected

See `06-deliverables-and-criteria.md` for the exact output format. In short: 2–4 distinct concepts, IA/key screens/flows/states, visual direction, tradeoffs/feasibility, and a recommendation. Low-fi wireframes for all; interactive/high-fi treatment for the top concept(s).

## Implementation context

The new UI is implemented with **TypeScript + Vite + Svelte**; the designer is not implementing. This is context for developers and for judging whether a concept is buildable.

The backend and content scripts remain vanilla JavaScript. Concepts should be buildable within that split; flag any assumption that would require a different stack or build approach.

## Constraints summary

- Chrome extension, primarily a side panel (~360px), with possible larger/full-page views.
- Manifest V3 / no remote code; performance and accessibility matter.
- The design must be buildable with the existing backend or explicitly flag where new support would be needed.
- Current visual design is not a constraint. Current behavior and technical constraints are.
