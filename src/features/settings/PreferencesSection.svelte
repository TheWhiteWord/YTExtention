<script lang="ts">
  import { onMount } from 'svelte';
  import DirectionDialog from './DirectionDialog.svelte';
  import { loadPreferences, savePreferences } from './api/preferences';
  import { refreshConnections } from './api/connections';
  import { samplePreferences } from './fixtures/samplePreferences';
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

    const directions = preferences.activeDirections.includes(direction)
      ? preferences.activeDirections.filter((item) => item !== direction)
      : [...preferences.activeDirections, direction];
    const patch: PreferencesPatch = { activeDirections: directions };

    if (directions[0] !== undefined) {
      patch.defaultDirection = directions[0];
    }

    void applyPatch(patch, 'Summary directions updated.');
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
        defaultDirection: name,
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

<section class="preferences-panel" aria-labelledby="preferences-title">
  <div class="panel-head">
    <h2 id="preferences-title">Preferences</h2>
    <button
      class="icon-button refresh-button"
      type="button"
      aria-label={busy ? 'Refreshing connections' : 'Refresh connections'}
      onclick={handleRefresh}
      disabled={busy || loading}
    >
      <svg
        class="icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M21 12a9 9 0 1 1-3.2-6.9" />
        <path d="M21 3v6h-6" />
      </svg>
    </button>
  </div>

  {#if loading}
    <p class="preferences-status">Loading preferences…</p>
  {:else if loadError}
    <div class="preferences-state" role="alert">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={() => void load()}> Retry </button>
    </div>
  {:else if preferences}
    <div class="preferences-body">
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
        <h3 id="summary-directions-title">Summary directions</h3>
        <div class="option-row" role="group" aria-labelledby="summary-directions-title">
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
</section>

<style>
  .preferences-panel {
    margin-top: var(--space-6);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .panel-head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
  }

  .panel-head h2 {
    margin: 0;
    font-size: 20px;
  }

  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: 50%;
    cursor: pointer;
  }

  .icon-button:hover:not(:disabled) {
    background: #dda596;
  }

  .icon-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .icon {
    display: block;
    width: 18px;
    height: 18px;
  }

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

  .preferences-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .preference-row {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .preference-row h3 {
    margin: 0;
    font-size: 15px;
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

  .add-icon {
    display: block;
    width: 22px;
    height: 22px;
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

  @media (max-width: 620px) {
    .panel-head {
      align-items: flex-start;
    }
  }
</style>
