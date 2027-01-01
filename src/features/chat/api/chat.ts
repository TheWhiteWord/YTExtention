import { bridge } from '../../../shared/bridge/bridge';
import { chatSourcesFromCards, type ChatSource } from '../chatModel';
import type { ChatMessage } from '../chatSession';
import type { SavableVideo } from '../savableVideo';

export type ChatContextItem = {
  id: string;
  type: 'video';
  title: string;
};

// Matches the legacy sidepanel context shape: history entries carry `content`.
export type ChatContextPayload = {
  items: ChatContextItem[];
  messages: Array<{ role: string; content: string }>;
};

export type NormalizedChatResult = {
  type: string;
  message: string | null;
  sources: ChatSource[];
  studyId?: string;
  error?: { code: string; message: string };
};

export type ChatSendResult =
  | { ok: true; result: NormalizedChatResult }
  | { ok: false; kind: 'not-connected' | 'error'; message: string };

export type ChatSendHandlers = {
  onChunk?: (chunk: string) => void;
};

export function buildChatContext(
  video: SavableVideo | null,
  history: readonly ChatMessage[],
): ChatContextPayload {
  return {
    items: video
      ? [{ id: video.videoEntryId ?? video.youtubeId, type: 'video', title: video.title }]
      : [],
    messages: history.map((entry) => ({ role: entry.role, content: entry.text })),
  };
}

// The background responds with untrusted JSON; normalize defensively and
// return null when there is no usable result at all.
function normalizeChatResult(raw: unknown): NormalizedChatResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  const errorRaw = record.error;
  let error: { code: string; message: string } | undefined;
  if (errorRaw && typeof errorRaw === 'object') {
    const errorRecord = errorRaw as Record<string, unknown>;
    error = {
      code: typeof errorRecord.code === 'string' ? errorRecord.code : 'CHAT_FAILED',
      message:
        typeof errorRecord.message === 'string' ? errorRecord.message : 'The chat request failed.',
    };
  }

  const normalized: NormalizedChatResult = {
    type: typeof record.type === 'string' ? record.type : 'conversation',
    message: typeof record.message === 'string' ? record.message : null,
    sources: chatSourcesFromCards(Array.isArray(record.cards) ? record.cards : []),
  };
  if (typeof record.studyId === 'string' && record.studyId.length > 0) {
    normalized.studyId = record.studyId;
  }
  if (error) {
    normalized.error = error;
  }
  return normalized;
}

export async function sendChatMessage(
  message: string,
  context: ChatContextPayload,
  handlers?: ChatSendHandlers,
): Promise<ChatSendResult> {
  // Streamed chunks arrive as bridge events while the request is in flight.
  const unsubscribe = bridge.subscribeEvents((event) => {
    if (event.type === 'partial' && event.id === 'chat' && typeof event.payload === 'string') {
      handlers?.onChunk?.(event.payload);
    }
  });

  try {
    // The background answers { success, result, data: { result } }; the bridge
    // reads data, so the chat result lives at data.result.
    const response = await bridge.request<{ result?: unknown }>('execute-chat', {
      message,
      context,
    });

    if (!response.ok) {
      if (response.error.code === 'BRIDGE_NOT_CONNECTED') {
        return { ok: false, kind: 'not-connected', message: response.error.message };
      }
      return { ok: false, kind: 'error', message: response.error.message };
    }

    const result = normalizeChatResult(response.data?.result);
    if (!result) {
      return { ok: false, kind: 'error', message: 'The chat response did not include a result.' };
    }
    // An error-typed result is a failed turn, not a renderable answer.
    if (result.type === 'error' || result.error) {
      return {
        ok: false,
        kind: 'error',
        message: result.error?.message ?? result.message ?? 'The chat request failed.',
      };
    }
    return { ok: true, result };
  } finally {
    unsubscribe();
  }
}
