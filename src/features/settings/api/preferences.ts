import { createExtensionBridge } from '../../../shared/bridge/extension';
import { normalizePreferences, type Preferences, type PreferencesPatch } from '../preferencesModel';

const bridge = createExtensionBridge();

export type PreferencesLoadResult =
  | { ok: true; preferences: Preferences }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type PreferencesSaveResult =
  | { ok: true; preferences: Preferences }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

function mapError(result: {
  ok: false;
  error: { code: string; message: string };
}): PreferencesLoadResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

export async function loadPreferences(): Promise<PreferencesLoadResult> {
  const result = await bridge.request<unknown>('get-preferences');

  if (!result.ok) return mapError(result);

  return { ok: true, preferences: normalizePreferences(result.data) };
}

export async function savePreferences(patch: PreferencesPatch): Promise<PreferencesSaveResult> {
  const result = await bridge.request<unknown>('save-preferences', patch);

  if (!result.ok) return mapError(result);

  const loaded = await loadPreferences();
  if (!loaded.ok) return loaded;

  return { ok: true, preferences: loaded.preferences };
}
