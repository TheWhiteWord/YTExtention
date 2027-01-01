import {
  agentCommandLabel,
  chatSourcesFromCards,
  type AgentCommand,
  type ChatBlock,
  type ChatSource,
} from './chatModel';
import type { SummaryDepth } from '../settings/preferencesModel';
import type { StudyDraftState } from '../../shared/studyDraft';

export type ChatMessage = {
  role: 'user' | 'assistant';
  text: string;
};

export type ChatSessionState = {
  messages: ChatMessage[];
  blocks: ChatBlock[];
  pending: boolean;
};

// What a finished reply looks like when it reaches the session: either the
// normalized sources (api/chat.ts) or the raw backend cards (mapped here).
export type ChatReplyResult = {
  message?: string | null;
  cards?: readonly unknown[];
  sources?: readonly ChatSource[];
};

export type ChatSessionView = {
  thread: readonly ChatBlock[];
  sending: boolean;
};

export function createChatSession(): ChatSessionState {
  return { messages: [], blocks: [], pending: false };
}

export function appendUserMessage(state: ChatSessionState, text: string): ChatSessionState {
  const trimmed = text.trim();
  if (!trimmed) return state;

  return {
    ...state,
    messages: [...state.messages, { role: 'user', text: trimmed }],
    blocks: [...state.blocks, { type: 'user', text: trimmed }],
  };
}

export function beginAssistantReply(state: ChatSessionState): ChatSessionState {
  if (state.pending) return state;

  // The empty answer block is the streaming target chunks append into.
  return {
    ...state,
    pending: true,
    blocks: [...state.blocks, { type: 'answer', text: '' }],
  };
}

export function appendChunk(state: ChatSessionState, chunk: string): ChatSessionState {
  if (!state.pending || chunk.length === 0) return state;

  const blocks = [...state.blocks];
  const lastIndex = blocks.length - 1;
  const last = blocks[lastIndex];
  if (!last || last.type !== 'answer') return state;

  blocks[lastIndex] = { ...last, text: last.text + chunk };
  return { ...state, blocks };
}

export function finalizeReply(state: ChatSessionState, result: ChatReplyResult): ChatSessionState {
  const blocks = [...state.blocks];
  const lastIndex = blocks.length - 1;
  const last = blocks[lastIndex];

  // Streamed chunks win; result.message is the fallback when nothing streamed.
  const streamed = last?.type === 'answer' ? last.text : '';
  const text = streamed || (typeof result.message === 'string' ? result.message : '');
  const sources = result.sources ?? chatSourcesFromCards(result.cards ?? []);

  const answer: ChatBlock = {
    type: 'answer',
    text,
    ...(sources.length > 0 ? { sources: [...sources] } : {}),
    actions: ['Copy'],
  };
  if (last?.type === 'answer') {
    blocks[lastIndex] = answer;
  } else {
    blocks.push(answer);
  }

  return {
    ...state,
    blocks,
    messages: text ? [...state.messages, { role: 'assistant', text }] : state.messages,
    pending: false,
  };
}

export function failReply(state: ChatSessionState, message: string): ChatSessionState {
  const blocks = [...state.blocks];
  const lastIndex = blocks.length - 1;
  const last = blocks[lastIndex];

  const stateBlock: ChatBlock = {
    type: 'state',
    title: 'AI is not reachable',
    text: message,
    actions: ['Try again'],
  };
  // An empty placeholder answer is replaced by the honest error state instead
  // of lingering as a blank card above it.
  if (last?.type === 'answer' && last.text === '') {
    blocks[lastIndex] = stateBlock;
  } else {
    blocks.push(stateBlock);
  }

  return { ...state, blocks, pending: false };
}

// What a finished agent run hands to the session: the normalized title/items
// from api/chat.ts plus the run metadata the study card shows (design §4).
// All optional — the reducer falls back honestly.
export type AgentRunResult = {
  title?: string | undefined;
  items?: readonly string[] | undefined;
  content?: string | null | undefined;
  sources?: readonly ChatSource[] | undefined;
  // The pipeline's own tags/category; threaded onto the result block so
  // 'Save as study' and the shared draft keep them.
  tags?: readonly string[] | undefined;
  category?: string | null | undefined;
  mode?: AgentCommand | undefined;
  depth?: SummaryDepth | undefined;
  // The original agent command string, kept verbatim for the draft's
  // Regenerate (quick actions pass the built command, '/' the raw message).
  command?: string | undefined;
};

// Hidden power shortcuts: a composer message starting with '/' routes to the
// agent endpoint; the command name is the first word after the slash.
export function parseSlashCommand(message: string): string | null {
  const match = /^\/(\w+)/.exec(message.trim());
  return match?.[1] ?? null;
}

export function beginAgentRun(
  state: ChatSessionState,
  run: { command: string; depth: SummaryDepth },
): ChatSessionState {
  if (state.pending) return state;

  // The empty progress block is the target progress events update in place.
  return {
    ...state,
    pending: true,
    blocks: [
      ...state.blocks,
      {
        type: 'progress',
        title: `${agentCommandLabel(run.command)} — ${run.depth} depth`,
        steps: [],
        command: run.command,
      },
    ],
  };
}

export function updateAgentProgress(
  state: ChatSessionState,
  event: { label: string; progress?: number | undefined },
): ChatSessionState {
  if (!state.pending) return state;

  const blocks = [...state.blocks];
  const lastIndex = blocks.length - 1;
  const last = blocks[lastIndex];
  if (!last || last.type !== 'progress') return state;

  const label = event.label.trim();
  if (!label) return state;

  const steps = [...last.steps];
  const current = steps[steps.length - 1];
  if (current && current.label === label) {
    // Repeated ticks for the same stage keep it active rather than stacking
    // duplicate steps.
    steps[steps.length - 1] = { ...current, status: 'active' };
  } else {
    // A new stage starts: the previous one is done.
    if (current) {
      steps[steps.length - 1] = { ...current, status: 'done' };
    }
    steps.push({ label, status: 'active' });
  }

  blocks[lastIndex] = { ...last, steps };
  return { ...state, blocks };
}

export function finalizeAgentRun(
  state: ChatSessionState,
  result: AgentRunResult,
): ChatSessionState {
  const blocks = [...state.blocks];
  const lastIndex = blocks.length - 1;
  const last = blocks[lastIndex];

  // Fall back to the command label when the backend result carries no title.
  const fallbackTitle =
    last?.type === 'progress' && last.command ? agentCommandLabel(last.command) : 'Result';
  const resultBlock: ChatBlock = {
    type: 'result',
    title: result.title ?? fallbackTitle,
    items: [...(result.items ?? [])],
    // The generated content 'Save as study' persists (design §4); absent when
    // the run produced no text at all.
    ...(result.content ? { content: result.content } : {}),
    ...(result.sources && result.sources.length > 0 ? { sources: [...result.sources] } : {}),
    // The pipeline's tags/category ride along for 'Save as study'; omitted
    // when the run carried none so the backend keeps its own defaults.
    ...(result.tags && result.tags.length > 0 ? { tags: [...result.tags] } : {}),
    ...(result.category ? { category: result.category } : {}),
    // Study-card metadata (design §4); the card renders its own fixed actions,
    // so the block carries no actions list of its own.
    ...(result.mode ? { mode: result.mode } : {}),
    ...(result.depth ? { depth: result.depth } : {}),
    ...(result.command ? { command: result.command } : {}),
  };
  if (last?.type === 'progress') {
    blocks[lastIndex] = resultBlock;
  } else {
    blocks.push(resultBlock);
  }

  return { ...state, blocks, pending: false };
}

export function failAgentRun(state: ChatSessionState, message: string): ChatSessionState {
  const blocks = [...state.blocks];
  const lastIndex = blocks.length - 1;
  const last = blocks[lastIndex];

  const stateBlock: ChatBlock = {
    type: 'state',
    title: 'AI is not reachable',
    text: message,
    actions: ['Try again'],
  };
  // A failed run replaces its progress block so no half-finished step list
  // lingers above the honest error state.
  if (last?.type === 'progress') {
    blocks[lastIndex] = stateBlock;
  } else {
    blocks.push(stateBlock);
  }

  return { ...state, blocks, pending: false };
}

// Fields a study-card action may patch onto a result block. The `| undefined`
// form lets a patch clear a field (e.g. studyId when a draft reopens).
export type ResultStudyPatch = {
  studyState?: StudyDraftState | undefined;
  studyId?: string | undefined;
  title?: string | undefined;
  content?: string | undefined;
  draftKey?: string | undefined;
};

function patchResultBlock(
  state: ChatSessionState,
  index: number,
  patch: ResultStudyPatch,
): ChatSessionState {
  const block = state.blocks[index];
  if (!block || block.type !== 'result') return state;
  const blocks = [...state.blocks];
  // Conditional spreads keep exactOptionalPropertyTypes honest: title stays
  // required, and only a present `studyId` key clears the field.
  blocks[index] = {
    ...block,
    ...(patch.studyState !== undefined ? { studyState: patch.studyState } : {}),
    ...('studyId' in patch ? { studyId: patch.studyId } : {}),
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.content !== undefined ? { content: patch.content } : {}),
    ...(patch.draftKey !== undefined ? { draftKey: patch.draftKey } : {}),
  };
  return { ...state, blocks };
}

// Study-card actions (design §4): the result block mirrors the shared study
// draft so chat and the study preview page stay in sync. All are immutable
// no-ops when the index does not point at a result block.
export function setDraftKey(state: ChatSessionState, index: number, key: string): ChatSessionState {
  const block = state.blocks[index];
  if (!block || block.type !== 'result') return state;
  return patchResultBlock(state, index, {
    draftKey: key,
    studyState: block.studyState ?? 'open',
  });
}

export function markResultStudySaved(
  state: ChatSessionState,
  index: number,
  studyId: string,
): ChatSessionState {
  return patchResultBlock(state, index, { studyState: 'saved', studyId });
}

export function markResultDismissed(state: ChatSessionState, index: number): ChatSessionState {
  return patchResultBlock(state, index, { studyState: 'dismissed' });
}

// Draft changes arrive keyed (chrome.storage.session), not indexed: find the
// result block that owns the draft and mirror the draft fields onto it —
// regenerated drafts replace title/content. No matching block (the thread
// moved on, or the draft was written before the key was attached) is a no-op.
export function markResultStudyState(
  state: ChatSessionState,
  draftKey: string,
  patch: ResultStudyPatch,
): ChatSessionState {
  const index = state.blocks.findIndex(
    (block) => block.type === 'result' && block.draftKey === draftKey,
  );
  if (index < 0) return state;
  return patchResultBlock(state, index, patch);
}

export function selectChatView(state: ChatSessionState): ChatSessionView {
  const last = state.blocks[state.blocks.length - 1];
  // Once chunks stream in, the answer block itself shows progress; the
  // separate pending indicator only covers the wait for the first chunk. An
  // agent run's progress block is likewise its own indicator.
  const streaming =
    state.pending &&
    (last?.type === 'progress' || (last?.type === 'answer' && last.text.length > 0));
  return { thread: state.blocks, sending: state.pending && !streaming };
}
