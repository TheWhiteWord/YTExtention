import { chatSourcesFromCards, type ChatBlock, type ChatSource } from './chatModel';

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

export function selectChatView(state: ChatSessionState): ChatSessionView {
  const last = state.blocks[state.blocks.length - 1];
  // Once chunks stream in, the answer block itself shows progress; the
  // separate pending indicator only covers the wait for the first chunk.
  const streaming = state.pending && last?.type === 'answer' && last.text.length > 0;
  return { thread: state.blocks, sending: state.pending && !streaming };
}
