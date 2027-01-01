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

  it('renders no AI affordance without aiEditable', () => {
    render(EditableDetailSection, {
      props: {
        id: 'summary',
        title: 'Summary',
        value: 'Old summary',
        emptyLabel: 'No summary yet.',
        onSave: vi.fn(),
      },
    });

    expect(screen.queryByRole('button', { name: 'Edit Summary with AI' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Summary' })).toBeTruthy();
  });

  it('applies an AI edit and shows the parent-patched value', async () => {
    const onAiEdit = vi.fn().mockResolvedValue('AI revised summary');
    const props = {
      id: 'summary',
      title: 'Summary',
      value: 'Old summary',
      emptyLabel: 'No summary yet.',
      onSave: vi.fn(),
      aiEditable: true,
      onAiEdit,
    };
    const { rerender } = render(EditableDetailSection, { props });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary with AI' }));
    fireEvent.input(await screen.findByRole('textbox', { name: 'Instruction for the AI edit' }), {
      target: { value: 'Shorten it' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(onAiEdit).toHaveBeenCalledWith('Shorten it'));

    // The parent patches the value prop with the revised text.
    await rerender({ ...props, value: 'AI revised summary' });
    expect(screen.queryByRole('textbox', { name: 'Instruction for the AI edit' })).toBeNull();
    expect(screen.getByText('AI revised summary')).toBeTruthy();
  });

  it('shows an inline error and keeps the value when the AI edit fails', async () => {
    const onAiEdit = vi.fn().mockResolvedValue(null);

    render(EditableDetailSection, {
      props: {
        id: 'summary',
        title: 'Summary',
        value: 'Old summary',
        emptyLabel: 'No summary yet.',
        onSave: vi.fn(),
        aiEditable: true,
        onAiEdit,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary with AI' }));
    fireEvent.input(await screen.findByRole('textbox', { name: 'Instruction for the AI edit' }), {
      target: { value: 'Shorten it' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByText('The AI edit failed. The section is unchanged.')).toBeTruthy();
    expect(onAiEdit).toHaveBeenCalledWith('Shorten it');
    expect(screen.getByText('Old summary')).toBeTruthy();
  });

  it('keeps the AI panel and the manual editor from stacking', async () => {
    render(EditableDetailSection, {
      props: {
        id: 'summary',
        title: 'Summary',
        value: 'Old summary',
        emptyLabel: 'No summary yet.',
        onSave: vi.fn(),
        aiEditable: true,
        onAiEdit: vi.fn(),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary with AI' }));
    expect(
      await screen.findByRole('textbox', { name: 'Instruction for the AI edit' }),
    ).toBeTruthy();

    // Opening the manual editor closes the AI panel.
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Summary' }));
    expect(screen.queryByRole('textbox', { name: 'Instruction for the AI edit' })).toBeNull();
    expect(await screen.findByLabelText('Summary editor')).toBeTruthy();
  });
});
