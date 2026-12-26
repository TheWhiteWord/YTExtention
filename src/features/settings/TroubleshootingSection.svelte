<script lang="ts">
  import type { ProviderSettings } from './model';

  let {
    settings,
    bridgeState,
    sampleMode = false,
    onNotify,
  }: {
    settings: ProviderSettings;
    bridgeState: 'ready' | 'not-connected' | 'error';
    sampleMode?: boolean;
    onNotify: (message: string, tone: 'success' | 'error') => void;
  } = $props();

  const activeProvider = $derived(
    settings.providers.find((provider) => provider.id === settings.activeProviderId) ?? null,
  );

  const extensionVersion = $derived.by(() => {
    if (sampleMode) return 'sample';
    const runtime = (
      globalThis as {
        chrome?: { runtime?: { getManifest?: () => { version?: string } | undefined } };
      }
    ).chrome;
    return runtime?.runtime?.getManifest?.()?.version ?? null;
  });

  const bridgeLabel = $derived(
    bridgeState === 'ready'
      ? 'Connected'
      : bridgeState === 'not-connected'
        ? 'Not connected'
        : 'Error',
  );

  const diagnostics = $derived.by(() => {
    const lines = [
      'YouTube Knowledge Shelf diagnostics',
      `Generated: ${new Date().toISOString()}`,
      `Bridge: ${bridgeState}`,
      `Extension version: ${extensionVersion ?? 'unavailable'}`,
      `Providers: ${settings.providers.length}`,
      `Active provider: ${activeProvider ? activeProvider.name : 'none'}`,
    ];

    if (activeProvider) {
      lines.push(`Endpoint: ${activeProvider.baseUrl}`);
      lines.push(`Chat model: ${activeProvider.model || 'not set'}`);
      lines.push(`Embeddings model: ${activeProvider.embedModel || 'not set'}`);
    }

    return lines.join('\n');
  });

  async function copyDiagnostics(): Promise<void> {
    const clipboard = navigator.clipboard;
    if (!clipboard?.writeText) {
      onNotify('Clipboard is unavailable. Copy the diagnostics manually.', 'error');
      return;
    }

    try {
      await clipboard.writeText(diagnostics);
      onNotify('Diagnostics copied.', 'success');
    } catch {
      onNotify('Could not copy diagnostics. Copy them manually.', 'error');
    }
  }
</script>

<section class="troubleshooting-panel" aria-labelledby="troubleshooting-title">
  <div class="panel-head">
    <div>
      <h2 id="troubleshooting-title">Updates & troubleshooting</h2>
      <p class="panel-help">Read-only status and a copyable diagnostic summary.</p>
    </div>
  </div>

  <div class="troubleshooting-grid">
    <article class="troubleshooting-card">
      <h3>Connection</h3>
      <p class="status-line">
        <span class={`status-dot is-${bridgeState}`} aria-hidden="true"></span>
        {bridgeLabel}
      </p>
      <p class="card-help">
        {#if bridgeState === 'ready'}
          The bridge is reachable for this settings session.
        {:else if bridgeState === 'not-connected'}
          The bridge is not connected, so live checks and data operations are unavailable.
        {:else}
          The bridge reported an error. Retry the page to reload settings.
        {/if}
      </p>
    </article>

    <article class="troubleshooting-card">
      <h3>Extension</h3>
      <p class="status-line">Version {extensionVersion ?? 'unavailable'}</p>
      <p class="card-help">
        {#if sampleMode}
          Sample mode shows a labeled preview version.
        {:else}
          This is the extension version loaded in this page.
        {/if}
      </p>
    </article>

    <article class="troubleshooting-card">
      <h3>Updates</h3>
      <p class="card-help">
        This build does not expose a backend update check. Use Chrome’s extension manager to update
        the extension.
      </p>
    </article>

    <article class="troubleshooting-card">
      <h3>Advanced</h3>
      <p class="card-help">
        No advanced settings are exposed by the current backend. Advanced controls will appear here
        only when a backend command owns them.
      </p>
    </article>

    <article class="troubleshooting-card diagnostics-card">
      <div class="diagnostics-head">
        <div>
          <h3>Diagnostics</h3>
          <p class="card-help">
            Includes the bridge state, extension version, and active provider settings. It never
            includes the provider API key.
          </p>
        </div>
        <button class="copy-button" type="button" onclick={copyDiagnostics}>
          Copy diagnostics
        </button>
      </div>
      <details class="diagnostics-details">
        <summary>Show diagnostic text</summary>
        <pre>{diagnostics}</pre>
      </details>
    </article>
  </div>
</section>

<style>
  .troubleshooting-panel {
    margin-top: var(--space-6);
  }

  .panel-head {
    margin-bottom: var(--space-3);
  }

  .panel-head h2 {
    margin: 0;
    font-size: 20px;
  }

  .panel-help,
  .card-help {
    margin: 6px 0 0;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
    line-height: 1.45;
  }

  .troubleshooting-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: var(--space-3);
  }

  .troubleshooting-card {
    padding: var(--space-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
  }

  .troubleshooting-card h3 {
    margin: 0 0 6px;
    font-size: 15px;
  }

  .status-line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .status-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--text-muted);
  }

  .status-dot.is-ready {
    background: #3f7a46;
  }

  .status-dot.is-not-connected {
    background: #a55b3c;
  }

  .status-dot.is-error {
    background: #9d3b34;
  }

  .diagnostics-card {
    grid-column: 1 / -1;
  }

  .diagnostics-head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: flex-start;
    justify-content: space-between;
  }

  .copy-button {
    padding: 8px 12px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .copy-button:hover {
    background: #ffffff;
  }

  .diagnostics-details {
    margin-top: var(--space-3);
  }

  .diagnostics-details summary {
    cursor: pointer;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .diagnostics-details pre {
    margin: var(--space-3) 0 0;
    padding: var(--space-3);
    overflow: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.45;
    background: #1d2f30;
    color: #f3efe2;
    border-radius: var(--radius-sm);
    white-space: pre-wrap;
  }

  @media (max-width: 560px) {
    .diagnostics-head {
      display: block;
    }

    .copy-button {
      margin-top: var(--space-2);
    }
  }
</style>
