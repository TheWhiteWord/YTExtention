import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import {
  aiEditVideoFieldPreview,
  deleteVideoDetail,
  regenerateVideoAllPreview,
  regenerateVideoField,
  regenerateVideoFieldPreview,
} from './video';

const requestMock = vi.mocked(bridge.request);

beforeEach(() => {
  requestMock.mockReset();
});

describe('deleteVideoDetail', () => {
  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'BRIDGE_NOT_CONNECTED',
        message: 'The bridge is not connected yet.',
      },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
    expect(requestMock).toHaveBeenCalledWith('video.delete', { videoId: 'sample-1' });
  });

  it('maps a backend failure to an error result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'REQUEST_FAILED',
        message: 'The delete request failed.',
      },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The delete request failed.',
    });
  });

  it('accepts a successful delete', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { videoId: 'sample-1', deleted: true },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: true,
      videoId: 'sample-1',
      deleted: true,
    });
  });

  it('accepts an idempotent no-op for an already-missing video', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { videoId: 'sample-1', deleted: false },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: true,
      videoId: 'sample-1',
      deleted: false,
    });
  });

  it('rejects a mismatched response shape', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { videoId: 'other', deleted: true },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The delete response was in an unexpected shape.',
    });
  });
});

describe('regenerateVideoField', () => {
  it('sends the field and instruction and returns the new value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { newValue: ['attention', 'transformers'] },
    });

    await expect(regenerateVideoField('sample-1', 'tags', 'Focus on evaluation')).resolves.toEqual({
      ok: true,
      value: ['attention', 'transformers'],
    });
    expect(requestMock).toHaveBeenCalledWith('regenerate-ai-field', {
      videoEntryId: 'sample-1',
      field: 'tags',
      feedback: 'Focus on evaluation',
    });
  });

  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'BRIDGE_NOT_CONNECTED',
        message: 'The bridge is not connected yet.',
      },
    });

    await expect(regenerateVideoField('sample-1', 'category', '')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('rejects a response without a value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {},
    });

    await expect(regenerateVideoField('sample-1', 'tags', '')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The regeneration response was missing a value.',
    });
  });
});

describe('regenerateVideoFieldPreview', () => {
  it('sends the preview command and returns the candidate value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { newValue: 'A candidate summary' },
    });

    await expect(
      regenerateVideoFieldPreview('sample-1', 'summary', 'Make it shorter'),
    ).resolves.toEqual({ ok: true, value: 'A candidate summary' });
    expect(requestMock).toHaveBeenCalledWith('preview-regenerate-ai-field', {
      videoEntryId: 'sample-1',
      field: 'summary',
      feedback: 'Make it shorter',
    });
  });

  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'BRIDGE_NOT_CONNECTED',
        message: 'The bridge is not connected yet.',
      },
    });

    await expect(regenerateVideoFieldPreview('sample-1', 'tags', '')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('rejects a response without a value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {},
    });

    await expect(regenerateVideoFieldPreview('sample-1', 'category', '')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The preview regeneration response was missing a value.',
    });
  });
});

describe('regenerateVideoAllPreview', () => {
  it('sends the bulk command and returns candidate values', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        newValues: {
          summary: 'New summary',
          category: 'Programming',
          tags: ['js', 'web'],
        },
        errors: {},
      },
    });

    await expect(regenerateVideoAllPreview('sample-1', 'Make it shorter')).resolves.toEqual({
      ok: true,
      newValues: {
        summary: 'New summary',
        category: 'Programming',
        tags: ['js', 'web'],
      },
      errors: {},
    });
    expect(requestMock).toHaveBeenCalledWith('preview-regenerate-all', {
      videoEntryId: 'sample-1',
      feedback: 'Make it shorter',
    });
  });

  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'BRIDGE_NOT_CONNECTED',
        message: 'The bridge is not connected yet.',
      },
    });

    await expect(regenerateVideoAllPreview('sample-1', '')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('rejects a response without new values', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {},
    });

    await expect(regenerateVideoAllPreview('sample-1', '')).resolves.toEqual({
      ok: true,
      newValues: {},
      errors: {},
    });
  });
});

describe('aiEditVideoFieldPreview', () => {
  it('sends the AI-edit command and returns the candidate value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { newValue: 'An edited summary' },
    });

    await expect(
      aiEditVideoFieldPreview('sample-1', 'summary', 'Make it shorter'),
    ).resolves.toEqual({ ok: true, value: 'An edited summary' });
    expect(requestMock).toHaveBeenCalledWith('preview-ai-edit-field', {
      videoEntryId: 'sample-1',
      field: 'summary',
      instruction: 'Make it shorter',
    });
  });

  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'BRIDGE_NOT_CONNECTED',
        message: 'The bridge is not connected yet.',
      },
    });

    await expect(aiEditVideoFieldPreview('sample-1', 'tags', '')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('rejects a response without a value', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {},
    });

    await expect(aiEditVideoFieldPreview('sample-1', 'category', '')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The preview AI-edit response was missing a value.',
    });
  });
});
