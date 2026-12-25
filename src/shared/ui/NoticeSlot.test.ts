import { act, cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NoticeSlot from './NoticeSlot.svelte';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('NoticeSlot', () => {
  it('shows a neutral green success notice and dismisses it after two seconds', async () => {
    vi.useFakeTimers();

    const { container } = render(NoticeSlot, {
      props: { text: 'Now using Cloud endpoint.' },
    });

    const notice = screen.getByRole('status');
    expect(notice.textContent).toBe('Now using Cloud endpoint.');
    expect(notice.style.backgroundColor).toBe('rgb(228, 239, 223)');
    expect(notice.style.borderColor).toBe('rgb(93, 122, 93)');
    expect(notice.style.color).toBe('rgb(39, 59, 43)');
    expect(container.querySelector('.notice-slot')).not.toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByRole('status')).toBeNull();
    expect(container.querySelector('.notice-slot')).not.toBeNull();
  });

  it('keeps a reserved empty slot without a visible notice', () => {
    const { container } = render(NoticeSlot, { props: { text: '' } });

    expect(container.querySelector('.notice-slot')).not.toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
