# 08 — Open Questions and Assumptions

Use this file to track decisions, assumptions, and anything the designer should validate. Update it as answers arrive.

## Decisions already made

- Save flow: same steps/outcomes; container is free.
- Chat + Agent: one chat surface with all current functionalities; integration approach is open.
- Everything else is free to rethink, including current visual style, tabs, and layout.
- The designer is not implementing.

## Important questions

### Chat + Agent

1. Which current Chat and Agent functionalities are definitely in scope? (e.g. natural-language Q&A, sources/context, streaming, analysis/compare/gaps, progress/results, saving studies, history, commands.)
2. Anything that should be deferred, dropped, or handled differently in the first version?
3. Must the current slash-command syntax remain, or are natural language/actions/command palette acceptable/ preferable?
4. What counts as an “action” in the combined chat? Inline result, expandable panel, separate view, etc. — the designer should propose options.
5. How should history/context work so it feels like one chat rather than two modes?
6. Should actions be discoverable in the input/command palette, suggested after results, or both?

### Save flow

7. Confirm the exact current steps/outcomes and any edge cases that must remain (already saved, non-YouTube, no transcript, AI unavailable, partial results, closing during generation).
8. Is there any reason to keep popups/modals specifically, or is any container acceptable? (Current brief says any container is acceptable unless told otherwise.)
9. Should the Save flow remain a single focused surface, or can it become a multi-step wizard/inline flow?

### Scope and IA

10. Which tabs/features must remain recognizable? (Library, Collections, Studies, Settings, etc.)
11. Is the library opening a larger/full-page view (like the current studies view) allowed/encouraged? When should it switch from side panel to fuller view?
12. Are there features to drop/defer in this redesign?
13. Should Studies remain separate, or become a filter/type within Library/Collections?
14. Should Settings remain a top-level surface or be accessible another way?

### Platform / brand

15. Chrome desktop only? Any other browsers/platforms in scope?
16. Any existing brand/logo/colors/fonts/icon assets, or is a visual identity free?
17. Accessibility/localization requirements beyond the usual?
18. Expected side-panel width/resizing behavior and whether a full-page view is a first-class part of the IA.

### Output / process

19. How many concepts do you want (2–3 vs 4)?
20. What format/level of fidelity is expected (wireframes vs clickable prototype vs high-fi)?
21. Timeline/deadline and whether the designer should ask clarifying questions before starting.
22. What does success look like beyond “looks modern” — e.g. faster saving, easier discovery, clearer AI actions?

## Working assumptions (correct if wrong)

- The main surface is a Chrome side panel around 360px, with an optional larger/full-page view.
- The current data/backend can support most existing features; new backend work may be needed for some concepts and should be flagged.
- The designer should propose options rather than a single unchallenged solution.
- The Save flow is the main behavior-preserving exception; everything else is fair game.
- Current visual style is not a constraint; current behavior and technical constraints are.
