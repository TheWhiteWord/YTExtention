import { describe, expect, it } from 'vitest';
import {
  clearVideoDraft,
  loadVideoDraft,
  newVideoDraftKey,
  onVideoDraftsChanged,
  saveVideoDraft,
  updateVideoDraft,
  type VideoDraft,
} from './videoDraft';
import type { SavableVideo } from '../features/chat/savableVideo';

function makeMetadata(youtubeId = 'yt-1'): SavableVideo {
  return {
    youtubeId,
    title: 'Draft video',
    channelName: 'Channel',
    thumbnailUrl: 'https://i.ytimg.com/vi/yt-1/hqdefault.jpg',
    publishedAt: '2027-01-01T00:00:00.000Z',
    durationSeconds: 600,
    transcript: null,
    chapters: null,
  };
}

function makeDraft(key: string, patch: Partial<VideoDraft> = {}): VideoDraft {
  return {
    key,
    metadata: makeMetadata(),
    transcript: null,
    sections: null,
    draft: {
      title: 'Draft video',
      watchStatus: 'unwatched',
      collectionIds: ['watch-later'],
      summary: null,
      notes: null,
      category: null,
      tags: [],
    },
    options: { collectionId: 'watch-later', depth: 'standard', direction: null, instructions: '' },
    state: 'open',
    updatedAt: 0,
    ...patch,
  };
}

describe('videoDraft storage contract', () => {
  it('saves and loads a draft round-trip', async () => {
    const key = newVideoDraftKey();
    await saveVideoDraft(makeDraft(key));
    const loaded = await loadVideoDraft(key);
    expect(loaded?.metadata.youtubeId).toBe('yt-1');
    expect(loaded?.state).toBe('open');
    expect(loaded?.options.collectionId).toBe('watch-later');
    expect(loaded?.draft.collectionIds).toEqual(['watch-later']);
  });

  it('rejects a stored value with a malformed record', async () => {
    const bad = newVideoDraftKey();
    await saveVideoDraft({ ...makeDraft(bad), options: null } as unknown as VideoDraft);
    expect(await loadVideoDraft(bad)).toBeNull();
  });

  it('coerces a non-array sections value to null on load instead of crashing consumers', async () => {
    const key = newVideoDraftKey();
    await saveVideoDraft({
      ...makeDraft(key),
      sections: { not: 'an array' } as unknown as VideoDraft['sections'],
    });
    const loaded = await loadVideoDraft(key);
    expect(loaded).not.toBeNull();
    expect(loaded?.sections).toBeNull();
  });

  it('returns null for unknown keys', async () => {
    expect(await loadVideoDraft('no-such-key')).toBeNull();
  });

  it('updates a draft via patch and preserves the key', async () => {
    const key = newVideoDraftKey();
    await saveVideoDraft(makeDraft(key));
    await updateVideoDraft(key, {
      state: 'saved',
      savedEntryId: 'entry-1',
      draft: { ...makeDraft(key).draft, summary: 'v2' },
    });
    const loaded = await loadVideoDraft(key);
    expect(loaded?.state).toBe('saved');
    expect(loaded?.savedEntryId).toBe('entry-1');
    expect(loaded?.draft.summary).toBe('v2');
    expect(loaded?.key).toBe(key);
  });

  it('update on a missing draft is a no-op', async () => {
    await updateVideoDraft('missing', { state: 'dismissed' });
    expect(await loadVideoDraft('missing')).toBeNull();
  });

  it('clears a draft', async () => {
    const key = newVideoDraftKey();
    await saveVideoDraft(makeDraft(key));
    await clearVideoDraft(key);
    expect(await loadVideoDraft(key)).toBeNull();
  });

  it('notifies subscribers safely (unsubscribe is a function)', async () => {
    const unsub = onVideoDraftsChanged(() => {});
    expect(typeof unsub).toBe('function');
    unsub();
  });

  it('generates unique keys', () => {
    expect(newVideoDraftKey()).not.toBe(newVideoDraftKey());
  });
});
