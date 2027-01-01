import type { SummaryDepth } from '../settings/preferencesModel';
import type { StudyDraftState } from '../../shared/studyDraft';

export type ChatSource = {
  title: string;
  timestamp?: string;
  kind?: 'video' | 'page';
  youtubeId?: string;
  // Library entry uuid; the background maps it (or a raw youtubeId) to entries.
  entryId?: string;
};

// 'Save as study' is the END of the agent pipeline (tasks/CHAT-CONTEXT-DESIGN.md
// §4): a result block hands over its generated content plus its own sources —
// never a quick action on raw context.
export type SaveStudyPayload = {
  title: string;
  content: string;
  sources: readonly ChatSource[];
  // The agent result's own tags/category (AnalysisPipeline); 'Save as study'
  // forwards them so the saved study keeps them. Undefined on answer blocks
  // and on results that carried none.
  tags?: string[] | undefined;
  category?: string | null | undefined;
};

// Raw source card as the chat backend returns it (result.cards). Fields are
// unknown on purpose: the background payload is untrusted until normalized.
export type ChatCard = {
  title?: unknown;
  timestamp?: unknown;
  youtubeId?: unknown;
  kind?: unknown;
  id?: unknown;
  videoEntryId?: unknown;
  entryId?: unknown;
};

// Cards become ChatSources for the answer block; a card without a usable title
// is dropped rather than rendered as an empty source.
export function chatSourceFromCard(card: ChatCard): ChatSource | null {
  if (typeof card.title !== 'string' || card.title.trim().length === 0) return null;

  const source: ChatSource = { title: card.title };
  if (typeof card.timestamp === 'string' && card.timestamp.length > 0) {
    source.timestamp = card.timestamp;
  }
  if (typeof card.youtubeId === 'string' && card.youtubeId.length > 0) {
    source.youtubeId = card.youtubeId;
  }
  const entryId = card.entryId ?? card.videoEntryId ?? card.id;
  if (typeof entryId === 'string' && entryId.length > 0) {
    source.entryId = entryId;
  }
  if (card.kind === 'video' || card.kind === 'page') {
    source.kind = card.kind;
  } else if (source.youtubeId) {
    source.kind = 'video';
  }
  return source;
}

export function chatSourcesFromCards(cards: readonly unknown[]): ChatSource[] {
  if (!Array.isArray(cards)) return [];
  const sources: ChatSource[] = [];
  for (const card of cards) {
    if (!card || typeof card !== 'object') continue;
    const source = chatSourceFromCard(card as ChatCard);
    if (source) sources.push(source);
  }
  return sources;
}

export type TranscriptLine = {
  timestamp: string;
  text: string;
};

export type ProgressStatus = 'done' | 'active' | 'todo';

// Agent action-bar commands, mirroring the backend's /analyze /compare /gaps.
export type AgentCommand = 'analyze' | 'compare' | 'gaps';

export const agentCommandLabels: Record<AgentCommand, string> = {
  analyze: 'Analyze',
  compare: 'Compare',
  gaps: 'Find gaps',
};

// Progress titles also cover hidden '/' shortcuts outside the known commands.
export function agentCommandLabel(command: string): string {
  return agentCommandLabels[command as AgentCommand] ?? `/${command}`;
}

export function isAgentCommand(command: string): command is AgentCommand {
  return command in agentCommandLabels;
}

export type ChatBlock =
  | { type: 'user'; text: string }
  | {
      type: 'answer';
      text: string;
      sources?: ChatSource[];
      actions?: string[];
    }
  | {
      type: 'transcript';
      title: string;
      meta?: string;
      lines: TranscriptLine[];
      youtubeId?: string;
      actions?: string[];
    }
  | {
      type: 'progress';
      title: string;
      steps: Array<{ label: string; status: ProgressStatus }>;
      action?: string;
      // Set by live agent runs so a finished run can fall back to the command
      // label for its result title; catalogue blocks leave it unset. Hidden
      // '/' shortcuts may carry command names outside AgentCommand.
      command?: string;
    }
  | {
      type: 'result';
      title: string;
      items: string[];
      // The generated content 'Save as study' persists (design §4); threaded
      // from the normalized agent result by chatSession.finalizeAgentRun.
      content?: string;
      // Agent results can carry source cards; 'Save as study' uses their ids.
      sources?: ChatSource[];
      // The pipeline's own tags/category, threaded from the normalized agent
      // result by chatSession.finalizeAgentRun; 'Save as study' and the shared
      // study draft forward them so the saved study keeps them.
      tags?: string[] | undefined;
      category?: string | null | undefined;
      // Study-card metadata (design §4): mode + depth label the card's meta
      // line; command is the original agent command string the shared study
      // draft hands to Regenerate. The `| undefined` form keeps
      // exactOptionalPropertyTypes happy when a patch clears a field.
      mode?: AgentCommand | undefined;
      depth?: SummaryDepth | undefined;
      command?: string | undefined;
      // Link to the shared study draft (chrome.storage.session) plus the card
      // state mirrored from it, so chat and the study preview page agree.
      draftKey?: string | undefined;
      studyState?: StudyDraftState | undefined;
      studyId?: string | undefined;
    }
  | {
      type: 'review';
      title: string;
      meta: string;
      text: string;
      actions?: string[];
    }
  | {
      type: 'saveForm';
      title: string;
      collection: string;
      collections: string[];
      actions?: string[];
    }
  | {
      type: 'state';
      title: string;
      text: string;
      actions?: string[];
    };

export type ContextVariant = 'savable-video' | 'saved-video' | 'plugin-page' | 'external-url';

export type ChatContext = {
  id: ContextVariant;
  title: string;
  meta?: string;
  label: string;
};

export const chatContexts: readonly ChatContext[] = [
  {
    id: 'savable-video',
    title: 'How transformers work',
    meta: 'Example Channel · Not saved yet',
    label: 'Savable video',
  },
  {
    id: 'saved-video',
    title: 'How transformers work',
    meta: 'Example Channel · Already in your library',
    label: 'Already saved',
  },
  {
    id: 'plugin-page',
    title: 'Settings',
    label: 'Plugin page',
  },
  {
    id: 'external-url',
    title: 'Nothing to see here',
    meta: 'Open a YouTube video to save it.',
    label: 'External URL',
  },
];

export const chatCatalogue: readonly ChatBlock[] = [
  {
    type: 'user',
    text: 'What do my videos say about attention?',
  },
  {
    type: 'answer',
    text: 'They agree that attention weighs how relevant each word is to the others.',
    sources: [
      {
        title: 'How transformers work',
        timestamp: '11:40',
        kind: 'video',
        youtubeId: 'abcDEF12345',
      },
      { title: 'Attention explained', kind: 'page' },
    ],
    actions: ['Copy', 'Save as study'],
  },
  {
    type: 'transcript',
    title: 'Transformers in practice',
    meta: 'Example Channel · 12:05',
    lines: [
      { timestamp: '12:05', text: 'Attention lets a model weigh which words matter.' },
      { timestamp: '12:30', text: 'Each token builds a representation from the others.' },
      { timestamp: '12:55', text: 'Self-attention does this inside a single sentence.' },
    ],
    youtubeId: 'abcDEF12345',
    actions: ['Copy transcript', 'Open video'],
  },
  {
    type: 'progress',
    title: 'Comparing 3 videos',
    steps: [
      { label: 'Found sources', status: 'done' },
      { label: 'Read transcripts', status: 'done' },
      { label: 'Comparing claims', status: 'active' },
      { label: 'Writing result', status: 'todo' },
    ],
    action: 'Stop',
  },
  {
    type: 'result',
    title: '2 gaps found',
    items: ['Training cost', 'Positional encoding'],
    content: 'Training cost\nPositional encoding',
    // The catalogue result renders as the compact study card (design §4):
    // mode + depth + source count label its meta line.
    mode: 'gaps',
    depth: 'standard',
    // The pipeline's tags/category ride along for 'Save as study'.
    tags: ['ai', 'attention'],
    category: 'Machine learning',
    sources: [
      { title: 'How transformers work', kind: 'video', youtubeId: 'abcDEF12345' },
      { title: 'Attention explained', kind: 'page' },
    ],
  },
  {
    type: 'saveForm',
    title: 'Save this video',
    collection: 'Machine learning',
    collections: ['Machine learning'],
    actions: ['Generate summary'],
  },
  {
    type: 'review',
    title: 'Review before saving',
    meta: 'Machine learning · ai, attention',
    text: 'Self-attention lets a model relate words across a sentence.',
    actions: ['Save to library', 'Edit', 'Regenerate', 'Cancel'],
  },
  {
    type: 'state',
    title: 'AI is not reachable',
    text: 'Check that your local model is running.',
    actions: ['Try again', 'Settings'],
  },
];

export function chatBlocksFor(context: ChatContext): readonly ChatBlock[] {
  return context.id === 'external-url' ? [] : chatCatalogue;
}
