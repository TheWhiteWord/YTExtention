<script lang="ts">
  import { onMount } from 'svelte';
  import DirectionDialog from './DirectionDialog.svelte';
  import { loadPreferences, savePreferences } from './api/preferences';
  import { refreshConnections } from './api/connections';
  import Icon from '../../shared/ui/Icon.svelte';
  import { samplePreferences } from './fixtures/samplePreferences';
  import SettingsPanel from './SettingsPanel.svelte';
  import {
    SUMMARY_DEPTHS,
    SUMMARY_DEPTH_LABELS,
    directionLabel,
    type Preferences,
    type PreferencesPatch,
  } from './preferencesModel';

  let {
    sampleMode = false,
    onNotify,
  }: {
    sampleMode?: boolean;
    onNotify: (message: string, tone: 'success' | 'error') => void;
  } = $props();

  let preferences = $state<Preferences | null>(null);
  let loading = $state(true);
  let loadError = $state('');
  let busy = $state(false);
  let actionError = $state('');
  let dialogOpen = $state(false);
  let dialogError = $state('');

  onMount(() => {
    if (sampleMode) {
      preferences = samplePreferences;
      loading = false;
      return;
    }
    void load();
  });

  async function load(): Promise<void> {
    loading = true;
    loadError = '';

    try {
      const result = await loadPreferences();
      if (!result.ok) {
        loadError = result.message;
        preferences = null;
        return;
      }
      preferences = result.preferences;
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'Preferences could not be loaded.';
    } finally {
      loading = false;
    }
  }

  async function applyPatch(patch: PreferencesPatch, successMessage: string): Promise<boolean> {
    if (!preferences || busy) return false;

    const previous = preferences;
    busy = true;
    actionError = '';

    try {
      const next = { ...previous, ...patch };
      const result = sampleMode
        ? { ok: true as const, preferences: next }
        : await savePreferences(patch);

      if (!result.ok) {
        actionError = result.message;
        preferences = previous;
        return false;
      }

      preferences = result.preferences;
      onNotify(successMessage, 'success');
      return true;
    } catch (error) {
      actionError = error instanceof Error ? error.message : 'Preferences could not be saved.';
      preferences = previous;
      return false;
    } finally {
      busy = false;
    }
  }

  function selectDepth(depth: (typeof SUMMARY_DEPTHS)[number]): void {
    if (!preferences || busy) return;
    void applyPatch({ insightDepth: depth }, 'Summary depth updated.');
  }

  function toggleDirection(direction: string): void {
    if (!preferences || busy) return;

    const activeDirections = preferences.activeDirections.includes(direction)
      ? preferences.activeDirections.filter((item) => item !== direction)
      : [...preferences.activeDirections, direction];

    void applyPatch({ activeDirections }, 'Summary directions updated.');
  }

  function selectDefaultDirection(value: string): void {
    if (!preferences || busy) return;

    // '' means no default. The bridge drops undefined keys in transit, and
    // normalizePreferences maps an empty string back to no default on load.
    void applyPatch({ defaultDirection: value }, 'Default direction updated.');
  }

  function openAddDirection(): void {
    dialogError = '';
    dialogOpen = true;
  }

  async function submitDirection(rawName: string): Promise<void> {
    const name = rawName.trim();

    if (!name) {
      dialogError = 'Enter a direction name.';
      return;
    }

    if (
      preferences?.directions.some((direction) => direction.toLowerCase() === name.toLowerCase())
    ) {
      dialogError = 'That direction already exists.';
      return;
    }

    const nextDirections = [...new Set([...(preferences?.directions ?? []), name])];
    const nextActive = [...new Set([...(preferences?.activeDirections ?? []), name])];
    const ok = await applyPatch(
      {
        directions: nextDirections,
        activeDirections: nextActive,
      },
      'Direction added.',
    );

    if (ok) {
      dialogOpen = false;
      dialogError = '';
      return;
    }

    dialogError = actionError || 'Could not add direction.';
  }

  async function handleRefresh(): Promise<void> {
    if (busy || loading) return;

    busy = true;
    actionError = '';

    try {
      if (sampleMode) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        onNotify('Connections refreshed. This preview does not persist.', 'success');
        return;
      }

      const result = await refreshConnections();
      if (!result.ok) {
        actionError = result.message;
        return;
      }

      onNotify(
        `Connections refreshed. ${result.videosProcessed} videos, ${result.totalConnections} connections.`,
        'success',
      );
    } catch (error) {
      actionError = error instanceof Error ? error.message : 'Connections could not be refreshed.';
    } finally {
      busy = false;
    }
  }
</script>

<SettingsPanel title="Preferences">
  {#if loading}
    <p class="preferences-status">Loading preferences…</p>
  {:else if loadError}
    <div class="preferences-state" role="alert">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={() => void load()}> Retry </button>
    </div>
  {:else if preferences}
    <div class="preference-row">
      <h3 id="summary-depth-title">Summary depth</h3>
      <div class="option-row" role="radiogroup" aria-labelledby="summary-depth-title">
        {#each SUMMARY_DEPTHS as depth (depth)}
          <button
            class="option-chip {preferences.insightDepth === depth ? 'is-active' : ''}"
            type="button"
            role="radio"
            aria-checked={preferences.insightDepth === depth}
            disabled={busy}
            onclick={() => selectDepth(depth)}
          >
            {SUMMARY_DEPTH_LABELS[depth]}
          </button>
        {/each}
      </div>
    </div>

    <div class="preference-row">
      <h3 id="summary-directions-title">Summary directions shown in chat and save</h3>
      <p class="preference-hint" id="summary-directions-hint">
        Selected directions appear in the chat picker and the main-save picker. This only filters
        what you see — it does not change the applied default.
      </p>
      <div
        class="option-row"
        role="group"
        aria-labelledby="summary-directions-title"
        aria-describedby="summary-directions-hint"
      >
        {#each preferences.directions as direction (direction)}
          <button
            class="option-chip {preferences.activeDirections.includes(direction)
              ? 'is-active'
              : ''}"
            type="button"
            role="checkbox"
            aria-checked={preferences.activeDirections.includes(direction)}
            disabled={busy}
            onclick={() => toggleDirection(direction)}
          >
            {directionLabel(direction)}
          </button>
        {/each}
        <button
          class="add-button"
          type="button"
          onclick={openAddDirection}
          disabled={busy}
          aria-label="Add direction"
        >
          <Icon name="add" size={22} />
        </button>
      </div>
    </div>

    <div class="preference-row">
      <h3 id="default-direction-title">Default direction (applied)</h3>
      <p class="preference-hint" id="default-direction-hint">
        The single direction applied to new summaries, independent of the shown directions above.
      </p>
      <select
        class="default-direction-select"
        aria-labelledby="default-direction-title"
        aria-describedby="default-direction-hint"
        value={preferences.defaultDirection ?? ''}
        disabled={busy}
        onchange={(event) => selectDefaultDirection(event.currentTarget.value)}
      >
        <option value="">No default</option>
        {#each preferences.activeDirections as direction (direction)}
          <option value={direction}>{directionLabel(direction)}</option>
        {/each}
      </select>
    </div>

    <div class="preference-row">
      <h3>Connections</h3>
      <div class="connections-row">
        <button
          class="secondary-button refresh-button"
          type="button"
          onclick={handleRefresh}
          disabled={busy || loading}
        >
          <Icon name="refresh" size={18} />
          Refresh Connections
        </button>
      </div>
    </div>
  {/if}

  {#if actionError}
    <p class="action-error" role="alert">{actionError}</p>
  {/if}

  {#if dialogOpen}
    <DirectionDialog
      {busy}
      error={dialogError}
      onSubmit={submitDirection}
      onClose={() => {
        if (!busy) {
          dialogOpen = false;
          dialogError = '';
        }
      }}
    />
  {/if}
</SettingsPanel>

<style>
  .preferences-status,
  .preferences-state,
  .action-error {
    margin: 0;
    padding: var(--space-3);
    font-size: var(--font-size-sm);
  }

  .preferences-state {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .action-error {
    color: #7d2b24;
    background: #f0d9d4;
    border-radius: var(--radius-md);
  }

  .preference-row {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .preference-row h3 {
    margin: 0;
    color: var(--color-text);
    font-size: 15px;
  }

  .preference-hint {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }

  .default-direction-select {
    align-self: flex-start;
    font: inherit;
    padding: 8px 12px;
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .default-direction-select:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }

  .connections-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
  }

  .refresh-button {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
  }

  .option-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
  }

  .option-chip {
    font: inherit;
    padding: 9px 11px;
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: 999px;
    white-space: normal;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .option-chip:hover:not(:disabled) {
    background: #f4d7cc;
  }

  .option-chip.is-active {
    background: #f4d7cc;
    border-color: #dda596;
    box-shadow: inset 0 0 0 2px #dda596;
  }

  .option-chip:disabled {
    cursor: not-allowed;
    opacity: 0.65;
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

  .secondary-button {
    padding: 8px 12px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-text);
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }
</style>
