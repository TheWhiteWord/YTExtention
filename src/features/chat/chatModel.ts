export type ChatSource = {
  title: string;
  timestamp?: string;
};

export type ProgressStatus = 'done' | 'active' | 'todo';

export type ChatBlock =
  | { type: 'user'; text: string }
  | {
      type: 'answer';
      text: string;
      sources?: ChatSource[];
      actions?: string[];
    }
  | {
      type: 'progress';
      title: string;
      steps: Array<{ label: string; status: ProgressStatus }>;
      action?: string;
    }
  | {
      type: 'result';
      title: string;
      items: string[];
      actions?: string[];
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
      type: 'videoPreview';
      title: string;
      channel: string;
      meta: string;
      actions: string[];
    }
  | {
      type: 'state';
      title: string;
      text: string;
      actions?: string[];
    };

export type ContextVariant = 'savable-video' | 'plugin-page' | 'external-url';

export type ChatContext = {
  id: ContextVariant;
  title: string;
  meta: string;
  label: string;
};

export const chatContexts: readonly ChatContext[] = [
  {
    id: 'savable-video',
    title: 'How transformers work',
    meta: 'Savable YouTube video · Not saved yet',
    label: 'Savable video',
  },
  {
    id: 'plugin-page',
    title: 'Settings',
    meta: 'Plugin page · Settings',
    label: 'Plugin page',
  },
  {
    id: 'external-url',
    title: 'example.com/docs/notes',
    meta: 'External URL · Not a savable video',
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
      { title: 'How transformers work · 11:40', timestamp: '11:40' },
      { title: 'Attention explained' },
    ],
    actions: ['Copy', 'Save as study'],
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
    actions: ['Save as study', 'Explain more'],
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
  if (context.id === 'external-url') {
    return [
      {
        type: 'state',
        title: 'Nothing to see here',
        text: 'Open a YouTube video to save it.',
        actions: ['Open YouTube', 'Browse library'],
      },
    ];
  }

  if (context.id === 'savable-video') {
    return [
      {
        type: 'videoPreview',
        title: context.title,
        channel: 'Example Channel',
        meta: context.meta,
        actions: ['Save video'],
      },
      ...chatCatalogue,
    ];
  }

  return chatCatalogue;
}
