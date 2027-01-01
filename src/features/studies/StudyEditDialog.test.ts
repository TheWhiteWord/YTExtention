import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StudyEditDialog from './StudyEditDialog.svelte';
import { sampleStudyDetails } from './fixtures/sampleStudies';

afterEach(() => {
  cleanup();
});

describe('StudyEditDialog', () => {
  const study = sampleStudyDetails['study-1'];
  if (!study) {
    throw new Error('Expected the sample study fixture to contain a study.');
  }

  it('edits title, category, and tags without video-only fields', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();

    render(StudyEditDialog, { props: { study, onSave, onClose } });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit study' })).toBeTruthy());

    expect(screen.queryByLabelText('Collection 1')).toBeNull();
    expect(screen.queryByLabelText('Watch status')).toBeNull();

    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed study' } });
    fireEvent.input(screen.getByLabelText('Category 1'), {
      target: { value: 'Machine learning (revised)' },
    });
    fireEvent.focus(screen.getByLabelText('Tag 2'));
    await tick();
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag' }));
    await tick();
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    await tick();
    fireEvent.input(screen.getByLabelText('Tag 2'), { target: { value: 'evaluation' } });

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'Renamed study',
        category: 'Machine learning (revised)',
        tags: ['attention', 'evaluation'],
      }),
    );
  });

  it('shows the save error and stays open when onSave fails', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: false, message: 'Study not found: study-1' });
    const onClose = vi.fn();

    render(StudyEditDialog, { props: { study, onSave, onClose } });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit study' })).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed study' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Study not found'));
    expect(onClose).not.toHaveBeenCalled();
    // The dialog reports the failure and re-enables saving for a retry.
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    expect(screen.queryByText(/not wired/i)).toBeNull();
  });

  it('closes on a successful save without any prototype notice', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();

    render(StudyEditDialog, { props: { study, onSave, onClose } });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit study' })).toBeTruthy());
    expect(screen.queryByText(/not wired/i)).toBeNull();
    expect(screen.queryByText(/Prototype/i)).toBeNull();

    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed study' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
