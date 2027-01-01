import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Icon from './Icon.svelte';

describe('Icon', () => {
  it.each([
    ['add', 2],
    ['edit', 2],
    ['edit-ai', 4],
    ['remove', 1],
    ['refresh', 2],
    ['chevron-down', 1],
    ['library', 2],
  ] as const)('renders the %s line icon', (name, paths) => {
    const { container } = render(Icon, { props: { name, size: 24 } });
    const svg = container.querySelector('svg');

    expect(svg?.getAttribute('width')).toBe('24');
    expect(svg?.querySelectorAll('path')).toHaveLength(paths);
  });

  it('renders the temporary YouTube icon as a red play tile', () => {
    const { container } = render(Icon, { props: { name: 'youtube', size: 16 } });
    const svg = container.querySelector('svg');

    expect(svg?.getAttribute('width')).toBe('16');
    expect(svg?.querySelector('rect')?.getAttribute('fill')).toBe('#c25b4e');
    expect(svg?.querySelector('path')?.getAttribute('fill')).toBe('#ffffff');
  });
});
