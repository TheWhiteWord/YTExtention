import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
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
});
