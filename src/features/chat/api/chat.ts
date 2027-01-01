import { bridge } from '../../../shared/bridge/bridge';
import { chatSourcesFromCards, type AgentCommand, type ChatSource } from '../chatModel';
import type { ChatMessage } from '../chatSession';
import type { SavableVideo } from '../savableVideo';
import type { SummaryDepth } from '../../settings/preferencesModel';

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

export type NormalizedAgentResult = {
  status: string;
  title?: string | undefined;
  items?: string[] | undefined;
  // The untouched backend payload; richer renderers (e.g. Save as study)
  // read the fields the compact result block does not show.
  raw: unknown;
};

export type AgentCommandResult =
  | { ok: true; result: NormalizedAgentResult }
  | { ok: false; kind: 'not-connected' | 'error'; message: string };

export type AgentCommandHandlers = {
  onProgress?: (event: { label: string; progress?: number | undefined }) => void;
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

// Command-string construction for the agent backend, verified against
// services/PipelineOrchestrator.js _parseCommand: a bare `/analyze --depth=…`
// throws MISSING_PARAMETERS, a leading bare id is read as `topic` (not
// videoIds), and only the `<id> "<topic>"` form yields both. Quote characters
// are stripped from the title because the parser's quote regex cannot nest
// them; commas are safe inside the quoted topic.
export function buildAgentCommand(
  command: AgentCommand,
  video: SavableVideo,
  depth: SummaryDepth,
): string {
  const title = video.title.replace(/["']/g, '');
  if (command === 'gaps') {
    // The gaps parser reads everything after the command as the domain topic
    // and ignores video ids, so only the quoted title goes in.
    return `/gaps "${title}" --depth=${depth}`;
  }
  const id = video.videoEntryId ?? video.youtubeId;
  return `/${command} ${id} "${title}" --depth=${depth}`;
}

function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const items = value.filter(
    (item): item is string => typeof item === 'string' && item.trim().length > 0,
  );
  return items.length > 0 ? items : null;
}

function contentLines(value: unknown): string[] | null {
  if (typeof value !== 'string') return null;
  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines.length > 0 ? lines : null;
}

// The background responds with untrusted JSON; normalize defensively and
// return null when there is no usable result at all.
function normalizeAgentResult(raw: unknown): NormalizedAgentResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  // The pipeline nests its payload under `result` (the legacy sidepanel reads
  // `result.result || result`); accept both shapes.
  const inner =
    record.result && typeof record.result === 'object'
      ? (record.result as Record<string, unknown>)
      : record;

  const normalized: NormalizedAgentResult = {
    status: typeof record.status === 'string' ? record.status : 'unknown',
    raw,
  };
  if (typeof inner.title === 'string' && inner.title.trim().length > 0) {
    normalized.title = inner.title;
  }
  // Prefer the backend's own lists; content lines are the fallback so a
  // text-only result still renders something real.
  const items = stringList(inner.items) ?? contentLines(inner.content) ?? stringList(inner.tags);
  if (items) {
    normalized.items = items;
  }
  return normalized;
}

// A failed status or an error payload marks a failed run, not a renderable
// result. Success statuses vary ('completed' from the pipeline, 'success'
// elsewhere), so only the explicit failure shapes are treated as failures.
function agentFailureMessage(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  const errorRaw = record.error;
  if (errorRaw && typeof errorRaw === 'object') {
    const message = (errorRaw as Record<string, unknown>).message;
    if (typeof message === 'string' && message.trim().length > 0) return message;
  }
  if (record.status === 'failed') {
    return typeof record.message === 'string' && record.message.trim().length > 0
      ? record.message
      : 'The agent command failed.';
  }
  return null;
}

export async function sendAgentCommand(
  command: string,
  context: ChatContextPayload,
  handlers?: AgentCommandHandlers,
): Promise<AgentCommandResult> {
  // Agent progress arrives as bridge stage events while the request is in flight.
  const unsubscribe = bridge.subscribeEvents((event) => {
    if (event.type === 'stage' && event.id === 'agent') {
      handlers?.onProgress?.({
        label: event.label,
        ...(typeof event.progress === 'number' ? { progress: event.progress } : {}),
      });
    }
  });

  try {
    // Same envelope as execute-chat: the bridge reads data, so the agent
    // result lives at data.result.
    const response = await bridge.request<{ result?: unknown }>('execute-agent-command', {
      command,
      context,
    });

    if (!response.ok) {
      if (response.error.code === 'BRIDGE_NOT_CONNECTED') {
        return { ok: false, kind: 'not-connected', message: response.error.message };
      }
      return { ok: false, kind: 'error', message: response.error.message };
    }

    const raw = response.data?.result;
    const result = normalizeAgentResult(raw);
    if (!result) {
      return { ok: false, kind: 'error', message: 'The agent response did not include a result.' };
    }
    const failure = agentFailureMessage(raw);
    if (failure) {
      return { ok: false, kind: 'error', message: failure };
    }
    return { ok: true, result };
  } finally {
    unsubscribe();
  }
}
