import { describe, expect, it } from 'vitest';
import {
  emptyProviderDraft,
  normalizeProviderSettings,
  saveProviderToSettings,
  validateProviderDraft,
} from './model';

describe('normalizeProviderSettings', () => {
  it('marks the saved endpoint that matches the active profile as active', () => {
    const settings = normalizeProviderSettings({
      activeProfile: {
        activeEndpointId: 'home',
        baseUrl: 'http://127.0.0.1:1234',
        apiKey: '',
        model: 'qwen3:4b',
        embedModel: 'nomic-embed-text',
      },
      endpoints: [
        {
          id: 'home',
          name: 'Home server',
          baseUrl: 'http://127.0.0.1:1234',
          apiKey: '',
          model: 'qwen3:4b',
          embedModel: 'nomic-embed-text',
        },
        {
          id: 'cloud',
          name: 'Cloud endpoint',
          baseUrl: 'https://api.example.com',
          apiKey: 'secret',
          model: 'gpt-4o-mini',
          embedModel: 'text-embedding-3-small',
        },
      ],
    });

    expect(settings.activeProviderId).toBe('home');
    expect(settings.providers).toHaveLength(2);
    expect(settings.providers.find((provider) => provider.id === 'home')?.isActive).toBe(true);
    expect(settings.providers.find((provider) => provider.id === 'cloud')?.isActive).toBe(false);
    expect(settings.providers.find((provider) => provider.id === 'cloud')?.apiKey).toBe('secret');
  });

  it('keeps an inherited active profile visible when it has no saved card', () => {
    const settings = normalizeProviderSettings({
      activeProfile: {
        baseUrl: 'http://localhost:8000',
        apiKey: '',
        model: 'model',
        embedModel: 'embed',
      },
      endpoints: [],
    });

    expect(settings.activeProviderId).toBe('active:http://localhost:8000');
    expect(settings.providers).toHaveLength(1);
    expect(settings.providers[0]?.saved).toBe(false);
    expect(settings.providers[0]?.isActive).toBe(true);
  });

  it('returns an empty settings object for invalid input', () => {
    expect(normalizeProviderSettings(null)).toEqual({
      activeProviderId: null,
      providers: [],
    });
    expect(normalizeProviderSettings('not an object')).toEqual({
      activeProviderId: null,
      providers: [],
    });
  });
});

describe('validateProviderDraft', () => {
  it('requires a name', () => {
    expect(validateProviderDraft({ ...emptyProviderDraft(), baseUrl: 'https://example.com' })).toBe(
      'Give the provider a name.',
    );
  });

  it('requires a valid http(s) base URL', () => {
    expect(
      validateProviderDraft({ ...emptyProviderDraft(), name: 'Test', baseUrl: 'example.com' }),
    ).toBe('Enter a valid base URL, including http:// or https://.');
    expect(
      validateProviderDraft({
        ...emptyProviderDraft(),
        name: 'Test',
        baseUrl: 'ftp://example.com',
      }),
    ).toBe('Use an http:// or https:// base URL.');
  });

  it('requires chat and embeddings models', () => {
    const base = { ...emptyProviderDraft(), name: 'Test', baseUrl: 'https://example.com' };
    expect(validateProviderDraft({ ...base, model: 'model' })).toBe('Enter the embeddings model.');
    expect(validateProviderDraft({ ...base, embedModel: 'embed' })).toBe('Enter a chat model.');
    expect(validateProviderDraft({ ...base, model: 'model', embedModel: 'embed' })).toBeNull();
  });
});

describe('saveProviderToSettings', () => {
  it('adds a new provider and makes it active', () => {
    const next = saveProviderToSettings(
      { activeProviderId: null, providers: [] },
      {
        ...emptyProviderDraft(),
        name: 'Home',
        baseUrl: 'http://localhost:1234',
        model: 'm',
        embedModel: 'e',
      },
    );

    expect(next.activeProviderId).toBe(next.providers[0]?.id);
    expect(next.providers[0]?.name).toBe('Home');
    expect(next.providers[0]?.isActive).toBe(true);
  });

  it('updates an existing provider without adding a duplicate', () => {
    const existing = saveProviderToSettings(
      { activeProviderId: null, providers: [] },
      {
        ...emptyProviderDraft(),
        name: 'Home',
        baseUrl: 'http://localhost:1234',
        model: 'm',
        embedModel: 'e',
      },
    );
    const id = existing.providers[0]!.id;

    const next = saveProviderToSettings(existing, {
      id,
      name: 'Home updated',
      baseUrl: 'https://example.com',
      apiKey: 'key',
      model: 'm2',
      embedModel: 'e2',
    });

    expect(next.providers).toHaveLength(1);
    expect(next.providers[0]?.name).toBe('Home updated');
    expect(next.activeProviderId).toBe(id);
  });
});
