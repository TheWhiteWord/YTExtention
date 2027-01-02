import { tick } from 'svelte';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VideoPage from './VideoPage.svelte';
import { sampleVideoDetails } from './fixtures/sampleVideoDetails';
import { normalizeVideoDetail } from './model';
import {
  aiEditVideoFieldPreview,
  deleteVideoDetail,
  regenerateVideoFieldPreview,
  updateVideoDetail,
} from './api/video';

vi.mock('./api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api/video')>();
  return {
    ...actual,
    deleteVideoDetail: vi.fn(),
    updateVideoDetail: vi.fn(),
    regenerateVideoFieldPreview: vi.fn(),
    aiEditVideoFieldPreview: vi.fn(),
  };
});

const deleteMock = vi.mocked(deleteVideoDetail);
const updateMock = vi.mocked(updateVideoDetail);
const regeneratePreviewMock = vi.mocked(regenerateVideoFieldPreview);
const aiEditMock = vi.mocked(aiEditVideoFieldPreview);

afterEach(() => {
  cleanup();
  deleteMock.mockReset();
  updateMock.mockReset();
  regeneratePreviewMock.mockReset();
  aiEditMock.mockReset();
});

beforeEach(() => {
  deleteMock.mockReset();
  updateMock.mockResolvedValue({
    ok: false,
    kind: 'not-connected',
    message: 'The bridge is not connected yet.',
  });
  regeneratePreviewMock.mockReset();
  aiEditMock.mockReset();
});

describe('VideoPage', () => {
  it('renders the selected video and its detail content', () => {
    const onRetry = vi.fn();
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry,
      },
    });

    expect(screen.getByRole('heading', { name: 'Attention fundamentals' })).toBeTruthy();
    expect(screen.getByText(/Design sample: an introduction to attention/)).toBeTruthy();
    expect(
      screen.getByText(/Design sample note: review the query\/key\/value example/),
    ).toBeTruthy();
    expect(screen.getByText('Used in 1 study')).toBeTruthy();
    expect(screen.getByText('Attention, compared')).toBeTruthy();
    expect(screen.queryByText('Video')).toBeNull();
    const studyHeading = screen.getByText('Used in 1 study');
    const studyPill = screen.getByText('Attention, compared');
    expect(studyHeading.closest('.detail-study-head')?.contains(studyPill)).toBe(true);
    expect(screen.getByRole('link', { name: 'Watch on YouTube' }).getAttribute('href')).toBe(
      'https://www.youtube.com/watch?v=sample-1',
    );
    expect(screen.getByRole('link', { name: /All videos/ }).getAttribute('href')).toBe(
      './library.html',
    );
    expect(screen.queryByText('Summarize')).toBeNull();
    expect(screen.queryByText('Find related')).toBeNull();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('shows classification chips without row titles', () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    const { container } = render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
      },
    });

    const chips = Array.from(container.querySelectorAll('.detail-chip')).map(
      (chip) => chip.textContent,
    );

    expect(chips).toEqual(['ml', 'Machine learning', 'attention', 'transformers']);
    expect(screen.queryByText('Collection')).toBeNull();
    expect(screen.queryByText('Category')).toBeNull();
    expect(screen.queryByText('Tags')).toBeNull();
  });

  it('shows the stored summary, notes, and collection name', () => {
    const video = normalizeVideoDetail({
      ...sampleVideoDetails[0],
      summary: null,
      aiInsights: { summary: 'Nested generated summary' },
      notes: 'Nested saved note',
      collectionIds: ['ml'],
    });

    render(VideoPage, {
      props: {
        detail: { status: 'success', video },
        sampleMode: false,
        collectionOptions: [{ id: 'ml', name: 'Machine learning' }],
        onRetry: vi.fn(),
      },
    });

    expect(screen.getByText('Nested generated summary')).toBeTruthy();
    expect(screen.getByText('Nested saved note')).toBeTruthy();
    const chips = Array.from(document.querySelectorAll('.detail-chip')).map(
      (chip) => chip.textContent,
    );
    expect(chips[0]).toBe('Machine learning');
    expect(chips).not.toContain('ml');
  });

  it('opens an inline section editor and keeps the study card read-only', () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
      },
    });

    expect(screen.getAllByRole('button', { name: /^(Edit Summary|Edit My notes)$/ })).toHaveLength(
      2,
    );

    const studyHeading = screen.getByText('Used in 1 study');
    const studyCard = studyHeading.closest('.detail-card');
    expect(studyCard?.querySelector('button')).toBeNull();
  });

  it('opens an inline section editor and reports a not-connected save', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary' }));

    const textarea = (await waitFor(() => screen.getByLabelText('Summary editor'))) as HTMLElement;
    expect((textarea as HTMLTextAreaElement).value).toBe(sampleVideo.summary ?? '');

    fireEvent.input(textarea, { target: { value: 'Inline summary' } });
    fireEvent.submit(textarea.closest('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText(/bridge is not connected/i)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByLabelText('Summary editor')).toBeNull());
    expect(screen.getByText(/Design sample: an introduction/)).toBeTruthy();
  });

  it('moves edit and delete into the first section', () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: true,
        onRetry: vi.fn(),
      },
    });

    const nav = screen.getByRole('navigation', { name: 'Video actions' });
    expect(Array.from(nav.querySelectorAll('a')).map((link) => link.textContent)).toEqual([
      '← All videos',
      'Watch on YouTube',
    ]);
    expect(nav.querySelectorAll('button')).toHaveLength(0);

    const hero = screen
      .getByRole('heading', { name: 'Attention fundamentals' })
      .closest('.detail-hero');
    expect(hero).not.toBeNull();
    expect(within(hero as HTMLElement).getByRole('button', { name: 'Edit video' })).toBeTruthy();
    expect(within(hero as HTMLElement).getByRole('button', { name: 'Delete video' })).toBeTruthy();
  });

  it('opens the delete confirmation and cancels without deleting', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
        onDeleted: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Delete this video?' })).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('deletes and returns to the library after success', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }
    const onDeleted = vi.fn();
    deleteMock.mockResolvedValue({ ok: true, videoId: 'sample-1', deleted: true });

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
        onDeleted,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));
    const dialog = await waitFor(() => screen.getByRole('dialog', { name: 'Delete this video?' }));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete video' }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('sample-1', './library.html'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('deletes a sample video and returns to the sample library', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }
    const onDeleted = vi.fn();

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: true,
        onRetry: vi.fn(),
        onDeleted,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));
    const dialog = await waitFor(() => screen.getByRole('dialog', { name: 'Delete this video?' }));
    expect(screen.getByText(/removed from this sample preview/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete video' }));

    await waitFor(() =>
      expect(onDeleted).toHaveBeenCalledWith('sample-1', './library.html?sample=library'),
    );
    expect(deleteMock).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the page open when delete is not connected', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }
    const onDeleted = vi.fn();
    deleteMock.mockResolvedValue({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
        onDeleted,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));
    const dialog = await waitFor(() => screen.getByRole('dialog', { name: 'Delete this video?' }));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete video' }));

    await waitFor(() => expect(screen.getByText(/bridge is not connected/i)).toBeTruthy());
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Delete this video?' })).toBeTruthy();
  });

  it('keeps inline edits when deleting is canceled', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary' }));
    const textarea = (await waitFor(() => screen.getByLabelText('Summary editor'))) as HTMLElement;
    fireEvent.input(textarea, { target: { value: 'Unsaved draft' } });

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));
    const dialog = await waitFor(() => screen.getByRole('dialog', { name: 'Delete this video?' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((screen.getByLabelText('Summary editor') as HTMLTextAreaElement).value).toBe(
      'Unsaved draft',
    );
  });

  it('opens the edit dialog, prefills it, and validates a blank title', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: true,
        onRetry: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    const dialog = screen.getByRole('dialog', { name: 'Edit video' });
    expect(dialog).toBeTruthy();

    const titleInput = screen.getByLabelText('Title') as HTMLInputElement;
    expect(titleInput.value).toBe('Attention fundamentals');

    fireEvent.input(titleInput, { target: { value: '' } });
    await waitFor(() => expect(titleInput.value).toBe(''));
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText('Title cannot be empty.')).toBeTruthy());
  });

  it('opens the edit dialog without regenerate affordances and saves manual edits', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }
    const updated = { ...sampleVideo, category: 'Machine learning (revised)' };
    updateMock.mockResolvedValue({ ok: true, video: updated });
    const onUpdated = vi.fn();

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: true,
        onRetry: vi.fn(),
        onUpdated,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    expect(screen.queryByRole('button', { name: 'Regenerate category' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Regenerate tags' })).toBeNull();
    expect(screen.queryByLabelText('Instruction for category regeneration')).toBeNull();
    expect(screen.queryByLabelText('Instruction for tags regeneration')).toBeNull();

    fireEvent.input(screen.getByLabelText('Category 1'), {
      target: { value: 'Machine learning (revised)' },
    });
    const dialog = screen.getByRole('dialog', { name: 'Edit video' });
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(
      sampleVideo.id,
      expect.objectContaining({ category: 'Machine learning (revised)' }),
    );
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(updated));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes without a discard prompt after a dirty edit', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: true,
        onRetry: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Discard changes?')).toBeNull();
  });

  it('reports a not-connected save instead of pretending it succeeded', async () => {
    const sampleVideo = sampleVideoDetails[0];
    if (!sampleVideo) {
      throw new Error('Expected the sample detail fixture to contain a video.');
    }

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: true,
        onRetry: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    const dialog = screen.getByRole('dialog', { name: 'Edit video' });
    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed' } });
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText(/bridge is not connected/i)).toBeTruthy());
  });

  it('shows an empty state with a back link', () => {
    render(VideoPage, {
      props: {
        detail: { status: 'empty' },
        sampleMode: false,
        onRetry: vi.fn(),
      },
    });

    expect(screen.getByText('No video selected')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to library/ }).getAttribute('href')).toBe(
      './library.html',
    );
  });

  it('shows a not-connected state and retries', () => {
    const onRetry = vi.fn();

    render(VideoPage, {
      props: {
        detail: {
          status: 'not-connected',
          message: 'The video data source is not connected yet.',
        },
        sampleMode: false,
        onRetry,
      },
    });

    expect(screen.getByText('Video is not connected')).toBeTruthy();
    expect(screen.getByText('The video data source is not connected yet.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('opens the preview form and saves through the video API', async () => {
    const sampleVideo = sampleVideoDetails[0]!;
    const updated = { ...sampleVideo, title: 'Updated from preview' };
    updateMock.mockResolvedValue({ ok: true, video: updated });
    const onUpdated = vi.fn();

    render(VideoPage, {
      props: {
        detail: { status: 'success', video: sampleVideo },
        sampleMode: false,
        onRetry: vi.fn(),
        onUpdated,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Open preview form/ }));
    await tick();
    expect(screen.getByRole('heading', { name: 'Edit entry' })).toBeTruthy();

    fireEvent.input(screen.getByLabelText('Title'), {
      target: { value: 'Updated from preview' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(
      sampleVideo.id,
      expect.objectContaining({ title: 'Updated from preview' }),
    );
    expect(onUpdated).toHaveBeenCalledWith(updated);
  });

  it('shows an error state and retries when retryable', () => {
    const onRetry = vi.fn();

    render(VideoPage, {
      props: {
        detail: {
          status: 'error',
          message: 'The video request failed.',
          retryable: true,
        },
        sampleMode: false,
        onRetry,
      },
    });

    expect(screen.getByText('Could not load video')).toBeTruthy();
    expect(screen.getByText('The video request failed.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
