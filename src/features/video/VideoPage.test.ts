import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VideoPage from './VideoPage.svelte';
import { sampleVideoDetails } from './fixtures/sampleVideoDetails';
import { deleteVideoDetail } from './api/video';

vi.mock('./api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api/video')>();
  return {
    ...actual,
    deleteVideoDetail: vi.fn(),
  };
});

const deleteMock = vi.mocked(deleteVideoDetail);

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  deleteMock.mockReset();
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

  it('offers inline section editing and keeps the study card read-only', () => {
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

  it('puts the video actions in the mockup order', () => {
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
    const links = Array.from(nav.querySelectorAll('a'));
    const buttons = Array.from(nav.querySelectorAll('button'));

    expect(links.map((link) => link.textContent)).toEqual(['← All videos', 'Watch on YouTube']);
    expect(buttons.map((button) => button.textContent)).toEqual(['Edit', 'Delete']);
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false);
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false);
    expect((buttons[1] as HTMLButtonElement).title).toBe('Delete this sample video');

    const order = nav.textContent ?? '';
    expect(order.indexOf('All videos')).toBeLessThan(order.indexOf('Edit'));
    expect(order.indexOf('Edit')).toBeLessThan(order.indexOf('Delete'));
    expect(order.indexOf('Delete')).toBeLessThan(order.indexOf('Watch on YouTube'));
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Delete this video?' })).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));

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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Delete this video?' })).toBeTruthy(),
    );
    expect(screen.getByText(/removed from this sample preview/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));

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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Delete this video?' })).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }));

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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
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
