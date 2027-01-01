import {
  agentCommandLabel,
  chatSourcesFromCards,
  type ChatBlock,
  type ChatSource,
} from './chatModel';
import type { SummaryDepth } from '../settings/preferencesModel';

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
// from api/chat.ts. All optional — the reducer falls back honestly.
export type AgentRunResult = {
  title?: string | undefined;
  items?: readonly string[] | undefined;
  content?: string | null | undefined;
  sources?: readonly ChatSource[] | undefined;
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
    actions: ['Copy', 'Save as study'],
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
