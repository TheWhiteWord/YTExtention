import { act, cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AutoDismissNotice from './AutoDismissNotice.svelte';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('AutoDismissNotice', () => {
  it('renders the text and custom colors, then dismisses after the duration', async () => {
    vi.useFakeTimers();

    render(AutoDismissNotice, {
      props: {
        text: 'Video deleted.',
        backgroundColor: '#dda596',
        textColor: '#1d2f30',
        duration: 1000,
      },
    });

    const notice = screen.getByRole('status');
    expect(notice.textContent).toBe('Video deleted.');
    expect(notice.style.backgroundColor).toBe('rgb(221, 165, 150)');
    expect(notice.style.color).toBe('rgb(29, 47, 48)');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('defaults to a two-second auto-dismiss', async () => {
    vi.useFakeTimers();

    render(AutoDismissNotice, { props: { text: 'Saved.' } });

    expect(screen.getByRole('status')).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(1999);
    });
    expect(screen.getByRole('status')).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('renders nothing for empty text', () => {
    render(AutoDismissNotice, { props: { text: '' } });

    expect(screen.queryByRole('status')).toBeNull();
  });
});
