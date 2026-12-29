import { afterEach, describe, expect, it, vi } from 'vitest';
import { openVideoEntry } from './openVideoEntry';

describe('openVideoEntry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens the entry page for a video id', () => {
    const tabsCreate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { create: tabsCreate },
    });

    openVideoEntry('X5pKRuzYG_Y');

    expect(tabsCreate).toHaveBeenCalledWith({
      url: 'chrome-extension://test/video.html?video=X5pKRuzYG_Y',
    });
  });
});
