import type { ProviderSettings } from '../model';

export type SettingsState =
  | { status: 'loading' }
  | { status: 'not-connected'; message: string }
  | { status: 'error'; message: string; retryable: boolean }
  | { status: 'ready'; settings: ProviderSettings };

export function initialSettingsState(): SettingsState {
  return { status: 'loading' };
}
