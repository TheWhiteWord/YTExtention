import { describe, expect, it } from 'vitest';
import {
  agentCommandLabel,
  chatBlocksFor,
  chatCatalogue,
  chatContexts,
  chatSourceFromCard,
} from './chatModel';

describe('chatSourceFromCard', () => {
  it('keeps the entry id from entryId / videoEntryId / id when it is a non-empty string', () => {
    expect(chatSourceFromCard({ title: 'Src', entryId: 'entry-1' })).toEqual({
      title: 'Src',
      entryId: 'entry-1',
    });
    expect(chatSourceFromCard({ title: 'Src', videoEntryId: 'entry-2' })).toEqual({
      title: 'Src',
      entryId: 'entry-2',
    });
    expect(chatSourceFromCard({ title: 'Src', id: 'entry-3' })).toEqual({
      title: 'Src',
      entryId: 'entry-3',
    });
    // entryId wins over the fallbacks; empty or non-string ids are dropped.
    expect(chatSourceFromCard({ title: 'Src', entryId: 'entry-1', id: 'entry-3' })).toEqual({
      title: 'Src',
      entryId: 'entry-1',
    });
    expect(chatSourceFromCard({ title: 'Src', entryId: '' })).toEqual({ title: 'Src' });
    expect(chatSourceFromCard({ title: 'Src', entryId: 42 })).toEqual({ title: 'Src' });
  });
});

describe('result blocks', () => {
  it('carry the generated content Save as study persists (design §4)', () => {
    const result = chatCatalogue.find((block) => block.type === 'result');

    expect(result).toMatchObject({
      type: 'result',
      title: '2 gaps found',
      content: 'Training cost\nPositional encoding',
      // The pipeline's tags/category ride along for 'Save as study'.
      tags: ['ai', 'attention'],
      category: 'Machine learning',
    });
  });
});

describe('agentCommandLabel', () => {
  it('labels known commands and falls back to the raw slash name', () => {
    expect(agentCommandLabel('analyze')).toBe('Analyze');
    expect(agentCommandLabel('compare')).toBe('Compare');
    expect(agentCommandLabel('gaps')).toBe('Find gaps');
    expect(agentCommandLabel('deep-dive')).toBe('/deep-dive');
  });
});

describe('chatBlocksFor', () => {
  it('uses the catalogue for a savable video without a separate quick-preview block', () => {
    expect(chatBlocksFor(chatContexts[0]!)).toEqual(chatCatalogue);
  });

  it('uses the catalogue for an already-saved video', () => {
    expect(chatBlocksFor(chatContexts[1]!)).toEqual(chatCatalogue);
  });

  it('returns no conversation blocks for a non-video page', () => {
    expect(chatBlocksFor(chatContexts[3]!)).toEqual([]);
  });

  it('uses the normal catalogue for plugin pages', () => {
    expect(chatBlocksFor(chatContexts[2]!)).toEqual(chatCatalogue);
  });

  it('keeps context details minimal', () => {
    expect(chatContexts[0]!.meta).toBe('Example Channel · Not saved yet');
    expect(chatContexts[0]!.meta).not.toContain('Savable YouTube video');
    expect(chatContexts[1]!.meta).toBe('Example Channel · Already in your library');
    expect(chatContexts[2]!.meta).toBeUndefined();
    expect(chatContexts[3]!.title).toBe('Nothing to see here');
    expect(chatContexts[3]!.meta).toBe('Open a YouTube video to save it.');
    expect(chatContexts[3]!.meta).not.toContain('Not a savable video');
  });
});
