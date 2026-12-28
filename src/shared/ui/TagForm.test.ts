import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import TagForm from './TagForm.svelte';

afterEach(() => {
  cleanup();
});

describe('TagForm', () => {
  it('does not remove a chip until one is selected', async () => {
    const { container } = render(TagForm, {
      props: {
        label: 'Tags',
        chips: ['alpha', 'beta'],
        ariaPrefix: 'Tag',
      },
    });

    const remove = screen.getByRole('button', { name: 'Remove tag' });
    expect((remove as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(remove);
    await tick();
    expect(container.querySelectorAll('.chip-input')).toHaveLength(2);

    fireEvent.pointerDown(screen.getByLabelText('Tag 1'));
    await tick();
    const removeAfter = screen.getByRole('button', { name: 'Remove tag' });
    expect((removeAfter as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(removeAfter);
    await tick();

    expect(container.querySelectorAll('.chip-input')).toHaveLength(1);
    expect(container.querySelector('.chip-input')).toBeTruthy();
    expect((container.querySelector('.chip-input') as HTMLInputElement).value).toBe('beta');
  });

  it('removes a selected category chip', async () => {
    const { container } = render(TagForm, {
      props: {
        label: 'Category',
        chips: ['ml', 'research'],
        ariaPrefix: 'Category',
      },
    });

    fireEvent.pointerDown(screen.getByLabelText('Category 2'));
    await tick();
    fireEvent.click(screen.getByRole('button', { name: 'Remove category' }));
    await tick();

    expect(container.querySelectorAll('.chip-input')).toHaveLength(1);
    expect((container.querySelector('.chip-input') as HTMLInputElement).value).toBe('ml');
  });
});
