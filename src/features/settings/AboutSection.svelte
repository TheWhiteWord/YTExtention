<script lang="ts">
  import extensionManifest from '../../../manifest.json';
  import SettingsPanel from './SettingsPanel.svelte';
</script>

<SettingsPanel title="About">
  <div class="about-row">
    <p class="app-name">YouTube Knowledge Shelf</p>
    <p class="app-version">Version {extensionManifest.version}</p>
    <button class="secondary-button update-button" type="button">
      <svg
        class="update-icon"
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

  .update-icon {
    display: block;
    width: 18px;
    height: 18px;
  }
</style>
