# Chat / agent context design — locked decisions (2027-01-01, user-approved)

Source: orchestrator–user design discussion 2027-01-01. Status: **locked**;
implement in phases (see bottom).

## 1. Side panel = two tabs

- The side panel lands on **Save (autodetect)**; user switches to **Chat**.
- Save tab: brand header + centered auto-detect card (thumbnail/title/channel/
  duration, saved badge) with the whole save flow — progress overlay → preview
  modal → save. On a non-YouTube page: centered "no video detected" state
  (treated as not-a-valid-YT-page, not library content).
- The old top context box is **removed entirely**. Quick actions live under the
  D&D context box in Chat and act on what's in context.

## 2. Context model (explicit, curated — never implicit)

- Chat/agent context comes **only** from the bottom D&D box + `@` mentions in the
  composer. The top box (removed) never injects context.
- Context cards are **thin refs**: `{ type: 'video'|'study', id, title, thumbnail }`.
  The backend resolves full material by id (video entries, studies, transcripts,
  sections) — `executeChat` already consumes `context.items[].id`;
  `execute-agent-command` must be extended to accept and resolve context
  (currently ignores it — phase 3).
- Cards can be dragged from chat source cards (same document, native DnD) and from
  the library pages via a `chrome.storage.session` bridge (dragstart writes the
  ref; side panel drop reads it) or an "Add to context" button — cross-document
  native DnD does not exist.
- Agent results render source cards that can be **pinned into the D&D context**
  (removable).

## 3. Actions

- No always-visible action chips. Contextual quick actions appear under the D&D
  box based on context (e.g. 1 video → Analyze; 2+ → Compare; study present →
  Save-as-study). They send a prepared request carrying the current context.
- `/` commands stay as **hidden power shortcuts** (composer text starting with `/`
  routes to `execute-agent-command`).
- Every tool/action schema has an optional **`instructions`** field the **agent
  fills** (directives like "focus on x", "be short and precise"), plus an
  optional user instruction line in the composer that appears only when needed
  (collapsible; minimized at worst).
- Depth (quick/standard/deep) and directions live in **Settings** only and
  apply to the **next** request (read at execution time).

## Phase order (orchestrator's call)

1. Side panel tab shell + Save/autodetect landing tab; remove top context box.
2. Chat: D&D context box + thin cards + `@` autocomplete + contextual quick
   actions under it; remove action bar & Depth chip from chat.
3. Backend: `execute-agent-command` context pass-through (resolve video/study
   items), composer `/` routing, save-study wiring from chat results; tool
   `instructions` field plumbed into prompts.
4. Library → side panel context bridge (storage.session drag or add-to-context
   button); agent source cards pinnable into context.

## 4. Functional map — what each piece IS and where it belongs (locked 2027-01-01)

The app turns YouTube videos into a searchable knowledge library, and an agent
that creates new knowledge (studies) from it. Functionally:

- **Save/detect (side panel, Save tab)**: capture the current video → AI
  insights (summary + RS sections + category/tags) → preview → persist with
  embeddings. Belongs to the Save tab only.
- **Library / video pages**: browse, search, edit, delete entries.
- **Chat**: conversation + retrieval over YOUR library. Answers cite source
  cards. Context is explicit (D&D box / @).
- **Agent actions** generate NEW knowledge from context videos and produce a
  result block: analyze = deep dive on one video; compare = divergence across
  2+; gaps = what's missing in a domain. They belong to the result flow, not to
  raw context.
- **Studies** are persisted synthesis artifacts (title + content + sources +
  version history). "Save as study" is the END of a pipeline: it attaches to an
  agent RESULT block (content already generated) — never a quick action on raw
  context. Optionally later: "save conversation as study" (chat summary).

Decision: remove `save-study` from the context quick actions; the result block's
"Save as study" sends title + generated content + source ids (+ optional
instructions).
