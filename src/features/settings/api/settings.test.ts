import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProviderSettings } from './settings';

describe('loadProviderSettings', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders empty settings immediately when storage has no provider', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn((_keys: string[], callback: (items: Record<string, unknown>) => void) => {
            callback({});
          }),
        },
      },
    });

    await expect(loadProviderSettings()).resolves.toEqual({
      ok: true,
      settings: { activeProviderId: null, providers: [] },
    });
  });

  it('reports a local storage failure instead of waiting on the background bridge', async () => {
    vi.stubGlobal('chrome', {});

    await expect(loadProviderSettings({ allowBridge: false })).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The saved settings could not be read from local extension storage.',
    });
  });

  it('gives up on a hung storage read after two seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn((_keys: string[], _callback: (items: Record<string, unknown>) => void) => {
            void _keys;
            void _callback;
            // Intentionally never calls back.
          }),
        },
      },
    });

    const promise = loadProviderSettings({ allowBridge: false });
    await vi.advanceTimersByTimeAsync(2001);

    await expect(promise).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The saved settings could not be read from local extension storage.',
    });
    vi.useRealTimers();
  });

  it('reads saved endpoints from the legacy aiSavedEndPoints key', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn((_keys: string[], callback: (items: Record<string, unknown>) => void) => {
            callback({
              aiProviderProfile: {
                preset: 'custom',
                baseUrl: 'http://127.0.0.1:8080',
                apiKey: '',
                model: 'qwen-35B-A3B',
                embedModel: 'embedding',
                activeEndpointId: 'saved_1798132572451_4pqn9s',
              },
              aiSavedEndPoints: [
                {
                  id: 'saved_1798132572451_4pqn9s',
                  name: 'llama-swap',
                  baseUrl: 'http://127.0.0.1:8080',
                  apiKey: '',
                  model: 'qwen-35B-A3B',
                  embedModel: 'embedding',
                  createdAt: '2026-12-24T17:16:12.451Z',
                },
              ],
            });
          }),
        },
      },
    });

    await expect(loadProviderSettings({ allowBridge: false })).resolves.toMatchObject({
      ok: true,
      settings: {
        activeProviderId: 'saved_1798132572451_4pqn9s',
        providers: [
          expect.objectContaining({
            id: 'saved_1798132572451_4pqn9s',
            name: 'llama-swap',
            baseUrl: 'http://127.0.0.1:8080',
            model: 'qwen-35B-A3B',
          }),
        ],
      },
    });
  });

  it('reads storage when only the promise form is available', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({
            aiProviderProfile: {
              preset: 'custom',
              baseUrl: 'http://127.0.0.1:1234',
              apiKey: 'secret',
              model: 'llama3',
              embedModel: 'nomic',
            },
            aiSavedEndpoints: [],
          }),
        },
      },
    });

    await expect(loadProviderSettings({ allowBridge: false })).resolves.toMatchObject({
      ok: true,
      settings: {
        activeProviderId: 'active:http://127.0.0.1:1234',
        providers: [expect.objectContaining({ baseUrl: 'http://127.0.0.1:1234', model: 'llama3' })],
      },
    });
  });

  it('reads provider settings through the chrome.storage callback form', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn((keys: string[], callback?: (items: Record<string, unknown>) => void) => {
            if (typeof callback === 'function') {
              callback({
                aiProviderProfile: {
                  preset: 'custom',
                  baseUrl: 'http://127.0.0.1:1234',
                  apiKey: 'secret',
                  model: 'llama3',
                  embedModel: 'nomic',
                },
                aiSavedEndpoints: [],
              });
            }
          }),
        },
      },
    });

    await expect(loadProviderSettings()).resolves.toEqual({
      ok: true,
      settings: {
        activeProviderId: 'active:http://127.0.0.1:1234',
        providers: [
          {
            id: 'active:http://127.0.0.1:1234',
            name: 'Current provider',
            baseUrl: 'http://127.0.0.1:1234',
            apiKey: 'secret',
            model: 'llama3',
            embedModel: 'nomic',
            isActive: true,
            saved: false,
            createdAt: null,
            updatedAt: null,
          },
        ],
      },
    });
  });

  it('reads provider settings from extension storage directly', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn((_keys: string[], callback: (items: Record<string, unknown>) => void) => {
            callback({
              aiProviderProfile: {
                preset: 'custom',
                baseUrl: 'http://127.0.0.1:1234',
                apiKey: 'secret',
                model: 'llama3',
                embedModel: 'nomic',
              },
              aiSavedEndpoints: [],
            });
          }),
        },
      },
    });

    await expect(loadProviderSettings()).resolves.toEqual({
      ok: true,
      settings: {
        activeProviderId: 'active:http://127.0.0.1:1234',
        providers: [
          {
            id: 'active:http://127.0.0.1:1234',
            name: 'Current provider',
            baseUrl: 'http://127.0.0.1:1234',
            apiKey: 'secret',
            model: 'llama3',
            embedModel: 'nomic',
            isActive: true,
            saved: false,
            createdAt: null,
            updatedAt: null,
          },
        ],
      },
    });
  });
});
