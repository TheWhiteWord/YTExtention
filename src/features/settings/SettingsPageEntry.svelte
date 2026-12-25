<script lang="ts">
  import SettingsPage from './SettingsPage.svelte';
  import type { SettingsState } from './state/settings';
  import { loadProviderSettings } from './api/settings';

  const sampleMode =
    import.meta.env.DEV && new URLSearchParams(window.location.search).has('sample');

  let settingsState = $state<SettingsState>({ status: 'loading' });
  let retryToken = $state(0);

  $effect(() => {
    if (sampleMode) {
      void import('./fixtures/sampleProviders').then(({ sampleProviderSettings }) => {
        settingsState = { status: 'ready', settings: sampleProviderSettings };
      });
      return;
    }

    const token = retryToken;
    let cancelled = false;

    void loadProviderSettings()
      .then((result) => {
        if (cancelled || token !== retryToken) return;

        if (!result.ok) {
          settingsState =
            result.kind === 'not-connected'
              ? { status: 'not-connected', message: result.message }
              : { status: 'error', message: result.message, retryable: true };
          return;
        }

        settingsState = { status: 'ready', settings: result.settings };
      })
      .catch((error: unknown) => {
        if (cancelled || token !== retryToken) return;
        settingsState = {
          status: 'error',
          message: error instanceof Error ? error.message : 'The settings could not be loaded.',
          retryable: true,
        };
      });

    return () => {
      cancelled = true;
    };
  });

  function retry() {
    settingsState = { status: 'loading' };
    retryToken += 1;
  }
</script>

<SettingsPage {settingsState} {sampleMode} onRetry={retry} />
