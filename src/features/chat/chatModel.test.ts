import { describe, expect, it } from 'vitest';
import { chatBlocksFor, chatCatalogue, chatContexts } from './chatModel';

describe('chatBlocksFor', () => {
  it('prepends a quick preview with a fast save for a savable video', () => {
    const blocks = chatBlocksFor(chatContexts[0]!);

    expect(blocks[0]).toMatchObject({
      type: 'videoPreview',
      title: 'How transformers work',
      actions: ['Save video'],
    });
    expect(blocks.slice(1)).toEqual(chatCatalogue);
  });

  it('shows a nothing-to-see state for a non-video page', () => {
    const blocks = chatBlocksFor(chatContexts[2]!);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      type: 'state',
      title: 'Nothing to see here',
      text: 'Open a YouTube video to save it.',
      actions: ['Open YouTube', 'Browse library'],
    });
  });

  it('uses the normal catalogue for plugin pages', () => {
    expect(chatBlocksFor(chatContexts[1]!)).toEqual(chatCatalogue);
  });

  it('keeps the savable and external contexts distinct', () => {
    expect(chatContexts[0]!.meta).toContain('Savable YouTube video');
    expect(chatContexts[2]!.title).not.toMatch(/youtube\.com|youtu\.be/);
    expect(chatContexts[2]!.meta).toContain('Not a savable video');
  });
});
