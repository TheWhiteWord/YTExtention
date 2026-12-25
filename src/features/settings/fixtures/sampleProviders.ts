import type { ProviderSettings } from '../model';

export const sampleProviderSettings: ProviderSettings = {
  activeProviderId: 'home-server',
  providers: [
    {
      id: 'home-server',
      name: 'Home server',
      baseUrl: 'http://127.0.0.1:1234',
      apiKey: '',
      model: 'qwen3:4b',
      embedModel: 'nomic-embed-text',
      isActive: true,
      saved: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'cloud-endpoint',
      name: 'Cloud endpoint',
      baseUrl: 'https://api.example.com',
      apiKey: 'sample-key',
      model: 'gpt-4o-mini',
      embedModel: 'text-embedding-3-small',
      isActive: false,
      saved: true,
      createdAt: '2026-12-02T10:00:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
    },
  ],
};

export const emptyProviderSettings: ProviderSettings = {
  activeProviderId: null,
  providers: [],
};
