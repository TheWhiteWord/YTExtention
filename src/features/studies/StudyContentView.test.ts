import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StudyContentView from './StudyContentView.svelte';

afterEach(() => {
  cleanup();
});

describe('StudyContentView', () => {
  it('renders markdown headings and lists', () => {
    render(StudyContentView, {
      props: { content: '## Key themes\n\n- One thing\n- Another thing' },
    });

    expect(screen.getByRole('heading', { name: 'Key themes' })).toBeTruthy();
    expect(screen.getByText('One thing')).toBeTruthy();
    expect(screen.getByText('Another thing')).toBeTruthy();
  });

  it('sanitizes raw HTML and opens external links safely', () => {
    const { container } = render(StudyContentView, {
      props: {
        content:
          '<script>window.__studyXss = 1</script><b>Bold</b>\n\n[source](https://example.com)',
      },
    });

    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('Bold')).toBeTruthy();

    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('shows an empty state when there is no content', () => {
    render(StudyContentView, { props: { content: '   ' } });

    expect(screen.getByText('This study has no content yet.')).toBeTruthy();
  });

  it('shows no edit buttons when not editable', () => {
    render(StudyContentView, { props: { content: 'Body' } });

    expect(screen.queryByRole('button', { name: 'Edit content' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit with AI' })).toBeNull();
  });

  describe('manual edit', () => {
    it('enters edit mode, saves through onSaveContent, and exits on success', async () => {
      const onSaveContent = vi.fn().mockResolvedValue(true);
      render(StudyContentView, {
        props: { content: 'Original body', editable: true, onSaveContent },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));

      const textarea = screen.getByLabelText('Content');
      expect(textarea).toHaveProperty('value', 'Original body');
      await fireEvent.input(textarea, { target: { value: 'Revised body' } });
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(onSaveContent).toHaveBeenCalledWith('Revised body'));
      await waitFor(() => expect(screen.queryByLabelText('Content')).toBeNull());
      // The parent owns the content prop; the rendered markdown comes back.
      expect(screen.getByText('Original body')).toBeTruthy();
    });

    it('cancels without calling onSaveContent', async () => {
      const onSaveContent = vi.fn();
      render(StudyContentView, {
        props: { content: 'Original body', editable: true, onSaveContent },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
      await fireEvent.input(screen.getByLabelText('Content'), {
        target: { value: 'Revised body' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(onSaveContent).not.toHaveBeenCalled();
      expect(screen.queryByLabelText('Content')).toBeNull();
      expect(screen.getByText('Original body')).toBeTruthy();
    });

    it('stays in edit mode with an inline error when saving fails', async () => {
      const onSaveContent = vi.fn().mockResolvedValue(false);
      render(StudyContentView, {
        props: { content: 'Original body', editable: true, onSaveContent },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
      await fireEvent.input(screen.getByLabelText('Content'), {
        target: { value: 'Revised body' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(
        screen.getByText('The content could not be saved. Your edit is still below.'),
      ).toBeTruthy();
      // The editor stays open with the unsaved text intact.
      expect(screen.getByLabelText('Content')).toHaveProperty('value', 'Revised body');
    });

    it('stays in edit mode when onSaveContent throws', async () => {
      const onSaveContent = vi.fn().mockRejectedValue(new Error('network down'));
      render(StudyContentView, {
        props: { content: 'Original body', editable: true, onSaveContent },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.getByLabelText('Content')).toBeTruthy();
    });
  });

  describe('AI edit', () => {
    it('applies an instruction through onAiEdit and closes on success', async () => {
      let resolveAi: (value: string | null) => void = () => {};
      const onAiEdit = vi.fn(
        () =>
          new Promise<string | null>((resolve) => {
            resolveAi = resolve;
          }),
      );
      render(StudyContentView, {
        props: { content: 'Original body', aiEditable: true, onAiEdit },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit with AI' }));
      await fireEvent.input(screen.getByLabelText('Instruction for the AI edit'), {
        target: { value: 'Make it shorter' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

      // Pending state while the request is in flight.
      expect(screen.getByRole('button', { name: 'Applying…' })).toHaveProperty('disabled', true);
      expect(onAiEdit).toHaveBeenCalledWith('Make it shorter');

      resolveAi('Revised body');
      await waitFor(() =>
        expect(screen.queryByLabelText('Instruction for the AI edit')).toBeNull(),
      );
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('keeps the instruction box open with an inline error when the AI edit fails', async () => {
      const onAiEdit = vi.fn().mockResolvedValue(null);
      render(StudyContentView, {
        props: { content: 'Original body', aiEditable: true, onAiEdit },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit with AI' }));
      await fireEvent.input(screen.getByLabelText('Instruction for the AI edit'), {
        target: { value: 'Make it shorter' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.getByText('The AI edit failed. The content is unchanged.')).toBeTruthy();
      expect(screen.getByLabelText('Instruction for the AI edit')).toBeTruthy();
      expect(screen.getByText('Original body')).toBeTruthy();
    });

    it('does not apply an empty instruction', async () => {
      const onAiEdit = vi.fn();
      render(StudyContentView, {
        props: { content: 'Original body', aiEditable: true, onAiEdit },
      });

      await fireEvent.click(screen.getByRole('button', { name: 'Edit with AI' }));

      expect(screen.getByRole('button', { name: 'Apply' })).toHaveProperty('disabled', true);
      expect(onAiEdit).not.toHaveBeenCalled();
    });
  });
});
