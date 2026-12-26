<script lang="ts">
  import extensionManifest from '../../../manifest.json';
</script>

<section class="about-panel" aria-labelledby="about-title">
  <h2 id="about-title">About</h2>
  <div class="about-card">
    <p class="app-name">YouTube Knowledge Shelf</p>
    <p class="app-version">Version {extensionManifest.version}</p>
    <p class="app-updates">Updates via Chrome.</p>
  </div>
</section>

<style>
  .about-panel {
    margin-top: var(--space-6);
  }

  .about-panel h2 {
    margin: 0 0 var(--space-2);
    font-size: 20px;
  }

  .about-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: var(--space-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
  }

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
    color: var(--text-muted);
  }
</style>
