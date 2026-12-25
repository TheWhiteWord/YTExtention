export type Provider = {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  embedModel: string;
  isActive: boolean;
  saved: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ProviderSettings = {
  activeProviderId: string | null;
  providers: Provider[];
};

export type ProviderDraft = {
  id?: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  embedModel: string;
};

export type ProviderSettingsLoadResult =
  | { ok: true; settings: ProviderSettings }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type ProviderMutationResult =
  | { ok: true; settings: ProviderSettings; reachable: boolean }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type ProviderTestResult =
  | { ok: true; reachable: boolean }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

const emptyDraft = (): ProviderDraft => ({
  name: '',
  baseUrl: '',
  apiKey: '',
  model: '',
  embedModel: '',
});

export function emptyProviderDraft(): ProviderDraft {
  return emptyDraft();
}

export function providerToDraft(provider: Provider | null): ProviderDraft {
  if (!provider) return emptyProviderDraft();
  return {
    id: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl,
    apiKey: provider.apiKey,
    model: provider.model,
    embedModel: provider.embedModel,
  };
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalStringValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function normalizeProvider(raw: unknown, activeProviderId: string | null): Provider | null {
  if (!raw || typeof raw !== 'object') return null;

  const record = raw as Record<string, unknown>;
  const id = stringValue(record.id);
  const baseUrl = stringValue(record.baseUrl);
  if (!id || !baseUrl) return null;

  return {
    id,
    name: stringValue(record.name).trim() || 'Unnamed provider',
    baseUrl,
    apiKey: stringValue(record.apiKey),
    model: stringValue(record.model),
    embedModel: stringValue(record.embedModel),
    isActive: record.isActive === true || id === activeProviderId,
    saved: record.saved !== false,
    createdAt: optionalStringValue(record.createdAt),
    updatedAt: optionalStringValue(record.updatedAt),
  };
}

/**
 * Accepts either the background payload (`activeProfile` + `endpoints`) or a
 * pre-normalized provider list. Unsaved active profiles are kept as a local
 * card so an inherited configuration is not silently hidden.
 */
export function normalizeProviderSettings(raw: unknown): ProviderSettings {
  if (!raw || typeof raw !== 'object') {
    return { activeProviderId: null, providers: [] };
  }

  const record = raw as Record<string, unknown>;
  const activeProfile =
    record.activeProfile && typeof record.activeProfile === 'object'
      ? (record.activeProfile as Record<string, unknown>)
      : null;
  const rawProviders = Array.isArray(record.endpoints)
    ? record.endpoints
    : Array.isArray(record.providers)
      ? record.providers
      : [];

  const activeEndpointId = activeProfile
    ? stringValue(activeProfile.activeEndpointId) || null
    : null;
  const activeId = activeProfile
    ? (activeEndpointId ??
      (stringValue(activeProfile.baseUrl) ? `active:${stringValue(activeProfile.baseUrl)}` : null))
    : null;
  const providers = rawProviders
    .map((provider) => normalizeProvider(provider, activeId))
    .filter((provider): provider is Provider => provider !== null);

  if (activeProfile) {
    const baseUrl = stringValue(activeProfile.baseUrl);
    if (baseUrl && !providers.some((provider) => provider.id === activeId)) {
      providers.push({
        id: activeId ?? 'active',
        name: stringValue(activeProfile.name).trim() || 'Current provider',
        baseUrl,
        apiKey: stringValue(activeProfile.apiKey),
        model: stringValue(activeProfile.model),
        embedModel: stringValue(activeProfile.embedModel),
        isActive: true,
        saved: false,
        createdAt: null,
        updatedAt: null,
      });
    }
  }

  const activeProvider = providers.find((provider) => provider.id === activeId);
  const resolvedActiveId = activeId ?? activeProvider?.id ?? null;

  return {
    activeProviderId: resolvedActiveId,
    providers: providers.map((provider) => ({
      ...provider,
      isActive: provider.id === resolvedActiveId,
    })),
  };
}

export function validateProviderDraft(draft: ProviderDraft): string | null {
  if (!draft.name.trim()) return 'Give the provider a name.';
  if (!draft.baseUrl.trim()) return 'Enter a base URL.';

  let url: URL;
  try {
    url = new URL(draft.baseUrl.trim());
  } catch {
    return 'Enter a valid base URL, including http:// or https://.';
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'Use an http:// or https:// base URL.';
  }
  if (!draft.model.trim()) return 'Enter a chat model.';
  if (!draft.embedModel.trim()) return 'Enter the embeddings model.';

  return null;
}

export function saveProviderToSettings(
  settings: ProviderSettings,
  draft: ProviderDraft,
): ProviderSettings {
  const existing = draft.id
    ? settings.providers.find((provider) => provider.id === draft.id)
    : null;
  const now = new Date().toISOString();
  const provider: Provider = {
    id: existing?.id ?? `sample-${settings.providers.length + 1}`,
    name: draft.name.trim(),
    baseUrl: draft.baseUrl.trim(),
    apiKey: draft.apiKey,
    model: draft.model.trim(),
    embedModel: draft.embedModel.trim(),
    isActive: existing ? existing.isActive : true,
    saved: true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  return {
    activeProviderId: existing?.id ?? provider.id,
    providers: existing
      ? settings.providers.map((item) => (item.id === provider.id ? provider : item))
      : [...settings.providers, provider],
  };
}
