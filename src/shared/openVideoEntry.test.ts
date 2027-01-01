import { afterEach, describe, expect, it, vi } from 'vitest';
import { openLibraryPage, openVideoDraft, openVideoEntry } from './openVideoEntry';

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
      url: 'chrome-extension://test/dist/video.html?video=X5pKRuzYG_Y',
    });
  });

  it('opens the production library page', () => {
    const tabsCreate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { create: tabsCreate },
    });

    openLibraryPage();

    expect(tabsCreate).toHaveBeenCalledWith({
      url: 'chrome-extension://test/dist/library.html',
    });
  });

  it('opens the draft preview page for a draft key', () => {
    const tabsCreate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { create: tabsCreate },
    });

    openVideoDraft('abc-123');

    expect(tabsCreate).toHaveBeenCalledWith({
      url: 'chrome-extension://test/dist/video.html?draft=abc-123',
    });
  });
});
