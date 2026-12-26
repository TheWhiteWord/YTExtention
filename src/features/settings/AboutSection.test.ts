import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import AboutSection from './AboutSection.svelte';

afterEach(() => {
  cleanup();
});

describe('AboutSection', () => {
  it('shows the app name and extension version', () => {
    render(AboutSection);

    expect(screen.getByText('YouTube Knowledge Shelf')).toBeTruthy();
    expect(screen.getByText('Version 1.0.0')).toBeTruthy();
    expect(screen.getByText('Updates via Chrome.')).toBeTruthy();
  });

  it('keeps the section free of sample and diagnostic metadata', () => {
    render(AboutSection);

    expect(screen.queryByText(/sample/i)).toBeNull();
    expect(screen.queryByText(/diagnostic/i)).toBeNull();
    expect(screen.queryByText(/advanced/i)).toBeNull();
    expect(screen.queryByText(/not connected/i)).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
