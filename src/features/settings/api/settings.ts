import { createExtensionBridge } from '../../../shared/bridge/extension';
import {
  normalizeProviderSettings,
  type ProviderDraft,
  type ProviderMutationResult,
  type ProviderSettings,
  type ProviderSettingsLoadResult,
  type ProviderTestResult,
} from '../model';

const bridge = createExtensionBridge();

const KEY_PROVIDER_PROFILE = 'aiProviderProfile';
const KEY_SAVED_ENDPOINTS = 'aiSavedEndpoints';
const KEY_SAVED_ENDPOINTS_LEGACY = 'aiSaved' + 'EndPoints';

type StorageArea = {
  get(keys: string[]): Promise<Record<string, unknown>> | void;
  get(keys: string[], callback: (items: Record<string, unknown>) => void): void;
};

function readStorage(storage: StorageArea, keys: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let firstError: unknown;
    // eslint-disable-next-line prefer-const
    let timer: ReturnType<typeof setTimeout>;

    const finish = (items?: Record<string, unknown>, error?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(items ?? {});
    };

    // Chrome supports both the promise and callback forms depending on context.
    // Try both and take the first answer; never leave the page waiting on one form.
    try {
      storage.get(keys, (items) => finish(items));
    } catch (error) {
      firstError = error;
    }

    try {
      const maybe = storage.get(keys);
      if (maybe && typeof (maybe as Promise<Record<string, unknown>>).then === 'function') {
        (maybe as Promise<Record<string, unknown>>).then(
          (items) => finish(items),
          (error) => {
            firstError = error;
          },
        );
      }
    } catch (error) {
      firstError = error;
    }

    timer = setTimeout(
      () => finish(undefined, firstError ?? new Error('The storage read timed out.')),
      SETTINGS_READ_TIMEOUT_MS,
    );
  });
}

function getStorageArea(): StorageArea | null {
  const candidate = (
    globalThis as unknown as {
      chrome?: { storage?: { local?: StorageArea } };
    }
  ).chrome?.storage?.local;
  return candidate && typeof candidate.get === 'function' ? candidate : null;
}

const SETTINGS_READ_TIMEOUT_MS = 2000;

type StorageReadResult = { ok: true; settings: ProviderSettings } | { ok: false; error: unknown };

async function readProviderSettingsFromStorage(): Promise<StorageReadResult> {
  const storage = getStorageArea();
  if (!storage) return { ok: false, error: new Error('chrome.storage.local is unavailable') };

  try {
    const result = await readStorage(storage, [
      KEY_PROVIDER_PROFILE,
      KEY_SAVED_ENDPOINTS,
      KEY_SAVED_ENDPOINTS_LEGACY,
    ]);
    const profile = result[KEY_PROVIDER_PROFILE];
    const savedEndpoints = [
      ...(Array.isArray(result[KEY_SAVED_ENDPOINTS]) ? result[KEY_SAVED_ENDPOINTS] : []),
      ...(Array.isArray(result[KEY_SAVED_ENDPOINTS_LEGACY])
        ? result[KEY_SAVED_ENDPOINTS_LEGACY]
        : []),
    ];
    const seenIds = new Set<string>();
    const endpoints = savedEndpoints.filter((endpoint) => {
      if (!endpoint || typeof endpoint !== 'object') return false;
      const id = (endpoint as { id?: unknown }).id;
      return typeof id === 'string' && !seenIds.has(id) ? (seenIds.add(id), true) : false;
    });

    return {
      ok: true,
      settings: normalizeProviderSettings({
        activeProfile: profile ?? null,
        endpoints,
      }),
    };
  } catch (error) {
    if (import.meta.env.DEV) {
      console.debug(
        `[settings] direct storage failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return { ok: false, error };
  }
}

function mapError(result: {
  ok: false;
  error: { code: string; message: string };
}): ProviderMutationResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

export async function loadProviderSettings(
  options: { allowBridge?: boolean } = {},
): Promise<ProviderSettingsLoadResult> {
  const allowBridge = options.allowBridge ?? import.meta.env.DEV;
  const started = performance.now();
  const read = await readProviderSettingsFromStorage();
  if (import.meta.env.DEV) {
    console.debug(
      `[settings] direct storage ${read.ok ? 'hit' : 'miss'} in ${Math.round(performance.now() - started)}ms`,
    );
  }

  if (read.ok) return { ok: true, settings: read.settings };

  if (!allowBridge) {
    return {
      ok: false,
      kind: 'error',
      message: 'The saved settings could not be read from local extension storage.',
    };
  }

  const bridgeStarted = performance.now();
  const result = await bridge.request<unknown>('settings.get');
  if (import.meta.env.DEV) {
    console.debug(
      `[settings] bridge settings.get ${result.ok ? 'ok' : 'failed'} in ${Math.round(performance.now() - bridgeStarted)}ms`,
    );
  }

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, settings: normalizeProviderSettings(result.data) };
  } catch {
    return {
      ok: false,
      kind: 'error',
      message: 'The provider settings were in an unexpected shape.',
    };
  }
}

export async function saveProvider(draft: ProviderDraft): Promise<ProviderMutationResult> {
  const result = await bridge.request<{ reachable?: boolean }>('settings.saveProvider', draft);

  if (!result.ok) return mapError(result);

  const settings = await loadProviderSettings();
  if (!settings.ok) return settings;

  return { ok: true, settings: settings.settings, reachable: result.data?.reachable === true };
}

export async function deleteProvider(id: string): Promise<ProviderMutationResult> {
  const result = await bridge.request<{ deleted?: boolean }>('settings.deleteProvider', { id });

  if (!result.ok) return mapError(result);

  const settings = await loadProviderSettings();
  if (!settings.ok) return settings;

  return { ok: true, settings: settings.settings, reachable: false };
}

export async function useProvider(id: string): Promise<ProviderMutationResult> {
  const result = await bridge.request<unknown>('settings.useProvider', { id });

  if (!result.ok) return mapError(result);

  const settings = await loadProviderSettings();
  if (!settings.ok) return settings;

  return { ok: true, settings: settings.settings, reachable: false };
}

export async function testProvider(draft: ProviderDraft): Promise<ProviderTestResult> {
  const result = await bridge.request<{ reachable?: boolean }>('settings.testProvider', draft);

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  return { ok: true, reachable: result.data?.reachable === true };
}

export async function resetProviderSettings(): Promise<ProviderMutationResult> {
  const result = await bridge.request<unknown>('settings.reset');

  if (!result.ok) return mapError(result);

  const settings = await loadProviderSettings();
  if (!settings.ok) return settings;

  return { ok: true, settings: settings.settings, reachable: false };
}
