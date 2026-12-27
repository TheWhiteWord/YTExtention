import { describe, expect, it } from 'vitest';
import { chatBlocksFor, chatCatalogue, chatContexts } from './chatModel';

describe('chatBlocksFor', () => {
  it('uses the catalogue for a savable video without a separate quick-preview block', () => {
    expect(chatBlocksFor(chatContexts[0]!)).toEqual(chatCatalogue);
  });

  it('returns no conversation blocks for a non-video page', () => {
    expect(chatBlocksFor(chatContexts[2]!)).toEqual([]);
  });

  it('uses the normal catalogue for plugin pages', () => {
    expect(chatBlocksFor(chatContexts[1]!)).toEqual(chatCatalogue);
  });

  it('keeps context details minimal', () => {
    expect(chatContexts[0]!.meta).toBe('Example Channel · Not saved yet');
    expect(chatContexts[0]!.meta).not.toContain('Savable YouTube video');
    expect(chatContexts[1]!.meta).toBeUndefined();
    expect(chatContexts[2]!.title).toBe('Nothing to see here');
    expect(chatContexts[2]!.meta).toBe('Open a YouTube video to save it.');
    expect(chatContexts[2]!.meta).not.toContain('Not a savable video');
  });
});
