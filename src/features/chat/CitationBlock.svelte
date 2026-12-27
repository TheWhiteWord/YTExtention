<script lang="ts">
  import type { ChatSource } from './chatModel';
  import Icon from '../../shared/ui/Icon.svelte';

  let {
    title,
    sources,
    actions = [] as string[],
    onOpenSource,
    onAction,
  }: {
    title: string;
    sources: ChatSource[];
    actions?: string[];
    onOpenSource: (source: ChatSource) => void;
    onAction: (action: string) => void;
  } = $props();

  function youtubeUrl(source: ChatSource): string {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(source.youtubeId ?? '')}`;
  }
</script>

<article class="citation-card">
  <header>
    <p class="eyebrow">References</p>
    <h2>{title}</h2>
  </header>

  <ol class="citation-list" aria-label={title}>
    {#each sources as source, index (source.title)}
      <li class="citation-item">
        <span class="citation-number" aria-hidden="true">{index + 1}</span>
        <button
          type="button"
          class="citation-open"
          aria-label={`Open ${source.title} in Library`}
          onclick={() => onOpenSource(source)}
        >
          <span class="citation-copy">
            <span class="citation-title">{source.title}</span>
            {#if source.timestamp}
              <span class="citation-time">{source.timestamp}</span>
            {/if}
          </span>
        </button>
        {#if source.kind === 'video' && source.youtubeId}
          <a
            class="citation-icon"
            href={youtubeUrl(source)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${source.title} on YouTube`}
          >
            <Icon name="youtube" size={16} />
          </a>
        {/if}
      </li>
    {/each}
  </ol>

  {#if actions.length > 0}
    <div class="citation-actions">
      {#each actions as action (action)}
        <button type="button" onclick={() => onAction(action)}>{action}</button>
      {/each}
    </div>
  {/if}
</article>

<style>
  .citation-card {
    padding: 12px;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 8px;
    box-shadow: 4px 4px 0 #2a4748;
  }

  .eyebrow {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    opacity: 0.8;
  }

  h2 {
    margin: 0 0 6px;
    font-size: 16px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .citation-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
  }

  .citation-item {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 6px 0;
    border-top: 1px solid rgba(29, 47, 48, 0.12);
  }

  .citation-item:first-child {
    border-top: 0;
  }

  .citation-number {
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    font-size: 11px;
    font-weight: 700;
    background: #d9e7c5;
    border: 1px solid #1d2f30;
    border-radius: 50%;
  }

  .citation-open {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    padding: 4px 6px;
    color: inherit;
    font: inherit;
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: 4px;
    cursor: pointer;
  }

  .citation-open:hover {
    background: #d9e7c5;
  }

  .citation-open:focus-visible,
  .citation-icon:focus-visible {
    outline: 2px solid #1d2f30;
    outline-offset: 1px;
  }

  .citation-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .citation-title {
    font-size: 12px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .citation-time {
    font-size: 11px;
    opacity: 0.8;
  }

  .citation-icon {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    color: #1d2f30;
    background: #fffdf7;
    border: 1px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
    text-decoration: none;
  }

  .citation-icon:hover {
    background: #d9e7c5;
  }

  .citation-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
  }

  .citation-actions button {
    padding: 4px 12px;
    font:
      700 13px 'Rubik',
      sans-serif;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .citation-actions button:hover {
    background: #d9e7c5;
  }
</style>
