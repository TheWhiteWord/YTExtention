<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import ProviderDialog from './ProviderDialog.svelte';
  import ProviderCard from './ProviderCard.svelte';
  import DeleteProviderDialog from './DeleteProviderDialog.svelte';
  import {
    emptyProviderDraft,
    providerToDraft,
    saveProviderToSettings,
    type Provider,
    type ProviderDraft,
    type ProviderSettings,
  } from './model';
  import { deleteProvider, saveProvider, testProvider, useProvider } from './api/settings';
  import type { SettingsState } from './state/settings';

  let {
    settingsState,
    sampleMode = false,
    onRetry,
  }: {
    settingsState: SettingsState;
    sampleMode?: boolean;
    onRetry: () => void;
  } = $props();

  let settings = $state<ProviderSettings>({ activeProviderId: null, providers: [] });
  let dialogMode = $state<'new' | 'edit' | null>(null);
  let editingId = $state<string | null>(null);
  let dialogStatus = $state<{ message: string; tone: 'success' | 'error' } | null>(null);
  let deletingProvider = $state<Provider | null>(null);
  let deleteBusy = $state(false);
  let deleteError = $state('');
  let busy = $state(false);
  let formVersion = $state(0);
  let feedback = $state<{ message: string; tone: 'success' | 'error' } | null>(null);

  const libraryHref = $derived(sampleMode ? './library.html?sample=library' : './library.html');
  const studiesHref = $derived(sampleMode ? './studies.html?sample=library' : './studies.html');

  const editingProvider = $derived(
    dialogMode === 'edit' && editingId
      ? (settings.providers.find((provider) => provider.id === editingId) ?? null)
      : null,
  );

  const initialDraft = $derived(
    dialogMode
      ? editingProvider
        ? providerToDraft(editingProvider)
        : emptyProviderDraft()
      : emptyProviderDraft(),
  );

  $effect(() => {
    if (settingsState.status === 'ready') settings = settingsState.settings;
  });

  function openNew() {
    dialogMode = 'new';
    editingId = null;
    dialogStatus = null;
    feedback = null;
    formVersion += 1;
  }

  function openEdit(provider: Provider) {
    dialogMode = 'edit';
    editingId = provider.id;
    dialogStatus = null;
    feedback = null;
    formVersion += 1;
  }

  function closeDialog() {
    dialogMode = null;
    editingId = null;
    dialogStatus = null;
    formVersion += 1;
  }

  function startDelete(provider: Provider) {
    deletingProvider = provider;
    deleteError = '';
    deleteBusy = false;
  }

  function closeDelete() {
    if (deleteBusy) return;
    deletingProvider = null;
    deleteError = '';
  }

  async function confirmDelete() {
    if (!deletingProvider || deleteBusy) return;

    const provider = deletingProvider;
    deleteBusy = true;
    deleteError = '';

    try {
      if (sampleMode) {
        const remaining = settings.providers.filter((item) => item.id !== provider.id);
        const nextActiveId =
          settings.activeProviderId === provider.id
            ? (remaining[0]?.id ?? null)
            : settings.activeProviderId;
        settings = { activeProviderId: nextActiveId, providers: remaining };
        deletingProvider = null;
        feedback = {
          message: `${provider.name} removed from preview. This preview does not persist.`,
          tone: 'success',
        };
        return;
      }

      const result = await deleteProvider(provider.id);
      if (!result.ok) {
        deleteError = result.message;
        return;
      }

      settings = result.settings;
      deletingProvider = null;
      feedback = { message: `${provider.name} deleted.`, tone: 'success' };
    } catch (error) {
      deleteError = error instanceof Error ? error.message : 'The provider could not be deleted.';
    } finally {
      deleteBusy = false;
    }
  }

  async function handleSave(draft: ProviderDraft) {
    busy = true;
    feedback = null;

    try {
      if (sampleMode) {
        settings = saveProviderToSettings(settings, draft);
        closeDialog();
        feedback = {
          message: 'Sample provider updated. This preview does not persist.',
          tone: 'success',
        };
        return;
      }

      const result = await saveProvider(draft);
      if (!result.ok) {
        dialogStatus = { message: result.message, tone: 'error' };
        return;
      }

      settings = result.settings;
      closeDialog();
      feedback = {
        message: result.reachable
          ? 'Provider saved and reachable.'
          : 'Provider saved, but the endpoint is not reachable yet.',
        tone: result.reachable ? 'success' : 'error',
      };
    } catch (error) {
      dialogStatus = {
        message: error instanceof Error ? error.message : 'The provider could not be saved.',
        tone: 'error',
      };
    } finally {
      busy = false;
    }
  }

  async function handleTest(draft: ProviderDraft) {
    busy = true;
    dialogStatus = null;

    try {
      if (sampleMode) {
        dialogStatus = {
          message: 'Sample mode: connection tests are disabled in this preview.',
          tone: 'success',
        };
        return;
      }

      const result = await testProvider(draft);
      if (!result.ok) {
        dialogStatus = { message: result.message, tone: 'error' };
        return;
      }

      dialogStatus = {
        message: result.reachable
          ? 'Connection reachable.'
          : 'Connection not reachable. Check the endpoint and try again.',
        tone: result.reachable ? 'success' : 'error',
      };
    } catch (error) {
      dialogStatus = {
        message: error instanceof Error ? error.message : 'The connection test failed.',
        tone: 'error',
      };
    } finally {
      busy = false;
    }
  }

  async function handleUse(provider: Provider) {
    busy = true;
    feedback = null;

    try {
      if (sampleMode) {
        settings = {
          ...settings,
          activeProviderId: provider.id,
          providers: settings.providers.map((item) => ({
            ...item,
            isActive: item.id === provider.id,
          })),
        };
        feedback = { message: `Now using ${provider.name}.`, tone: 'success' };
        return;
      }

      const result = await useProvider(provider.id);
      if (!result.ok) {
        feedback = { message: result.message, tone: 'error' };
        return;
      }

      settings = result.settings;
      feedback = { message: `Now using ${provider.name}.`, tone: 'success' };
    } catch (error) {
      feedback = {
        message: error instanceof Error ? error.message : 'The provider could not be activated.',
        tone: 'error',
      };
    } finally {
      busy = false;
    }
  }
</script>

<div class="settings-page">
  <header class="settings-header">
    <div class="settings-heading">
      <p class="eyebrow">YouTube Knowledge Shelf</p>
      <h1>Settings</h1>
    </div>

    <nav class="settings-nav" aria-label="Main sections">
      <a class="nav-item" href={libraryHref}>Videos</a>
      <a class="nav-item" href={studiesHref}>Studies</a>
      <span class="nav-item active" aria-current="page">Settings</span>
    </nav>
  </header>

  <main class="settings-main">
    {#if sampleMode}
      <p class="sample-banner" role="status">
        Design sample — not real data. This mode is for layout review only. Changes do not persist.
      </p>
    {/if}

    {#if settingsState.status === 'loading'}
      <StatePanel
        state="loading"
        title="Loading settings"
        description="Please wait while the provider settings load."
      />
    {:else if settingsState.status === 'not-connected'}
      <StatePanel
        state="not-connected"
        title="Settings not connected"
        description={settingsState.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else if settingsState.status === 'error'}
      {#if settingsState.retryable}
        <StatePanel
          state="error"
          title="Something went wrong"
          description={settingsState.message}
          actionLabel="Retry"
          onAction={onRetry}
        />
      {:else}
        <StatePanel
          state="error"
          title="Something went wrong"
          description={settingsState.message}
        />
      {/if}
    {:else}
      <section class="provider-panel" aria-labelledby="provider-title">
        <div class="provider-panel-head">
          <h2 id="provider-title">Provider</h2>
          <button
            class="add-button"
            type="button"
            aria-label="Add provider"
            onclick={openNew}
            disabled={busy || dialogMode !== null}
          >
            <svg
              class="add-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
          </button>
        </div>

        <p class="provider-help">
          Connect an OpenAI-compatible endpoint. Save it here, then use it for AI features. You can
          keep more than one provider and switch between them.
        </p>

        {#if settings.providers.length === 0}
          <div class="provider-empty">
            <p>No providers yet.</p>
            <p>
              Add an endpoint, chat model, and embeddings model to get started. The first save makes
              it the active provider.
            </p>
          </div>
        {:else}
          <div class="provider-grid">
            {#each settings.providers as provider (provider.id)}
              <ProviderCard
                {provider}
                {busy}
                onEdit={openEdit}
                onUse={handleUse}
                onDelete={startDelete}
              />
            {/each}
          </div>
        {/if}
      </section>

      {#if feedback}
        <p
          class="feedback {feedback.tone === 'error' ? 'error' : ''}"
          role={feedback.tone === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </p>
      {/if}
    {/if}
  </main>

  {#if dialogMode}
    <ProviderDialog
      mode={dialogMode}
      {initialDraft}
      {busy}
      {formVersion}
      statusMessage={dialogStatus?.message ?? ''}
      statusTone={dialogStatus?.tone ?? 'success'}
      onSave={handleSave}
      onTest={handleTest}
      onClose={closeDialog}
    />
  {/if}

  {#if deletingProvider}
    <DeleteProviderDialog
      provider={deletingProvider}
      busy={deleteBusy}
      error={deleteError}
      onConfirm={confirmDelete}
      onClose={closeDelete}
    />
  {/if}
</div>

<style>
  .settings-page {
    min-height: 100vh;
    background: #3f6668;
    color: #ffffff;
  }

  .settings-header {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    align-items: flex-end;
    justify-content: space-between;
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: var(--space-6) var(--space-5) var(--space-5);
  }

  .settings-heading {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .eyebrow {
    margin: 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .settings-heading h1 {
    margin: 0;
    color: #ffffff;
    font-size: 28px;
    line-height: 1.15;
  }

  .settings-nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    align-items: center;
  }

  .nav-item,
  .settings-nav a {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .nav-item.active {
    color: #566666;
    background: #f3efe2;
  }

  .settings-main {
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: 0 var(--space-5) var(--space-8);
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .sample-banner {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
    font-size: var(--font-size-sm);
  }

  .provider-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .provider-panel-head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
  }

  .provider-panel-head h2 {
    margin: 0;
    color: var(--color-text);
    font-size: var(--font-size-lg);
  }

  .add-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 0;
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: 50%;
    cursor: pointer;
  }

  .add-button:hover:not(:disabled) {
    background: #dda596;
  }

  .add-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .add-icon {
    display: block;
    width: 22px;
    height: 22px;
  }

  .provider-help {
    margin: 0;
    color: var(--color-muted);
  }

  .provider-empty {
    padding: var(--space-3);
    color: var(--color-muted);
    background: #fffdf7;
    border: 2px dashed var(--color-border);
    border-radius: var(--radius-sm);
  }

  .provider-empty p {
    margin: 0;
  }

  .provider-empty p + p {
    margin-top: var(--space-1);
  }

  .provider-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 360px));
    gap: var(--space-3);
    justify-content: start;
  }

  .feedback {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .feedback.error {
    color: #7d2b24;
    background: #f0d9d4;
  }

  @media (max-width: 620px) {
    .settings-header {
      padding: var(--space-4) var(--space-3) var(--space-3);
    }

    .settings-main {
      padding: 0 var(--space-3) var(--space-6);
    }
  }
</style>
