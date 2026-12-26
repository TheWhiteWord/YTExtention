import { createExtensionBridge } from '../../../shared/bridge/extension';
import {
  normalizeProviderSettings,
  type ProviderDraft,
  type ProviderMutationResult,
  type ProviderSettingsLoadResult,
  type ProviderTestResult,
} from '../model';

const bridge = createExtensionBridge();

function mapError(result: {
  ok: false;
  error: { code: string; message: string };
}): ProviderMutationResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

export async function loadProviderSettings(): Promise<ProviderSettingsLoadResult> {
  const result = await bridge.request<unknown>('settings.get');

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
