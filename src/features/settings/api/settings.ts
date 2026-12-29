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

type StorageArea = {
  get(keys: string[]): Promise<Record<string, unknown>> | void;
  get(keys: string[], callback: (items: Record<string, unknown>) => void): void;
};

function readStorage(storage: StorageArea, keys: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    storage.get(keys, (items) => {
      const lastError = (globalThis as { chrome?: { runtime?: { lastError?: unknown } } }).chrome
        ?.runtime?.lastError;
      if (lastError) {
        reject(new Error(String(lastError)));
        return;
      }
      resolve(items ?? {});
    });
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

function withTimeout<T>(promise: Promise<T>, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), SETTINGS_READ_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function readProviderSettingsFromStorage(): Promise<StorageReadResult> {
  const storage = getStorageArea();
  if (!storage) return { ok: false, error: new Error('chrome.storage.local is unavailable') };

  try {
    const result = await withTimeout(
      readStorage(storage, [KEY_PROVIDER_PROFILE, KEY_SAVED_ENDPOINTS]),
      'The storage read timed out.',
    );
    const profile = result[KEY_PROVIDER_PROFILE];
    const endpoints = result[KEY_SAVED_ENDPOINTS];

    return {
      ok: true,
      settings: normalizeProviderSettings({
        activeProfile: profile ?? null,
        endpoints: Array.isArray(endpoints) ? endpoints : [],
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
