<script lang="ts">
  import extensionManifest from '../../../manifest.json';
  import SettingsPanel from './SettingsPanel.svelte';
</script>

<SettingsPanel title="About">
  <p class="app-name">YouTube Knowledge Shelf</p>
  <p class="app-version">Version {extensionManifest.version}</p>
  <p class="app-updates">Updates via Chrome.</p>
</SettingsPanel>

<style>
  .app-name,
  .app-version,
  .app-updates {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.45;
  }

  .app-name {
    font-weight: 700;
  }

  .app-version,
  .app-updates {
    color: var(--color-muted);
  }
</style>
