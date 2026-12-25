import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EditableDetailSection from './EditableDetailSection.svelte';

afterEach(() => {
  cleanup();
});

describe('EditableDetailSection', () => {
  it('opens with the current value and saves a new value', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    const { rerender } = render(EditableDetailSection, {
      props: {
        id: 'summary',
        title: 'Summary',
        value: 'Old summary',
        emptyLabel: 'No summary yet.',
        onSave,
      },
    });

    const viewCard = screen.getByText('Old summary').closest('.detail-card');

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary' }));

    const textarea = (await waitFor(() => screen.getByLabelText('Summary editor'))) as HTMLElement;
    expect((textarea as HTMLTextAreaElement).value).toBe('Old summary');
    expect(textarea.closest('.detail-card')).toBe(viewCard);

    fireEvent.input(textarea, { target: { value: 'New summary' } });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Save' }).closest('form') as HTMLFormElement,
    );

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('New summary'));

    await rerender({
      id: 'summary',
      title: 'Summary',
      value: 'New summary',
      emptyLabel: 'No summary yet.',
      onSave,
    });

    expect(screen.queryByLabelText('Summary editor')).toBeNull();
    expect(screen.getByText('New summary')).toBeTruthy();
  });

  it('cancels without saving', async () => {
    const onSave = vi.fn();

    render(EditableDetailSection, {
      props: {
        id: 'notes',
        title: 'My notes',
        value: 'Old notes',
        emptyLabel: 'No notes yet.',
        onSave,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit My notes' }));
    const textarea = (await waitFor(() => screen.getByLabelText('My notes editor'))) as HTMLElement;
    fireEvent.input(textarea, { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onSave).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText('My notes editor')).toBeNull());
    expect(screen.getByText('Old notes')).toBeTruthy();
  });
});
