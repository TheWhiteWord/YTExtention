# 07 — Deliverables and Evaluation Criteria

## What the designer should produce

Aim for **2–4 distinct concepts**, not variations of one direction. Each concept should be understandable without a long verbal explanation.

For each concept:

1. **Thesis / one-line premise** — what this direction is and why it might work.
2. **Information architecture / navigation** — tabs/views, how the user moves, where the full-page/larger view fits.
3. **Key screens** — at minimum:
   - Save flow (start, form, progress, preview/confirm, success/edge states as relevant);
   - Library/browse;
   - detail/study view;
   - combined Chat + Agent conversation/action experience;
   - Settings or a representative settings view.
4. **Core flows** — 2–3 short user journeys, including saving and using the combined chat/agent capability.
5. **States** — loading, empty, error/offline, partial AI results, long-running actions, and success where relevant.
6. **Visual direction** — layout, spacing, typography/color/icon language at a level that is understandable; not necessarily final polished art for every screen.
7. **What it preserves / changes** — explicitly call out Save-flow preservation and what is rethought.
8. **Tradeoffs / risks / feasibility** — build/backend implications, side-panel width, performance, accessibility, and what would need new support.
9. **Recommendation** — if the concept is the preferred direction, why; what you would change.

Format: Figma/PDF/screenshots/clickable prototype as appropriate. Low-fidelity wireframes for all concepts; a clickable/interactive prototype or higher-fidelity treatment for the top concept(s). Static screenshots alone are weak for flows/progress.

## Evaluation criteria

Use these to compare concepts:

- **Save friction/clarity:** Can a user recognize the video, complete the required choice, see progress, confirm, and understand the result?
- **Navigation/clarity:** Is it obvious where to go and what changed?
- **Library scanning:** Can users find/open videos comfortably, including with many items?
- **Detail/study comfort:** Does the larger/full-page view feel useful and contextual?
- **Combined chat/agent:** Is it clear how to start a question vs an action, how progress/results appear, and how follow-ups work?
- **Visual coherence:** Does the direction feel intentional and consistent across screens?
- **Accessibility/responsive:** Does it work keyboard-first, with clear states, in a narrow side panel and a larger view?
- **Feasibility:** Is it buildable with the current backend/constraints, or does it clearly flag new work?
- **Distinctness:** Are the concepts genuinely different, or just visual variations?

## Prototype / test tasks

Ask for a prototype that can be used for tasks like:

- Save a video from a YouTube page (simulated), including collection selection and AI/progress/preview where relevant.
- Find and open a video in the library.
- Filter/browse by collection or another attribute.
- Open and read a study / full-page view.
- Ask the combined chat a question and run/observe an analysis/action.
- Encounter and recover from an error/offline/empty state.

Evaluate the tasks, not only the visuals.

## Output expectations

- Include assumptions/open questions explicitly.
- Do not hide backend/feasibility dependencies.
- If a concept requires new backend/data work, call it out and indicate rough risk.
- A recommendation is welcome, but leave room for the user to choose or merge ideas.

## Stack context

The new UI is implemented with **TypeScript + Vite + Svelte**; the designer is not implementing. Feasibility notes should be judged against that context, while recognizing that the backend and content scripts remain vanilla JavaScript. Do not propose stack-specific visual/component decisions; flag any concept that would require a different stack/build approach.
