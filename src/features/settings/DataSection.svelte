<script lang="ts">
  import SettingsPanel from './SettingsPanel.svelte';
  import { onMount } from 'svelte';
  import { downloadJson } from '../../shared/fileDownload';
  import { exportData, importData, loadDataStats, clearData } from './api/data';
  import { resetProviderSettings } from './api/settings';
  import { normalizeDataExport, type DataExportBundle, type DataStats } from './dataModel';
  import { sampleDataStats, sampleExportBundle } from './fixtures/sampleData';
  import DestructiveActionDialog from './DestructiveActionDialog.svelte';
  import type { ProviderSettings } from './model';

  let {
    sampleMode = false,
    onNotify,
    onResetSettings,
  }: {
    sampleMode?: boolean;
    onNotify: (message: string, tone: 'success' | 'error') => void;
    onResetSettings: (settings?: ProviderSettings) => void | Promise<void>;
  } = $props();

  type DestructiveAction = 'clear-data' | 'reset-settings';

  type StatsStatus = 'loading' | 'ready' | 'not-connected' | 'error';

  let stats = $state<DataStats | null>(null);
  let statsStatus = $state<StatsStatus>('loading');
  let errorMessage = $state('');
  let busy = $state<'export' | 'import' | null>(null);
  let importPreview = $state<DataExportBundle | null>(null);
  let importFileName = $state('');
  let destructiveAction = $state<DestructiveAction | null>(null);
  let destructiveBusy = $state(false);
  let destructiveError = $state('');
  let clearEverything = $state(false);

  onMount(() => {
    void loadStats();
  });

  function dateStamp(): string {
    return new Date().toISOString().slice(0, 10);
  }

  async function loadStats(): Promise<void> {
    statsStatus = 'loading';
    errorMessage = '';

    try {
      if (sampleMode) {
        stats = sampleDataStats;
        statsStatus = 'ready';
        return;
      }

      const result = await loadDataStats();
      if (!result.ok) {
        stats = null;
        statsStatus = result.kind === 'not-connected' ? 'not-connected' : 'error';
        errorMessage = result.message;
        return;
      }

      stats = result.stats;
      statsStatus = 'ready';
    } catch (error) {
      stats = null;
      statsStatus = 'error';
      errorMessage = error instanceof Error ? error.message : 'Statistics could not be loaded.';
    }
  }

  async function handleExport(): Promise<void> {
    if (busy) return;
    busy = 'export';
    errorMessage = '';

    try {
      if (sampleMode) {
        downloadJson(sampleExportBundle, `youtube-knowledge-shelf-sample-${dateStamp()}.json`);
        onNotify('Sample export ready. This preview does not persist.', 'success');
        return;
      }

      const result = await exportData();
      if (!result.ok) {
        errorMessage = result.message;
        return;
      }

      downloadJson(result.bundle, `youtube-knowledge-shelf-${dateStamp()}.json`);
      onNotify('Export ready.', 'success');
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Export failed.';
    } finally {
      busy = null;
    }
  }

  async function handleFile(event: Event & { currentTarget: HTMLInputElement }): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';

    if (!file) return;

    errorMessage = '';

    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        errorMessage = 'That file is not valid JSON.';
        return;
      }

      const bundle = normalizeDataExport(parsed);
      if (!bundle) {
        errorMessage = 'That file is not a supported data export.';
        return;
      }

      importPreview = bundle;
      importFileName = file.name;
    } catch {
      errorMessage = 'Could not read that file.';
    }
  }

  async function confirmImport(): Promise<void> {
    if (!importPreview || busy) return;

    busy = 'import';
    errorMessage = '';

    try {
      if (sampleMode) {
        onNotify(
          `Sample import preview: ${importPreview.videos.length} videos and ${importPreview.collections.length} collections. This preview does not persist.`,
          'success',
        );
      } else {
        const result = await importData(importPreview);
        if (!result.ok) {
          errorMessage = result.message;
          return;
        }

        onNotify(
          `Imported ${result.imported.videos} videos and ${result.imported.collections} collections.`,
          'success',
        );
      }

      importPreview = null;
      importFileName = '';
      await loadStats();
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Import failed.';
    } finally {
      busy = null;
    }
  }

  function cancelImport(): void {
    importPreview = null;
    importFileName = '';
    errorMessage = '';
  }

  function openDestructive(action: DestructiveAction): void {
    destructiveAction = action;
    clearEverything = false;
    destructiveError = '';
  }

  function closeDestructive(): void {
    if (destructiveBusy) return;
    destructiveAction = null;
    clearEverything = false;
    destructiveError = '';
  }

  function toggleEverything(value: boolean): void {
    clearEverything = value;
  }

  async function confirmDestructive(): Promise<void> {
    if (!destructiveAction || destructiveBusy) return;

    const action = destructiveAction;
    destructiveBusy = true;
    destructiveError = '';

    try {
      if (sampleMode && action === 'reset-settings') {
        await onResetSettings();
        destructiveAction = null;
        clearEverything = false;
        return;
      }

      if (action === 'reset-settings') {
        const result = await resetProviderSettings();
        if (!result.ok) {
          destructiveError = result.message;
          return;
        }
        await onResetSettings(result.settings);
        destructiveAction = null;
        clearEverything = false;
        return;
      }

      if (sampleMode) {
        onNotify('Sample clear ready. This preview does not persist.', 'success');
        destructiveAction = null;
        clearEverything = false;
        return;
      }

      const result = await clearData(clearEverything);
      if (!result.ok) {
        destructiveError = result.message;
        return;
      }

      onNotify('Data cleared.', 'success');
      destructiveAction = null;
      clearEverything = false;
      await loadStats();
    } catch (error) {
      destructiveError = error instanceof Error ? error.message : 'Action failed.';
    } finally {
      destructiveBusy = false;
    }
  }
</script>

{#snippet dataActions()}
  <button
    class="data-button"
    type="button"
    onclick={() => void handleExport()}
    disabled={busy !== null}
  >
    {busy === 'export' ? 'Exporting…' : 'Export data'}
  </button>
  <label class="data-button {busy === 'import' ? 'is-busy' : ''}">
    <input
      class="file-input"
      type="file"
      accept="application/json,.json"
      disabled={busy !== null}
      onchange={handleFile}
    />
    {busy === 'import' ? 'Importing…' : 'Import data'}
  </label>
{/snippet}

<SettingsPanel title="Data" actions={dataActions}>
  {#if statsStatus === 'loading'}
    <p class="data-status">Loading stats…</p>
  {:else if statsStatus === 'not-connected' || statsStatus === 'error'}
    <p class="data-status error" role="alert">
      {statsStatus === 'not-connected'
        ? 'Stats are unavailable because the bridge is not connected.'
        : errorMessage || 'Stats could not be loaded.'}
    </p>
  {:else if stats}
    <dl class="stats-grid">
      <div class="stat">
        <dt>Videos</dt>
        <dd>{stats.videos}</dd>
      </div>
      <div class="stat">
        <dt>Collections</dt>
        <dd>{stats.collections}</dd>
      </div>
      <div class="stat">
        <dt>Insights</dt>
        <dd>{stats.insights}</dd>
      </div>
      <div class="stat">
        <dt>Connections</dt>
        <dd>{stats.connections}</dd>
      </div>
    </dl>
  {/if}

  {#if errorMessage}
    <p class="data-error" role="alert">{errorMessage}</p>
  {/if}

  {#if importPreview}
    <div class="import-preview" role="dialog" aria-labelledby="import-preview-title">
      <h3 id="import-preview-title">Import preview</h3>
      <p>
        {importFileName}: {importPreview.videos.length} videos and
        {importPreview.collections.length} collections.
      </p>
      <div class="import-actions">
        <button
          class="data-button"
          type="button"
          onclick={() => void confirmImport()}
          disabled={busy !== null}
        >
          {busy === 'import' ? 'Importing…' : 'Import'}
        </button>
        <button
          class="data-button secondary"
          type="button"
          onclick={cancelImport}
          disabled={busy !== null}
        >
          Cancel
        </button>
      </div>
    </div>
  {/if}

  <div class="destructive-actions">
    <button
      class="data-button danger"
      type="button"
      onclick={() => openDestructive('clear-data')}
      disabled={busy !== null || destructiveBusy}
    >
      Clear data
    </button>
    <button
      class="data-button danger"
      type="button"
      onclick={() => openDestructive('reset-settings')}
      disabled={busy !== null || destructiveBusy}
    >
      Reset settings
    </button>
  </div>
</SettingsPanel>

{#if destructiveAction}
  <DestructiveActionDialog
    action={destructiveAction}
    busy={destructiveBusy}
    error={destructiveError}
    everything={clearEverything}
    onToggleEverything={toggleEverything}
    onConfirm={confirmDestructive}
    onClose={closeDestructive}
  />
{/if}

<style>
  .data-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 8px 12px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-accent-contrast);
    background: var(--color-accent);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .data-button.secondary {
    color: var(--color-text);
    background: var(--color-surface);
  }

  .data-button:hover:not(:disabled) {
    background: #f3efe2;
  }

  .data-button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .data-button.is-busy {
    cursor: wait;
  }

  .data-button.danger {
    color: #ffffff;
    background: var(--color-danger);
    border-color: #1d2f30;
  }

  .data-button.danger:hover:not(:disabled) {
    background: #8c3129;
  }

  .destructive-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .file-input {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  .data-status {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .data-status.error,
  .data-error {
    color: var(--color-danger);
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: var(--space-2);
    margin: 0;
  }

  .stat {
    padding: var(--space-2);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .stat dt {
    color: var(--color-muted);
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .stat dd {
    margin: 2px 0 0;
    font-size: var(--font-size-lg);
    font-weight: 700;
  }

  .import-preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .import-preview h3 {
    margin: 0;
    font-size: var(--font-size-md);
  }

  .import-preview p {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .import-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
