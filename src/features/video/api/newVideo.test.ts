import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
    subscribeEvents: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import type { AppEvent } from '../../../shared/bridge/protocol';
import type { VideoDraft } from '../../preview/session';
import type { SavableVideo } from '../../chat/savableVideo';
import {
  buildNewVideoSaveData,
  generateVideoInsights,
  previewVideoAiEdit,
  regenerateNewVideoAllPreview,
  regenerateNewVideoFieldPreview,
  saveNewVideo,
  subscribeAiProgress,
  type NewVideoSection,
} from './newVideo';

const requestMock = vi.mocked(bridge.request);
const subscribeEventsMock = vi.mocked(bridge.subscribeEvents);

const metadata: SavableVideo = {
  youtubeId: 'X5pKRuzYG_Y',
  title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
  channelName: 'Fox News Clips',
  thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
  publishedAt: '2026-12-23T00:00:00Z',
  durationSeconds: 207,
  transcript: [{ start: 0, end: 5, text: 'Hello.' }],
  chapters: [],
};

const draft: VideoDraft = {
  title: 'Updated title',
  watchStatus: 'watching',
  collectionIds: ['collection-1'],
  summary: 'A summary.',
  notes: 'A note.',
  category: 'News & Politics',
  tags: ['ai', 'sam-altman'],
};

const sections: NewVideoSection[] = [
  {
    chapterTitle: 'Introduction',
    chapterIndex: 0,
    title: 'Introduction',
    text: 'First leaf text.',
    entities: ['ai'],
    keyPoints: ['point one'],
    segStart: 0,
    segEnd: 12,
  },
  {
    chapterTitle: null,
    chapterIndex: 1,
    title: 'Deep dive',
    text: 'Second leaf text.',
    entities: [],
    keyPoints: [],
  },
];

beforeEach(() => {
  requestMock.mockReset();
  subscribeEventsMock.mockReset();
});

describe('buildNewVideoSaveData', () => {
  it('builds the legacy save payload from metadata and the draft', () => {
    const payload = buildNewVideoSaveData(metadata, draft);

    expect(payload.metadata).toEqual({
      youtubeId: 'X5pKRuzYG_Y',
      canonicalUrl: 'https://www.youtube.com/watch?v=X5pKRuzYG_Y',
      title: 'Updated title',
      channelTitle: 'Fox News Clips',
      publishedAt: '2026-12-23T00:00:00Z',
      durationSeconds: 207,
      thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
      transcript: [{ start: 0, end: 5, text: 'Hello.' }],
      chapters: [],
    });
    expect(payload.userInputs).toEqual({
      collections: ['collection-1'],
      tags: ['ai', 'sam-altman'],
      notes: 'A note.',
    });
    expect(payload.aiInsights.summary).toBe('A summary.');
    expect(payload.aiInsights.sections).toBeNull();
    expect(payload.aiInsights.suggestedCategory).toBe('News & Politics');
    expect(payload.aiInsights.generatedTags).toEqual(['ai', 'sam-altman']);
    expect(payload.aiInsights.processingStatus).toBe('complete');
  });

  it('treats a non-array sections argument as null instead of throwing', () => {
    const payload = buildNewVideoSaveData(metadata, draft, {
      not: 'an array',
    } as unknown as typeof sections);
    expect(payload.aiInsights.sections).toBeNull();
  });

  it('carries sections into the save payload when given', () => {
    const payload = buildNewVideoSaveData(metadata, draft, sections);

    expect(payload.aiInsights.sections).toEqual(sections);
  });

  it('still requires a collection before building a save payload with sections', () => {
    expect(() =>
      buildNewVideoSaveData(metadata, { ...draft, collectionIds: [] }, sections),
    ).toThrow('Choose a collection before saving this video.');
  });

  it('requires a collection before building a save payload', () => {
    expect(() => buildNewVideoSaveData(metadata, { ...draft, collectionIds: [] })).toThrow(
      'Choose a collection before saving this video.',
    );
  });
});

describe('saveNewVideo', () => {
  it('sends the legacy save command and normalizes the new entry', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        video: {
          videoEntryId: 'video-1',
          youtubeId: 'X5pKRuzYG_Y',
          title: 'Updated title',
          channelTitle: 'Fox News Clips',
          thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
          publishedAt: '2026-12-23T00:00:00Z',
          durationSeconds: 207,
          watchStatus: 'watching',
          collections: ['collection-1'],
          summary: 'A summary.',
          notes: 'A note.',
          category: 'News & Politics',
          tags: ['ai', 'sam-altman'],
          studies: [],
        },
      },
    });

    await expect(saveNewVideo(buildNewVideoSaveData(metadata, draft))).resolves.toEqual({
      ok: true,
      video: expect.objectContaining({
        id: 'video-1',
        youtubeId: 'X5pKRuzYG_Y',
        title: 'Updated title',
      }),
    });
    expect(requestMock).toHaveBeenCalledWith(
      'save-video',
      expect.objectContaining({
        metadata: expect.objectContaining({
          youtubeId: 'X5pKRuzYG_Y',
          title: 'Updated title',
        }),
        userInputs: expect.objectContaining({
          collections: ['collection-1'],
          tags: ['ai', 'sam-altman'],
        }),
      }),
    );
  });

  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(saveNewVideo(buildNewVideoSaveData(metadata, draft))).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('rejects a save response without an entry', async () => {
    requestMock.mockResolvedValue({ ok: true, data: {} });

    await expect(saveNewVideo(buildNewVideoSaveData(metadata, draft))).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The save response did not include the new video.',
    });
  });
});

describe('generateVideoInsights', () => {
  it('maps generated insights into the new-entry form values', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        insights: {
          summary: 'A generated summary.',
          suggestedCategoryName: 'News & Politics',
          suggestedTagNames: ['ai', 'sam-altman'],
        },
      },
    });

    await expect(generateVideoInsights(metadata)).resolves.toEqual({
      ok: true,
      insights: {
        summary: 'A generated summary.',
        category: 'News & Politics',
        tags: ['ai', 'sam-altman'],
        sections: null,
      },
      transcript: null,
    });
    expect(requestMock).toHaveBeenCalledWith('generate-preview-insights', {
      videoMetadata: metadata,
    });
  });

  it('normalizes the RS leaf sections the backend returns', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        insights: {
          summary: 'A generated summary.',
          sections: [
            {
              chapterIndex: 0,
              title: 'Introduction',
              text: 'First leaf text.',
              entities: ['ai', 42],
              keyPoints: ['point one'],
              segStart: 0,
              segEnd: 12,
            },
            // No chapterTitle: the transformer falls back to title on save.
            { chapterIndex: 1, title: 'Deep dive', text: 'Second leaf text.' },
            // Dropped: no usable text for the embedding pass.
            { chapterIndex: 2, title: 'Empty leaf', text: '   ' },
            { chapterIndex: 3, text: 42 },
            'not-an-object',
          ],
        },
      },
    });

    await expect(generateVideoInsights(metadata)).resolves.toEqual({
      ok: true,
      insights: {
        summary: 'A generated summary.',
        category: null,
        tags: [],
        sections: [
          {
            chapterTitle: null,
            chapterIndex: 0,
            title: 'Introduction',
            text: 'First leaf text.',
            entities: ['ai'],
            keyPoints: ['point one'],
            segStart: 0,
            segEnd: 12,
          },
          {
            chapterTitle: null,
            chapterIndex: 1,
            title: 'Deep dive',
            text: 'Second leaf text.',
            entities: [],
            keyPoints: [],
          },
        ],
      },
      transcript: null,
    });
  });

  it('maps sections to null when the backend sends a malformed value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        insights: {
          summary: 'A generated summary.',
          sections: { chapterIndex: 0, text: 'not an array' },
        },
      },
    });

    await expect(generateVideoInsights(metadata)).resolves.toEqual({
      ok: true,
      insights: {
        summary: 'A generated summary.',
        category: null,
        tags: [],
        sections: null,
      },
      transcript: null,
    });
  });

  it('returns an error when generation fails', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'AI endpoint unavailable.' },
    });

    await expect(generateVideoInsights(metadata)).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'AI endpoint unavailable.',
    });
  });

  it('threads the pre-save options into the payload, dropping blank fields', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { insights: { summary: 'A generated summary.' } },
    });

    await generateVideoInsights(metadata, {
      depth: 'deep',
      direction: 'technical',
      instructions: '  Focus on the trade-offs.  ',
    });
    expect(requestMock).toHaveBeenCalledWith('generate-preview-insights', {
      videoMetadata: metadata,
      options: {
        depth: 'deep',
        direction: 'technical',
        instructions: 'Focus on the trade-offs.',
      },
    });

    // Blank and null fields are omitted so the backend applies its defaults.
    await generateVideoInsights(metadata, { depth: '  ', direction: null, instructions: '' });
    expect(requestMock).toHaveBeenLastCalledWith('generate-preview-insights', {
      videoMetadata: metadata,
    });
  });
});

describe('previewVideoAiEdit', () => {
  it('returns the edited content from the data envelope', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { content: 'A revised summary.' },
    });

    await expect(previewVideoAiEdit('A summary.', 'Make it shorter')).resolves.toEqual({
      ok: true,
      content: 'A revised summary.',
    });
    expect(requestMock).toHaveBeenCalledWith('preview-video-ai-edit', {
      content: 'A summary.',
      instruction: 'Make it shorter',
    });
  });

  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(previewVideoAiEdit('A summary.', 'Make it shorter')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('returns an error when the response carries no content', async () => {
    requestMock.mockResolvedValue({ ok: true, data: {} });

    await expect(previewVideoAiEdit('A summary.', 'Make it shorter')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The AI edit response did not include content.',
    });
  });
});

describe('subscribeAiProgress', () => {
  let eventHandler: ((event: AppEvent) => void) | null = null;
  const unsubscribeMock = vi.fn();

  beforeEach(() => {
    unsubscribeMock.mockReset();
    eventHandler = null;
    subscribeEventsMock.mockImplementation((handler) => {
      eventHandler = handler;
      return unsubscribeMock;
    });
  });

  it("forwards the 'ai' stage labels to the handler", () => {
    const labels: string[] = [];
    subscribeAiProgress((label) => labels.push(label));

    eventHandler?.({ type: 'stage', id: 'ai', label: 'Fetching video transcript...' });
    eventHandler?.({ type: 'stage', id: 'ai', label: 'Generating smart summary...' });

    expect(labels).toEqual(['Fetching video transcript...', 'Generating smart summary...']);
  });

  it('ignores other event ids and types', () => {
    const labels: string[] = [];
    subscribeAiProgress((label) => labels.push(label));

    eventHandler?.({ type: 'stage', id: 'agent', label: 'Agent stage' });
    eventHandler?.({ type: 'partial', id: 'ai', payload: 'chunk' });
    eventHandler?.({ type: 'started', id: 'ai', label: 'Started' });
    eventHandler?.({ type: 'completed', id: 'ai', payload: {} });
    eventHandler?.({ type: 'failed', id: 'ai', message: 'nope' });
    eventHandler?.({ type: 'cancelled', id: 'ai' });

    expect(labels).toEqual([]);
  });

  it('returns the bridge unsubscribe so callers can stop listening', () => {
    const unsubscribe = subscribeAiProgress(() => {});

    expect(subscribeEventsMock).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });
});

describe('new-entry regeneration', () => {
  it('sends a single field request for the unsaved video', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { newValue: 'A revised summary.' },
    });

    await expect(
      regenerateNewVideoFieldPreview(metadata, 'summary', 'Make it shorter'),
    ).resolves.toEqual({ ok: true, value: 'A revised summary.' });
    expect(requestMock).toHaveBeenCalledWith('preview-regenerate-new-field', {
      metadata,
      field: 'summary',
      feedback: 'Make it shorter',
    });
  });

  it('maps a full candidate bundle for the unsaved video', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        newValues: { summary: 'S', category: 'C', tags: ['t'] },
        errors: { tags: 'Tag generation failed.' },
      },
    });

    await expect(regenerateNewVideoAllPreview(metadata, 'Use the feedback')).resolves.toEqual({
      ok: true,
      newValues: { summary: 'S', category: 'C', tags: ['t'] },
      errors: { tags: 'Tag generation failed.' },
    });
    expect(requestMock).toHaveBeenCalledWith('preview-regenerate-new-all', {
      metadata,
      feedback: 'Use the feedback',
    });
  });

  it('threads the pre-save options into the regenerate-all payload', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { newValues: { summary: 'S' }, errors: {} },
    });

    await regenerateNewVideoAllPreview(metadata, 'Use the feedback', {
      depth: 'quick',
      direction: null,
      instructions: '',
    });
    expect(requestMock).toHaveBeenCalledWith('preview-regenerate-new-all', {
      metadata,
      feedback: 'Use the feedback',
      options: { depth: 'quick' },
    });

    // No usable options: the key is omitted entirely.
    await regenerateNewVideoAllPreview(metadata, 'Use the feedback');
    expect(requestMock).toHaveBeenLastCalledWith('preview-regenerate-new-all', {
      metadata,
      feedback: 'Use the feedback',
    });
  });
});
