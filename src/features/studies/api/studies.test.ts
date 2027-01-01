import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import { previewStudyAiEdit, updateStudy } from './studies';

const requestMock = vi.mocked(bridge.request);

// Raw study shape the background handler answers with (studies.get shape:
// study fields plus sources/sourceCount, wrapped in data.study).
function rawStudy(overrides: Record<string, unknown> = {}) {
  return {
    studyId: 'study-1',
    title: 'Renamed study',
    content: '# Body',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    category: 'machine learning',
    tags: ['attention'],
    createdDate: 1767225600000,
    lastModified: 1767312000000,
    version: 3,
    sources: [],
    sourceCount: 1,
    ...overrides,
  };
}

beforeEach(() => {
  requestMock.mockReset();
});

describe('updateStudy', () => {
  it('sends the patch as the studies.update payload', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { study: rawStudy() } });

    await updateStudy('study-1', {
      title: 'Renamed study',
      category: 'machine learning',
      tags: ['attention'],
    });

    expect(requestMock).toHaveBeenCalledWith('studies.update', {
      studyId: 'study-1',
      updates: { title: 'Renamed study', category: 'machine learning', tags: ['attention'] },
    });
  });

  it('normalizes the updated study from data.study', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { study: rawStudy() } });

    await expect(
      updateStudy('study-1', { title: 'Renamed study', category: null, tags: ['attention'] }),
    ).resolves.toEqual({
      ok: true,
      study: {
        id: 'study-1',
        title: 'Renamed study',
        content: '# Body',
        category: 'machine learning',
        sourceVideoIds: ['dQw4w9WgXcQ'],
        sources: [],
        sourceCount: 1,
        tags: ['attention'],
        createdAt: null,
        updatedAt: null,
        version: 3,
      },
    });
  });

  it('tolerates a bare study payload without the data.study wrapper', async () => {
    requestMock.mockResolvedValue({ ok: true, data: rawStudy() });

    const result = await updateStudy('study-1', {
      title: 'Renamed study',
      category: null,
      tags: [],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.study.title).toBe('Renamed study');
    }
  });

  it('maps a not-connected bridge failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(
      updateStudy('study-1', { title: 'Renamed study', category: null, tags: [] }),
    ).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('maps a failed background response', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'Study not found: study-1' },
    });

    await expect(
      updateStudy('study-1', { title: 'Renamed study', category: null, tags: [] }),
    ).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'Study not found: study-1',
    });
  });

  it('rejects a success payload in an unexpected shape', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { study: { title: 42 } } });

    await expect(
      updateStudy('study-1', { title: 'Renamed study', category: null, tags: [] }),
    ).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The study data was in an unexpected shape.',
    });
  });

  it('accepts a content-only patch (content change bumps the version backend-side)', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { study: rawStudy({ version: 4 }) } });

    await updateStudy('study-1', { content: '# Revised body' });

    expect(requestMock).toHaveBeenCalledWith('studies.update', {
      studyId: 'study-1',
      updates: { content: '# Revised body' },
    });
  });
});

describe('previewStudyAiEdit', () => {
  it('sends the content and instruction to the preview-study-ai-edit command', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { content: 'Revised content' } });

    await expect(previewStudyAiEdit('# Draft', 'Make it shorter')).resolves.toEqual({
      ok: true,
      content: 'Revised content',
    });
    expect(requestMock).toHaveBeenCalledWith('preview-study-ai-edit', {
      content: '# Draft',
      instruction: 'Make it shorter',
    });
  });

  it('maps a not-connected bridge failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(previewStudyAiEdit('# Draft', 'Make it shorter')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('maps a failed background response', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'The provider rejected the instruction.' },
    });

    await expect(previewStudyAiEdit('# Draft', 'Make it shorter')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The provider rejected the instruction.',
    });
  });

  it('rejects a success payload without a content string', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { content: 42 } });

    await expect(previewStudyAiEdit('# Draft', 'Make it shorter')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The AI-edit response was in an unexpected shape.',
    });
  });
});
