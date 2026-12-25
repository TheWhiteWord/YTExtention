import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AsyncBoundaryFixture from './AsyncBoundaryFixture.svelte';
import StatePanel from './StatePanel.svelte';

afterEach(() => {
  cleanup();
});

describe('StatePanel', () => {
  it('renders loading as a busy status region', () => {
    render(StatePanel, {
      props: { state: 'loading', title: 'Loading', description: 'Please wait.' },
    });

    const panel = screen.getByRole('status');
    expect(panel.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(screen.getByText('Please wait.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders empty as a polite status region', () => {
    render(StatePanel, {
      props: { state: 'empty', title: 'Nothing here yet', description: 'No items.' },
    });

    const panel = screen.getByRole('status');
    expect(panel.getAttribute('aria-busy')).toBe('false');
    expect(screen.getByText('Nothing here yet')).toBeTruthy();
    expect(screen.getByText('No items.')).toBeTruthy();
  });

  it('renders not-connected as a polite status region with retry', () => {
    const onAction = vi.fn();

    render(StatePanel, {
      props: {
        state: 'not-connected',
        title: 'Library not connected',
        description: 'The Library data source is not connected yet.',
        actionLabel: 'Retry',
        onAction,
      },
    });

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Library not connected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('renders errors as an alert with a retry action', () => {
    const onAction = vi.fn();

    render(StatePanel, {
      props: {
        state: 'error',
        title: 'Something went wrong',
        description: 'Try again.',
        actionLabel: 'Retry',
        onAction,
      },
    });

    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('renders partial results', () => {
    render(StatePanel, {
      props: {
        state: 'partial',
        title: 'Partial results',
        description: 'Some content may be missing.',
      },
    });

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('Partial results')).toBeTruthy();
    expect(screen.getByText('Some content may be missing.')).toBeTruthy();
  });

  it('renders success/ready content', () => {
    render(StatePanel, {
      props: { state: 'success', title: 'Ready', description: 'This view is ready.' },
    });

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('Ready')).toBeTruthy();
  });
});

describe('AsyncBoundary', () => {
  it('renders loading copy instead of children', () => {
    render(AsyncBoundaryFixture, { props: { status: 'loading' } });

    expect(screen.getByText('Loading')).toBeTruthy();
    expect(screen.queryByText('Loaded content')).toBeNull();
  });

  it('renders empty copy', () => {
    render(AsyncBoundaryFixture, { props: { status: 'empty' } });

    expect(screen.getByText('Nothing here yet')).toBeTruthy();
    expect(screen.queryByText('Loaded content')).toBeNull();
  });

  it('renders error copy', () => {
    render(AsyncBoundaryFixture, { props: { status: 'error' } });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText('Loaded content')).toBeNull();
  });

  it('renders partial copy', () => {
    render(AsyncBoundaryFixture, { props: { status: 'partial' } });

    expect(screen.getByText('Partial results')).toBeTruthy();
    expect(screen.queryByText('Loaded content')).toBeNull();
  });

  it('renders children on success', () => {
    render(AsyncBoundaryFixture, { props: { status: 'success' } });

    expect(screen.getByText('Loaded content')).toBeTruthy();
  });
});
