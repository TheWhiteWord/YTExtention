import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  draftGet,
  draftGetPolled,
  draftRemove,
  draftSet,
  watchDrafts,
  type DraftScope,
} from './draftStorage';

function fakeArea(initial: Record<string, unknown> = {}) {
  const map = new Map<string, unknown>(Object.entries(initial));
  return {
    map,
    get: async (keys: string | string[] | null) => {
      if (keys === null) return Object.fromEntries(map);
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of list) if (map.has(key)) out[key] = map.get(key);
      return out;
    },
    set: async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) map.set(key, value);
    },
    remove: async (keys: string | string[]) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) map.delete(key);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('draftStorage', () => {
  it('uses the in-memory fallback when chrome is absent (round-trip)', async () => {
    const key = `mem-${Math.random()}`;
    await draftSet('studyDraft', key, { key, v: 1 });
    expect(await draftGet('studyDraft', key)).toEqual({ key, v: 1 });
    await draftRemove('studyDraft', key);
    expect(await draftGet('studyDraft', key)).toBeUndefined();
  });

  it('stores a JSON-plain copy so Svelte $state proxies cannot break serialization', async () => {
    const session = fakeArea();
    vi.stubGlobal('chrome', {
      storage: { session, onChanged: { addListener: () => {}, removeListener: () => {} } },
    });
    const key = 'proxy-' + Math.random();
    // A $state-style proxy around an array: Array.isArray is true, but
    // structured clone / message passing would choke on the proxy itself.
    const proxied = new Proxy([{ text: 'a' }], {});
    await draftSet('videoDraft', key, { sections: proxied });
    const stored = session.map.get('videoDraft:' + key) as { sections: unknown };
    expect(Array.isArray(stored.sections)).toBe(true);
    expect((stored.sections as unknown[])[0]).toEqual({ text: 'a' });
    expect(Object.getPrototypeOf(stored.sections)).toBe(Array.prototype);
  });

  it('writes directly to session when the context has it (no bridge call)', async () => {
    const session = fakeArea();
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', {
      storage: { session, onChanged: { addListener: () => {}, removeListener: () => {} } },
      runtime: { sendMessage },
    });
    const key = `sess-${Math.random()}`;
    await draftSet('videoDraft', key, { key, v: 2 });
    expect(session.map.get(`videoDraft:${key}`)).toEqual({ key, v: 2 });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(await draftGet('videoDraft', key)).toEqual({ key, v: 2 });
  });

  it('routes through the background bridge when the context lacks session access', async () => {
    const local = fakeArea();
    const sendMessage = vi.fn(async (message: { kind: string; payload: unknown }) => {
      if (message.kind === 'draft.write') {
        // Simulate the service worker writing to the session area.
        return { success: true };
      }
      if (message.kind === 'draft.read') {
        return { success: true, data: { value: { key: 'k', via: 'bridge' } } };
      }
      return { success: false };
    });
    vi.stubGlobal('chrome', {
      storage: { local, onChanged: { addListener: () => {}, removeListener: () => {} } },
      runtime: { sendMessage },
    });
    const key = 'k';
    await draftSet('studyDraft', key, { key, v: 3 });
    expect(sendMessage).toHaveBeenCalledWith({
      kind: 'draft.write',
      payload: { scope: 'studyDraft', key, value: { key, v: 3 } },
    });
    // The local fallback is NOT written when the bridge succeeds.
    expect(local.map.has(`studyDraft:${key}`)).toBe(false);

    expect(await draftGet('studyDraft', key)).toEqual({ key, via: 'bridge' });
    expect(sendMessage).toHaveBeenCalledWith({
      kind: 'draft.read',
      payload: { scope: 'studyDraft', key },
    });
  });

  it('falls back to the local area when the bridge is unavailable', async () => {
    const local = fakeArea();
    vi.stubGlobal('chrome', {
      storage: { local, onChanged: { addListener: () => {}, removeListener: () => {} } },
    });
    const key = `loc-${Math.random()}`;
    await draftSet('videoDraft', key, { key, v: 4 });
    expect(local.map.get(`videoDraft:${key}`)).toEqual({ key, v: 4 });
    expect(await draftGet('videoDraft', key)).toEqual({ key, v: 4 });
  });

  it('watchDrafts matches the scope prefix in any storage area', () => {
    let listener: ((changes: Record<string, unknown>, area: string) => void) | null = null;
    vi.stubGlobal('chrome', {
      storage: {
        session: fakeArea(),
        onChanged: {
          addListener: (l: (changes: Record<string, unknown>, area: string) => void) => {
            listener = l;
          },
          removeListener: () => {},
        },
      },
    });
    const seen: Array<[string, unknown]> = [];
    const unsub = watchDrafts('studyDraft' as DraftScope, (value, key) => seen.push([key, value]));
    expect(listener).not.toBeNull();
    listener!(
      {
        'studyDraft:a': { newValue: { key: 'a' } },
        'videoDraft:b': { newValue: { key: 'b' } },
        'studyDraft:c': { oldValue: { key: 'c' } },
      },
      'session',
    );
    // 'videoDraft:b' is a different scope; 'studyDraft:c' is a removal (newValue undefined,
    // delivered so subscribers can clear — the typed wrapper converts it to null).
    expect(seen).toEqual([
      ['a', { key: 'a' }],
      ['c', undefined],
    ]);
    unsub();
  });

  it('draftGetPolled retries until the value appears', async () => {
    let calls = 0;
    const session = {
      get: async () => {
        calls += 1;
        return calls < 3 ? {} : { 'studyDraft:k': { key: 'k', late: true } };
      },
      set: async () => {},
      remove: async () => {},
    };
    vi.stubGlobal('chrome', { storage: { session } });
    const value = await draftGetPolled('studyDraft', 'k', 5, 1);
    expect(value).toEqual({ key: 'k', late: true });
    expect(calls).toBe(3);
  });

  it('draftGetPolled gives up and returns null after the attempts', async () => {
    vi.stubGlobal('chrome', { storage: { session: fakeArea() } });
    const value = await draftGetPolled('studyDraft', 'missing', 3, 1);
    expect(value).toBeNull();
  });
});
