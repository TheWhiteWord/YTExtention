<script lang="ts">
  import extensionManifest from '../../../manifest.json';
  import Icon from '../../shared/ui/Icon.svelte';
  import SettingsPanel from './SettingsPanel.svelte';

  const BUILD_LABEL = '2026-12-29-legacy-key';
</script>

<SettingsPanel title="About">
  <div class="about-row">
    <p class="app-name">YouTube Knowledge Shelf</p>
    <p class="app-version">Version {extensionManifest.version} · Build {BUILD_LABEL}</p>
    <button class="secondary-button update-button" type="button">
      <Icon name="refresh" size={18} />
      Update
    </button>
  </div>
</SettingsPanel>

<style>
  .about-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: var(--space-3);
    align-items: center;
  }

  .app-name,
  .app-version {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.45;
  }

  .app-name {
    justify-self: start;
    color: var(--color-text);
    font-weight: 700;
  }

  .app-version {
    justify-self: center;
    color: var(--color-muted);
  }

  .update-button {
    justify-self: end;
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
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
