import { describe, expect, it } from 'vitest';
import { normalizeStudyDetail, normalizeStudyList } from './model';

describe('studies model', () => {
  it('normalizes a study list and falls back to source IDs', () => {
    const result = normalizeStudyList({
      items: [
        {
          studyId: 'study-1',
          title: 'Attention, compared',
          sourceVideoIds: ['sample-1', 'sample-2'],
          sourceCount: 2,
          version: 3,
          lastModified: '2026-12-20T09:30:00.000Z',
        },
      ],
      total: 2,
    });

    expect(result.total).toBe(2);
    expect(result.items[0]).toMatchObject({
      id: 'study-1',
      title: 'Attention, compared',
      sourceVideoIds: ['sample-1', 'sample-2'],
      sourceCount: 2,
      version: 3,
      updatedAt: '2026-12-20T09:30:00.000Z',
    });
    expect(result.items[0]?.sources).toEqual([]);
  });

  it('normalizes source metadata and study detail fields', () => {
    const detail = normalizeStudyDetail({
      id: 'study-2',
      title: 'Retrieval review',
      sources: [
        { youtubeId: 'sample-2', title: 'Embedding spaces explained' },
        { youtubeId: 'missing-source', title: null },
      ],
      sourceCount: 2,
      content: '# Retrieval review\n\nBody',
      category: 'machine learning',
      tags: ['retrieval', 'evaluation'],
    });

    expect(detail.sourceVideoIds).toEqual(['sample-2', 'missing-source']);
    expect(detail.sources).toHaveLength(2);
    expect(detail.content).toBe('# Retrieval review\n\nBody');
    expect(detail.category).toBe('machine learning');
    expect(detail.tags).toEqual(['retrieval', 'evaluation']);
    expect(detail.version).toBe(1);
  });

  it('derives sourceCount from sourceVideoIds when sources are absent', () => {
    const result = normalizeStudyList({
      items: [
        {
          studyId: 'study-3',
          title: 'Source-only study',
          sourceVideoIds: ['sample-1', 'sample-2', 'sample-3'],
        },
      ],
      total: 1,
    });

    expect(result.items[0]?.sourceCount).toBe(3);
  });

  it('rejects an invalid list shape', () => {
    expect(() => normalizeStudyList({ items: 'nope' })).toThrow(/items array/);
  });
});
