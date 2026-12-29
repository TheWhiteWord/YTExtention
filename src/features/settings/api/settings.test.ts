import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProviderSettings } from './settings';

describe('loadProviderSettings', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders empty settings immediately when storage has no provider', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({}),
        },
      },
    });

    await expect(loadProviderSettings()).resolves.toEqual({
      ok: true,
      settings: { activeProviderId: null, providers: [] },
    });
  });

  it('falls back to the callback form of chrome.storage.local.get', async () => {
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
          get: vi.fn().mockResolvedValue({
            aiProviderProfile: {
              preset: 'custom',
              baseUrl: 'http://127.0.0.1:1234',
              apiKey: '',
              model: 'llama3',
              embedModel: 'nomic',
            },
            aiSavedEndpoints: [],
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
            apiKey: '',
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
