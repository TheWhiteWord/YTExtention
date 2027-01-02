# YouTube Knowledge Shelf: UI redesign handoff (DRAFT)

## 0. Read this first: the rules for agents
**These mockups are a draft of direction, layout and style. They are not a complete inventory of the app.**

1. **Never remove, hide or simplify existing functionality, data or settings because it is missing from a mockup.** The current app is the source of truth for behavior.
2. **Before changing a screen, list everything the current version does** (fields, buttons, filters, settings, shortcuts, states, data shown). Compare it with the mockup.
3. **For each item the mockup does not cover, stop and ask me.** Say what it is, where it is in the code, and give options: (a) integrate it, with a proposed placement in this style, (b) redesign it, (c) remove or defer it. Recommend one.
4. **Also ask before adding behavior** the app does not have today (see section 7).
5. Work one panel or page at a time. Show me the inventory and questions, wait for my answers, then build.
6. Where this file and the mockups disagree with the code or the brief, ask.

Use this format:

| Existing item | Where in code | In mockup? | Proposal | My decision |
|---|---|---|---|---|

### Gaps already known (not exhaustive)
- **Tags:** shown only in the save form and open video. Cards, filtering and editing need a decision. Same for categories.
- **Library:** watch status filter, sorting, recent items, delete from the list and bulk actions are not drawn.
- **Settings:** the real settings are more complex than the mockup (providers, models, preferences, stats, import/export, updates, connection troubleshooting).
- **Chat/agent:** sources under answers, copy actions, keyboard shortcuts, command parameters, depth choice and command history need checking.
- **Collections:** rename, delete and duplicate handling are not drawn.
- **Video detail:** other metadata, editing and unsaved changes are not drawn.

## 1. Structure
- **Side panel (about 360px):** all AI work. Save flow, chat and agent actions in one thread, history.
- **Full page library:** browsing, organizing, reading, settings. **No AI controls.**
- The panel stays open beside the library. The library must adapt to the remaining width (check 900 to 1100px).
- Top tabs: **Videos** and **Studies**, plus Settings. No left sidebar, no side preview.
- **Collections** are groupings (filter chips on Videos). **Studies** are content made from several videos and may cross collections. Keep them visually distinct.
- Opening a video or study replaces the library area, with a Back control that restores scroll and filters.

## 2. Style: "Faded tape"
| Token | Value |
|---|---|
| Page background | #3f6668 (white text on it) |
| Ink | #1d2f30 |
| Card | #f3efe2 |
| Accent | #dda596 |
| Panel background | #d8ba7a (ink text) |
| Collection colors | #a3bdb6, #dcc591, #d5ab9e |
| Border / radius | 2px solid ink / 8px; chips are pills |
| Shadow | 4px 4px 0 #2a4748 |
| Font | Rubik 400 and 700, bundled locally (no remote fonts in the extension) |
| Type sizes | 28 page title, 18 heading, 14/1.4 body, 13 chip, 12 meta |
| Spacing | 10 to 18px gaps, page padding 22px 28px, panel padding 16px |

Collection colors must repeat predictably for more than three collections; never rely on color alone (keep the name).
Video cards use real YouTube thumbnails; the colored blocks are placeholders. The grid is 3 columns in the mockup; make it responsive.

## 3. Components
Video card, study card (with source thumbnails), chip/filter, primary button, panel context header, message, action progress card, review card, state card (title, explanation, next step), composer, drop zone.

## 4. Flows
**Save (keep the current steps and outcomes):** detect video, form (collection required; tags, notes, AI guidance optional), generate with progress and cancel, review, save, success. Keep already-saved, non-YouTube, validation, no-transcript, AI-unavailable, failure, partial-result and close-during-generation behavior.

**Chat and agent:** one composer and one history. Actions start from chips or natural language; keep current command capabilities. Progress shows as named stages inside the thread. Results offer follow-ups such as Save as study.

**Panel and library**
- The panel follows the video or study being viewed.
- Drag a video card onto the panel to add it to the chat. Added items stay while browsing and can be removed.
- Type @ to add a video or collection (keyboard alternative to dragging).
- Also agreed in discussion, not in the final mockups: tick several videos then "Add to chat"; select text in a study and ask about it from the panel; a source in an answer highlights the video or opens YouTube at that time.

## 5. Accessibility and safety
Keyboard access to everything, visible focus, labels on controls, announce progress and streamed answers politely, respect reduced motion. Treat model output and video text as untrusted: no unsafe HTML. Confirm destructive actions.

## 6. Technical notes
- Target stack is TypeScript + Vite + Svelte; the repo is currently vanilla JavaScript. **Ask before starting the migration** and propose how to do it in steps.
- Manifest V3, no remote code.
- Chrome opens the side panel only after a user action. Opening the library from a bookmark needs a "Show panel" button.
- Do not assume the extension can set the panel width.

## 7. Needs a feasibility check or my approval
- Drag and drop between the library tab and the side panel: **prototype this first**. Fallback: tick and "Add to chat".
- Library telling the panel what is open or selected (messaging).
- One chat history across today's separate chat and agent histories (likely storage and migration work; existing history must not be lost).
- Possibly new behavior: "Save without summary", "Find related", Retry/Continue on partial answers, meaning-based library search (embeddings exist; confirm), @ mentions, bulk move, text-selection questions.

## 8. Suggested order
1. Inventory of the whole current app, and questions.
2. Drag and drop and messaging prototype.
3. Style tokens and components.
4. Panel: save flow. 5. Panel: unified chat. 6. Library: videos and detail. 7. Studies. 8. Settings and states.

A screen is done when every inventory item has a decision, its states work, and it works by keyboard.
