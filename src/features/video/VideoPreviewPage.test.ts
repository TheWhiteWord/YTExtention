import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoPreviewPage from './VideoPreviewPage.svelte';
import { sampleVideoDetails } from './fixtures/sampleVideoDetails';

afterEach(() => {
  cleanup();
});

describe('VideoPreviewPage', () => {
  it('renders the saved entry layout without saved-only actions', () => {
    const onCancel = vi.fn();

    render(VideoPreviewPage, {
      props: {
        video: sampleVideoDetails[0]!,
        onCancel,
      },
    });

    expect(screen.getByRole('heading', { name: 'Attention fundamentals' })).toBeTruthy();
    expect(screen.getByText(/Design sample: an introduction to attention/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit video' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /← Back/ })).toBeTruthy();
    expect(screen.getByText(/Preview · unsaved/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Watch on YouTube' })).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('updates the draft inline and reports a prototype save', async () => {
    const onCancel = vi.fn();

    render(VideoPreviewPage, {
      props: {
        video: sampleVideoDetails[0]!,
        onCancel,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary' }));
    const textarea = (await waitFor(() => screen.getByLabelText('Summary editor'))) as HTMLElement;
    fireEvent.input(textarea, { target: { value: 'Preview draft summary' } });
    fireEvent.submit(textarea.closest('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText('Preview draft summary')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: saving this preview is not wired yet.',
    );
  });

  it('updates the draft from the full editor', async () => {
    render(VideoPreviewPage, {
      props: {
        video: sampleVideoDetails[0]!,
        onCancel: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));
    const title = await waitFor(() => screen.getByLabelText('Title'));
    fireEvent.input(title, { target: { value: 'Renamed preview' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Renamed preview' })).toBeTruthy(),
    );
  });

  it('cancels without saving', () => {
    const onCancel = vi.fn();

    render(VideoPreviewPage, {
      props: {
        video: sampleVideoDetails[0]!,
        onCancel,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /← Back/ }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
