import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ContextBox from './ContextBox.svelte';
import { CONTEXT_MIME, serializeContextItem, type ContextItem } from './contextSession';

afterEach(() => {
  cleanup();
});

const video: ContextItem = {
  type: 'video',
  id: 'entry-1',
  title: 'How transformers work',
  thumbnail: 'https://img.example/t.jpg',
};
const study: ContextItem = { type: 'study', id: 'study-1', title: 'Attention study' };

function dataTransfer(payload: string | null, types: string[] = [CONTEXT_MIME]) {
  return {
    types,
    getData: (type: string) => (type === CONTEXT_MIME ? payload : ''),
    setData: vi.fn(),
    dropEffect: 'copy',
  };
}

describe('ContextBox', () => {
  it('shows the empty-state hint when no context items exist', () => {
    render(ContextBox, { props: { items: [] } });

    expect(screen.getByText('Drag videos or studies here, or type @')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Chat context' })).toBeTruthy();
  });

  it('renders each context item as a removable card', async () => {
    const onRemoveItem = vi.fn();
    render(ContextBox, { props: { items: [video, study], onRemoveItem } });

    expect(screen.queryByText('Drag videos or studies here, or type @')).toBeNull();
    expect(screen.getByText('How transformers work')).toBeTruthy();
    expect(screen.getByText('Attention study')).toBeTruthy();
    expect(screen.getByText('Video')).toBeTruthy();
    expect(screen.getByText('Study')).toBeTruthy();
    expect(document.querySelector('img')?.getAttribute('src')).toBe('https://img.example/t.jpg');

    await fireEvent.click(
      screen.getByRole('button', { name: 'Remove How transformers work from context' }),
    );
    expect(onRemoveItem).toHaveBeenCalledWith(video);

    await fireEvent.click(
      screen.getByRole('button', { name: 'Remove Attention study from context' }),
    );
    expect(onRemoveItem).toHaveBeenCalledWith(study);
  });

  it('adds the dropped ref when the payload carries the context mime type', async () => {
    const onAddItem = vi.fn();
    render(ContextBox, { props: { items: [], onAddItem } });

    const box = screen.getByRole('group', { name: 'Chat context' });
    await fireEvent.drop(box, {
      dataTransfer: dataTransfer(serializeContextItem(video)),
    });

    expect(onAddItem).toHaveBeenCalledWith(video);
  });

  it('ignores drops without the context mime type or with malformed payloads', async () => {
    const onAddItem = vi.fn();
    render(ContextBox, { props: { items: [], onAddItem } });

    const box = screen.getByRole('group', { name: 'Chat context' });
    await fireEvent.drop(box, {
      dataTransfer: dataTransfer(serializeContextItem(video), ['text/plain']),
    });
    await fireEvent.drop(box, { dataTransfer: dataTransfer('not json') });
    await fireEvent.drop(box, { dataTransfer: dataTransfer(null) });

    expect(onAddItem).not.toHaveBeenCalled();
  });

  it('highlights while a context drag is over the box', async () => {
    render(ContextBox, { props: { items: [] } });

    const box = screen.getByRole('group', { name: 'Chat context' });
    expect(box.className).not.toContain('drag-active');

    await fireEvent.dragOver(box, { dataTransfer: dataTransfer(serializeContextItem(video)) });
    expect(box.className).toContain('drag-active');

    await fireEvent.dragLeave(box);
    expect(box.className).not.toContain('drag-active');

    // Foreign drags never highlight the box.
    await fireEvent.dragOver(box, { dataTransfer: dataTransfer(null, ['text/plain']) });
    expect(box.className).not.toContain('drag-active');
  });
});
