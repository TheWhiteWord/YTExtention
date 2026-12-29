import { cleanup, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import AboutSection from './AboutSection.svelte';

afterEach(() => {
  cleanup();
});

describe('AboutSection', () => {
  it('shows the app name and extension version in one row with an Update button', () => {
    render(AboutSection);

    const row = screen.getByText('YouTube Knowledge Shelf').closest('.about-row');
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getByText(/^Version 1\.0\.0 · Build /)).toBeTruthy();
    expect(within(row as HTMLElement).getByRole('button', { name: 'Update' })).toBeTruthy();
    expect(screen.queryByText('Updates via Chrome.')).toBeNull();
  });

  it('keeps the section free of sample and diagnostic metadata', () => {
    render(AboutSection);

    expect(screen.queryByText(/sample/i)).toBeNull();
    expect(screen.queryByText(/diagnostic/i)).toBeNull();
    expect(screen.queryByText(/advanced/i)).toBeNull();
    expect(screen.queryByText(/not connected/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Update' })).toBeTruthy();
  });
});
