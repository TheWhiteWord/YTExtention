import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatPanelPreview from './ChatPanelPreview.svelte';

afterEach(() => {
  cleanup();
  // The preview reads the selected context from the query string.
  window.history.pushState({}, '', '/');
});

describe('ChatPanelPreview', () => {
  it('marks the page as mock data without a backend', () => {
    render(ChatPanelPreview);

    expect(screen.getByText('Mock data · no backend')).toBeTruthy();
    expect(screen.getByText('Chat panel prototype')).toBeTruthy();
  });

  it('labels the selected context outside the panel (no context box anymore)', () => {
    render(ChatPanelPreview);

    expect(screen.getByText(/Context: Savable video/)).toBeTruthy();
    expect(screen.queryByText('Context', { exact: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Library' })).toBeNull();
    // The catalogue still renders inside the panel.
    expect(screen.getByRole('heading', { name: 'Review before saving' })).toBeTruthy();
  });

  it('offers the context preview states', () => {
    render(ChatPanelPreview);

    expect(screen.getByRole('link', { name: 'Savable video' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Already saved' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Plugin page' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'External URL' })).toBeTruthy();
  });

  it('renders the D&D context box with its sample card and quick actions', () => {
    render(ChatPanelPreview);

    const box = screen.getByRole('group', { name: 'Chat context' });
    expect(within(box).getByText('How transformers work')).toBeTruthy();
    expect(
      within(box).getByRole('button', { name: 'Remove How transformers work from context' }),
    ).toBeTruthy();

    // One video in context: Analyze and Find gaps show. 'Save as study'
    // belongs to result blocks, never raw context (design §4).
    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    expect(within(nav).getByRole('button', { name: 'Analyze' })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: 'Find gaps' })).toBeTruthy();
    expect(within(nav).queryByRole('button', { name: 'Save as study' })).toBeNull();

    // The old chips row and action bar are gone.
    expect(screen.queryByRole('button', { name: 'Attention explained' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Actions' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Depth/ })).toBeNull();

    expect(screen.getByRole('heading', { name: 'Review before saving' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to library' })).toBeTruthy();
  });

  it('renders no catalogue blocks for the external-url context', () => {
    window.history.pushState({}, '', '/?context=external-url');
    render(ChatPanelPreview);

    expect(screen.getByText(/Context: External URL/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Review before saving' })).toBeNull();
    // Context is explicit: the D&D box still renders regardless of page state.
    expect(screen.getByRole('group', { name: 'Chat context' })).toBeTruthy();
  });

  it('shows the Generation block collapsed by default and expands on toggle', async () => {
    render(ChatPanelPreview);

    // Collapsed by default: only the toggle renders, not the row contents.
    const toggle = screen.getByRole('button', { name: 'Generation' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('generation-settings');
    expect(screen.queryByLabelText('Depth')).toBeNull();
    expect(screen.queryByLabelText('Direction')).toBeNull();

    // Expanding shows the sample session-local state: standard depth and the
    // 'technical' direction selected in the single-select.
    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect((screen.getByLabelText('Depth') as HTMLSelectElement).value).toBe('standard');
    const direction = screen.getByLabelText('Direction') as HTMLSelectElement;
    expect(direction.value).toBe('technical');
    expect(
      within(direction)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['No direction', 'Technical', 'Educational', 'Research']);

    // The catalogue drives the sample state locally (session-local state).
    await fireEvent.change(direction, { target: { value: 'educational' } });
    expect((screen.getByLabelText('Direction') as HTMLSelectElement).value).toBe('educational');

    // 'No direction' clears the sample selection.
    await fireEvent.change(direction, { target: { value: '' } });
    expect((screen.getByLabelText('Direction') as HTMLSelectElement).value).toBe('');

    // The depth selector drives the sample state too.
    await fireEvent.change(screen.getByLabelText('Depth'), { target: { value: 'deep' } });
    expect((screen.getByLabelText('Depth') as HTMLSelectElement).value).toBe('deep');
  });
});
