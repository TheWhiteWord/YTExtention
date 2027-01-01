import { cleanup, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../video/api/newVideo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../video/api/newVideo')>();
  return {
    ...actual,
    generateVideoInsights: vi.fn(),
    subscribeAiProgress: vi.fn(),
  };
});

vi.mock('../video/api/collections', () => ({
  loadCollections: vi.fn(),
}));

vi.mock('../../shared/openVideoEntry', () => ({
  openVideoDraft: vi.fn(),
}));

vi.mock('../../shared/videoDraft', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/videoDraft')>();
  return {
    ...actual,
    saveVideoDraft: vi.fn(),
    newVideoDraftKey: vi.fn(() => 'draft-key-1'),
  };
});

import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
import type { SavableVideo } from './savableVideo';
import {
  generateVideoInsights,
  subscribeAiProgress,
  type NewVideoInsights,
} from '../video/api/newVideo';
import { loadCollections } from '../video/api/collections';
import { openVideoDraft } from '../../shared/openVideoEntry';
import { saveVideoDraft, type VideoSaveOptions } from '../../shared/videoDraft';

const generateMock = vi.mocked(generateVideoInsights);
const subscribeAiProgressMock = vi.mocked(subscribeAiProgress);
const collectionsMock = vi.mocked(loadCollections);
const openVideoDraftMock = vi.mocked(openVideoDraft);
const saveVideoDraftMock = vi.mocked(saveVideoDraft);

let progressHandler: ((label: string) => void) | null = null;
const unsubscribeAiProgressMock = vi.fn();

beforeEach(() => {
  // Default: capture the label handler and hand back a trackable unsubscribe.
  progressHandler = null;
  unsubscribeAiProgressMock.mockReset();
  subscribeAiProgressMock.mockImplementation((handler) => {
    progressHandler = handler;
    return unsubscribeAiProgressMock;
  });
});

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

const options: VideoSaveOptions = {
  collectionId: 'collection-1',
  depth: 'standard',
  direction: null,
  instructions: '',
};

const insights: NewVideoInsights = {
  summary: 'A generated summary.',
  category: 'News & Politics',
  tags: ['ai', 'sam-altman'],
  sections: null,
};

afterEach(() => {
  cleanup();
  generateMock.mockReset();
  subscribeAiProgressMock.mockReset();
  collectionsMock.mockReset();
  openVideoDraftMock.mockReset();
  saveVideoDraftMock.mockReset();
});

describe('NewVideoPreviewHost', () => {
  it('shows the loading overlay with live AI progress stages while generating', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    // Never resolves: the host stays on the loading overlay for this test.
    generateMock.mockReturnValue(new Promise<never>(() => {}));

    const { container } = render(NewVideoPreviewHost, {
      metadata,
      options,
      onOpened: vi.fn(),
    });

    await waitFor(() => expect(subscribeAiProgressMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status').textContent).toBe('Preparing the save preview…');
    expect(screen.getByText(metadata.title)).toBeTruthy();
    expect(screen.getByText('Fox News Clips · 3:27')).toBeTruthy();

    progressHandler?.('Fetching video transcript...');
    await tick();
    expect(screen.getByRole('status').textContent).toBe('Fetching video transcript...');

    progressHandler?.('Generating smart summary...');
    await tick();
    expect(screen.getByRole('status').textContent).toBe('Generating smart summary...');

    const items = [...container.querySelectorAll('.loading-stages li')].map(
      (item) => item.textContent,
    );
    expect(items).toEqual(['Fetching video transcript...', 'Generating smart summary...']);
  });

  it('writes the shared draft and opens the preview window once generation finishes', async () => {
    collectionsMock.mockResolvedValue({
      ok: true,
      collections: [{ id: 'collection-1', name: 'Research' }],
    });
    generateMock.mockResolvedValue({
      ok: true,
      insights: {
        ...insights,
        sections: [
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
        ],
      },
      transcript: metadata.transcript,
    });
    const onOpened = vi.fn();

    render(NewVideoPreviewHost, { metadata, options, onOpened });

    await waitFor(() => expect(openVideoDraftMock).toHaveBeenCalledWith('draft-key-1'));
    expect(onOpened).toHaveBeenCalledWith('draft-key-1');
    expect(unsubscribeAiProgressMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Preparing the save preview…')).toBeNull();

    // The pre-save options steer the generation.
    expect(generateMock).toHaveBeenCalledWith(metadata, {
      depth: 'standard',
      direction: null,
      instructions: '',
    });

    // The shared draft carries the metadata (with transcript), the generated
    // fields, the RS sections, and the pre-save options.
    expect(saveVideoDraftMock).toHaveBeenCalledTimes(1);
    expect(saveVideoDraftMock).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'draft-key-1',
        metadata: expect.objectContaining({
          youtubeId: metadata.youtubeId,
          transcript: metadata.transcript,
        }),
        transcript: metadata.transcript,
        sections: [expect.objectContaining({ title: 'Introduction', text: 'First leaf text.' })],
        draft: {
          title: metadata.title,
          watchStatus: 'unwatched',
          collectionIds: ['collection-1'],
          summary: 'A generated summary.',
          notes: null,
          category: 'News & Politics',
          tags: ['ai', 'sam-altman'],
        },
        options,
        state: 'open',
      }),
    );
  });

  it('passes the pre-save depth, direction, and instructions into generation', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    generateMock.mockResolvedValue({ ok: true, insights, transcript: null });
    const steeringOptions: VideoSaveOptions = {
      collectionId: null,
      depth: 'deep',
      direction: 'technical',
      instructions: 'Focus on the engineering trade-offs.',
    };

    render(NewVideoPreviewHost, { metadata, options: steeringOptions, onOpened: vi.fn() });

    await waitFor(() => expect(openVideoDraftMock).toHaveBeenCalledWith('draft-key-1'));
    expect(generateMock).toHaveBeenCalledWith(metadata, {
      depth: 'deep',
      direction: 'technical',
      instructions: 'Focus on the engineering trade-offs.',
    });
    // No collection chosen: the draft starts with an empty collection list.
    expect(saveVideoDraftMock).toHaveBeenCalledWith(
      expect.objectContaining({
        draft: expect.objectContaining({ collectionIds: [] }),
      }),
    );
  });

  it('still opens the draft window with a null summary when generation fails', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    generateMock.mockResolvedValue({
      ok: false,
      kind: 'error',
      message: 'AI endpoint unavailable',
    });
    const onOpened = vi.fn();

    render(NewVideoPreviewHost, { metadata, options, onOpened });

    await waitFor(() => expect(openVideoDraftMock).toHaveBeenCalledWith('draft-key-1'));
    expect(onOpened).toHaveBeenCalledWith('draft-key-1');

    // The user can still edit manually and save from the draft window.
    expect(saveVideoDraftMock).toHaveBeenCalledWith(
      expect.objectContaining({
        state: 'open',
        sections: null,
        draft: expect.objectContaining({
          summary: null,
          category: null,
          tags: [],
          collectionIds: ['collection-1'],
        }),
      }),
    );
    expect((await screen.findByRole('status')).textContent).toContain(
      'AI insights unavailable: AI endpoint unavailable. You can edit manually and save.',
    );
  });

  it('unsubscribes from AI progress when destroyed mid-preparation', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    generateMock.mockReturnValue(new Promise<never>(() => {}));

    const { unmount } = render(NewVideoPreviewHost, {
      metadata,
      options,
      onOpened: vi.fn(),
    });

    await waitFor(() => expect(subscribeAiProgressMock).toHaveBeenCalledTimes(1));
    expect(unsubscribeAiProgressMock).not.toHaveBeenCalled();

    unmount();
    expect(unsubscribeAiProgressMock).toHaveBeenCalledTimes(1);
  });
});
