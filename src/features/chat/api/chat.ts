import { bridge } from '../../../shared/bridge/bridge';
import { chatSourcesFromCards, type AgentCommand, type ChatSource } from '../chatModel';
import type { ChatMessage } from '../chatSession';
import type { SummaryDepth } from '../../settings/preferencesModel';

// Thin context refs, per the locked design: context is explicit (D&D box / @
// mentions) and the backend resolves full material by id.
export type ChatContextItem = {
  id: string;
  type: 'video' | 'study';
  title: string;
};

// Matches the legacy sidepanel context shape: history entries carry `content`.
// `directions` rides along for the backend to consume later (not yet wired).
export type ChatContextPayload = {
  items: ChatContextItem[];
  messages: Array<{ role: string; content: string }>;
  directions?: string[] | undefined;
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
  // The pipeline's own tags/category (AnalysisPipeline._executeAnalyze);
  // 'Save as study' forwards them so the backend does not fall back to
  // tags=[type||'manual'], category=null. Empty when the result carries none.
  tags: string[];
  category: string | null;
  // The generated content 'Save as study' persists (design §4); null when the
  // result carries no text at all.
  content: string | null;
  sources: ChatSource[];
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

// Context is explicit only: the items come from the D&D box / @ mentions, never
// from the detected page video. History entries carry `content` (legacy shape).
// The session-local direction set travels in `directions` only when non-empty,
// so payloads without an active selection keep the legacy shape.
export function buildChatContext(input: {
  items?: readonly ChatContextItem[];
  messages: readonly ChatMessage[];
  directions?: readonly string[];
}): ChatContextPayload {
  const directions = [
    ...new Set((input.directions ?? []).map((direction) => direction.trim()).filter(Boolean)),
  ];
  return {
    items: (input.items ?? []).map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
    })),
    messages: input.messages.map((entry) => ({ role: entry.role, content: entry.text })),
    ...(directions.length > 0 ? { directions } : {}),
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
// videoIds), and only the `<id> "<topic>"` form yields both. Multiple video ids
// go in comma-separated before the quoted topic (`/compare id1,id2 "<topic>"`),
// which the parser splits into videoIds. Quote characters are stripped from
// the title because the parser's quote regex cannot nest them; commas are safe
// inside the quoted topic. Context items carry the ids, not the live page video.
export function buildAgentCommand(
  command: AgentCommand,
  items: readonly ChatContextItem[],
  depth: SummaryDepth,
): string {
  const videos = items.filter((item) => item.type === 'video');
  const topic = (videos[0] ?? items[0])?.title.replace(/["']/g, '') ?? '';
  if (command === 'gaps') {
    // The gaps parser reads everything after the command as the domain topic
    // and ignores video ids, so only the quoted title goes in.
    return `/gaps "${topic}" --depth=${depth}`;
  }
  const ids = videos.map((item) => item.id).join(',');
  return ids
    ? `/${command} ${ids} "${topic}" --depth=${depth}`
    : `/${command} "${topic}" --depth=${depth}`;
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

// The generated text a result carries, across the backend's field names.
function contentText(record: Record<string, unknown>): string | null {
  for (const key of ['content', 'analysis', 'summary', 'text'] as const) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return null;
}

// Sources arrive in two alternative shapes: source cards, or — as
// AnalysisPipeline._executeAnalyze returns — bare entry-uuid strings under
// `sources`. Cards win when both are present; id strings become minimal video
// sources whose entryId 'Save as study' forwards to the background.
function agentSources(
  record: Record<string, unknown>,
  inner: Record<string, unknown>,
): ChatSource[] {
  const cards = Array.isArray(inner.cards)
    ? inner.cards
    : Array.isArray(record.cards)
      ? record.cards
      : [];
  const cardSources = chatSourcesFromCards(cards);
  if (cardSources.length > 0) return cardSources;

  const ids = Array.isArray(inner.sources)
    ? inner.sources
    : Array.isArray(record.sources)
      ? record.sources
      : [];
  const sources: ChatSource[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || id.trim().length === 0) continue;
    sources.push({ title: 'Source video', kind: 'video', entryId: id });
  }
  return sources;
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

  // Prefer the backend's own lists; content lines are the fallback so a
  // text-only result still renders something real.
  const items = stringList(inner.items) ?? contentLines(inner.content) ?? stringList(inner.tags);

  const normalized: NormalizedAgentResult = {
    status: typeof record.status === 'string' ? record.status : 'unknown',
    // Source cards (or bare source id strings) let the result block pin/
    // 'Save as study' its sources.
    sources: agentSources(record, inner),
    // The pipeline's own tags/category ride along for 'Save as study' instead
    // of being dropped on the floor (they are NOT the items fallback above).
    tags: stringList(inner.tags) ?? [],
    category:
      typeof inner.category === 'string' && inner.category.trim().length > 0
        ? inner.category
        : null,
    // 'Save as study' sends the generated content, not raw context: prefer the
    // backend's own text fields, then fall back to the rendered item lines.
    content: contentText(inner) ?? (items ? items.join('\n') : null),
    raw,
  };
  if (typeof inner.title === 'string' && inner.title.trim().length > 0) {
    normalized.title = inner.title;
  }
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
  instructions?: string,
  directions?: readonly string[],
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
    const directive = typeof instructions === 'string' ? instructions.trim() : '';
    // The session-local direction set rides along for the backend to consume
    // later; omitted when the selection is empty so the payload keeps its
    // legacy shape.
    const activeDirections = [
      ...new Set((directions ?? []).map((direction) => direction.trim()).filter(Boolean)),
    ];
    const response = await bridge.request<{ result?: unknown }>('execute-agent-command', {
      command,
      context,
      // The backend turns this into a 'User directive:' section on the
      // synthesis prompt (study preview Regenerate); omitted when blank.
      ...(directive ? { instructions: directive } : {}),
      ...(activeDirections.length > 0 ? { directions: activeDirections } : {}),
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

export type SaveStudyRequest = {
  title: string;
  // The generated content from the result block (design §4); the background
  // persists it as the study body.
  content: string;
  sourceVideoIds: string[];
  instructions?: string;
  // The agent result's own tags/category; saveStudy keeps them out of the
  // bridge payload when absent so the backend keeps its own defaults.
  tags?: string[] | undefined;
  category?: string | null | undefined;
};

export type SaveStudyResult =
  | { ok: true; studyId?: string; message: string }
  | { ok: false; kind: 'not-connected' | 'error'; message: string };

// Wraps the background 'save-study' command (pipelineOrchestrator.saveStudy).
export async function saveStudy(request: SaveStudyRequest): Promise<SaveStudyResult> {
  // Tags/category travel only when the agent result carried them; omitted
  // (or empty) they stay off the payload so the backend falls back to its own
  // defaults (tags=[type||'manual'], category=null) instead of overrides.
  const payload: SaveStudyRequest = {
    title: request.title,
    content: request.content,
    sourceVideoIds: request.sourceVideoIds,
  };
  if (request.instructions) payload.instructions = request.instructions;
  if (request.tags && request.tags.length > 0) payload.tags = request.tags;
  if (request.category) payload.category = request.category;

  const response = await bridge.request<unknown>('save-study', payload);

  if (!response.ok) {
    if (response.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: response.error.message };
    }
    return { ok: false, kind: 'error', message: response.error.message };
  }

  // The background answers the raw study result ({ success, studyId, message })
  // without the data envelope, so the bridge may surface no payload at all;
  // read what is there and stay honest when the studyId is not visible yet.
  const data = response.data as { studyId?: unknown; message?: unknown } | undefined;
  const studyId = data && typeof data.studyId === 'string' ? data.studyId : undefined;
  const message =
    data && typeof data.message === 'string' && data.message.length > 0
      ? data.message
      : 'Study saved.';
  return studyId ? { ok: true, studyId, message } : { ok: true, message };
}
