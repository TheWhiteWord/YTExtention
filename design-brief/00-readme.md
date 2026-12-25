# YouTube Knowledge Shelf — UI Redesign Brief

Purpose: give a UI designer everything needed to propose realistic redesign options for the extension side panel, without being anchored to the current visual design.

Status: scaffold. Fill in the placeholders and resolve the open questions before sending to a designer.

## Decisions already made

- **Save flow:** preserve the same steps and user-visible outcomes. The container may change (modal, wizard, inline flow, etc.).
- **Chat + Agent:** these become one chat surface with all current functionalities. The integration/IA solution is intentionally open; the designer should propose and compare approaches.
- **Everything else:** free to rethink, including tabs, layout, navigation, visual style, and how library/studies/settings are presented.
- **Role:** the designer is not implementing. Deliver design concepts and enough specification for a developer to build them.
- **Current implementation stack:** the new side panel is **TypeScript + Vite + Svelte**; the backend and content scripts remain vanilla JavaScript. The designer is not implementing.
- **Constraint:** current visual style is not a requirement. Current behavior, data, and technical constraints are.

## How to use this pack

1. Fill in `01-brief.md` through `07-open-questions.md`.
2. Send the pack to the designer. Ask for distinct concepts, not one mock.
3. Review the concepts against the criteria in `06-deliverables-and-criteria.md`.

This pack intentionally does not include current-state screenshots/recordings or a current-UX walkthrough, so the designer is not anchored to the existing UI. If the designer asks for specific current behavior, provide only the details needed for that question.

If you also need a feasibility/implementation review, add a short `repo-map.md` and `backend-notes.md`. Do not send the whole codebase by default; a one-page architecture map is enough.

## File index

- `00-readme.md` — this file.
- `01-brief.md` — goal, users, success criteria, scope, deliverables.
- `02-scope-matrix.md` — feature-by-feature preserve/free/drop inventory and edge cases.
- `03-flows-and-ia.md` — current IA, main flows, Chat + Agent capabilities, Save sequence.
- `04-constraints-and-feasibility.md` — platform, side panel, performance, accessibility, backend/feasibility notes.
- `05-references-and-direction.md` — feel, brand/assets, what to avoid.
- `06-deliverables-and-criteria.md` — what the designer should produce and how to evaluate it.
- `07-open-questions.md` — decisions still needed and assumptions to validate.
- `repo-map.md` — one-page architecture/entry-point map for design and feasibility review.
- `backend-notes.md` — current backend/data/AI capabilities and where concepts may need new support.
