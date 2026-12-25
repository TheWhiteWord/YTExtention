# 04 — Current IA, Flows, and Chat + Agent Capabilities

Purpose: document the current structure and behavior well enough for the designer to preserve what matters and propose alternatives. This is not a mandate to keep the current structure.

## Current IA (rough)

Main side-panel surfaces:

- **Save** — capture/current video form.
- **Library** — saved videos, search/filter/sort, recent items, open detail.
- **Collections** — collection management/selection.
- **Studies** — studies list/view; current full study viewer is a separate/full-page-style view (`study-viewer.html`).
- **Chat** — chat/agent mode via a mode toggle.
- **Settings** — mostly hidden from the main tab strip; accessible via a settings action.
- **Search** — a search surface/pane; exact relationship to Library should be confirmed.
- **Detail view** — a separate pane/overlay for a selected video.

Current Chat and Agent are presented as one tab with a Chat/Agent mode toggle. They still have separate flows/history/command history in practice. The redesign should make them one chat with all functionalities; the integration approach is open.

## Save flow (preserve steps/outcomes)

1. User is on a YouTube video page and opens the extension/side panel.
2. Extension detects the current video and shows that it can be saved; loads the form with metadata.
3. User selects a required collection and optionally adds tags, notes, and AI guidance.
4. User submits/saves.
5. If AI processing applies, show progress/status.
6. Show preview/confirmation where applicable.
7. Save the entry; show success.
8. Handle already-saved, non-YouTube, validation, no-transcript, AI-unavailable, failure, and partial-result states.

Container is free: modal, wizard, inline section, or another pattern. The sequence and outcomes should remain clear.

## Library / browse flow

1. Open Library.
2. See saved videos/recent items.
3. Search/filter/sort as available.
4. Open a video detail/edit view.
5. Inspect/edit core data; take allowed actions (delete, etc.).
6. Return to list with sensible state.

Important: current filtering may happen client-side after loading items. The designer should think about scale and whether filters/search need to be more explicit/faster; backend/feasibility notes should flag any likely data-layer implications.

## Collections flow

1. View/create/select collections.
2. Assign a video to a collection during save or from detail/edit.
3. Filter/browse by collection.
4. Manage collections (rename/delete/etc.) if exposed.

Preserve the ability to organize and filter by collection; presentation is free.

## Studies flow

1. Open Studies.
2. View available studies.
3. Open a study / full-page study view.
4. Read/review content and associated sources/videos.
5. Return or continue relevant actions.

Preserve study viewing and the useful full-page/larger-view precedent. Presentation and IA are free.

## Settings flow

1. Open Settings.
2. View/change connection, AI/provider, preferences, data/import-export, stats, etc.
3. Handle errors/invalid states and destructive actions carefully.

Presentation is free; preserve safety and clarity.

## Chat flow (current capabilities)

1. User opens Chat.
2. Selects/attaches context if applicable.
3. Sends a natural-language message.
4. Response streams/renders; sources/context may be shown.
5. User can follow up, copy/act, or use commands (e.g. save a study).
6. Handle offline/AI errors, no matches/no transcript, long conversations, and streaming interruption.

## Agent flow (current capabilities)

1. User opens Agent mode / enters a command.
2. Current commands include analysis actions such as `/analyze`, `/compare`, `/gaps`, with parameters and a depth option.
3. Background/pipeline executes and emits progress stages.
4. Result is displayed, with options/actions such as saving a study.
5. Command history is available in the current UI.
6. Handle invalid/missing parameters, AI unavailable, partial/failed results, and long-running work.

Treat these as capabilities. The designer should not assume the slash-command syntax or the current separate Agent mode must remain.

## Combined Chat + Agent — what must be true

The redesign should result in one chat surface with all current functionalities. The designer should decide/propse how:

- a user starts a normal answer vs an analysis/action;
- actions are triggered (natural language, command palette, buttons, etc.);
- progress/status appears in the conversation;
- results, sources, and follow-ups are presented;
- history/context feels unified;
- actions such as saving a study are discoverable and safe;
- errors/partial results are handled without making it feel like two separate apps.

At least two or three distinct approaches are encouraged. A recommendation with tradeoffs is useful.

## Simple flow sketches

Use boxes/arrows or a text diagram. Keep it high-level:

```text
Save:   YouTube page -> detect/load form -> fill -> submit -> progress -> preview/confirm -> saved/errors
Library: open Library -> browse/search/filter -> open detail -> edit/act -> return
Chat:   open chat -> context? -> send -> stream/respond -> sources/actions -> follow-up
Agent:  open agent/command -> params/depth -> execute -> progress -> result/actions -> save/continue
Combined: one chat -> intent/action selection -> respond or run action -> progress/result -> follow-up
```

The designer should expand these into the concepts they propose.
