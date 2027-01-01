<script lang="ts">
  import type { TranscriptLine } from './chatModel';
  import Icon from '../../shared/ui/Icon.svelte';

  let {
    title,
    meta = '',
    lines,
    youtubeId,
    actions = [] as string[],
    onAction,
  }: {
    title: string;
    meta?: string;
    lines: TranscriptLine[];
    youtubeId?: string;
    actions?: string[];
    onAction: (action: string) => void;
  } = $props();

  function youtubeUrl(id: string): string {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  }
</script>

<article class="transcript-card">
  <header class="transcript-head">
    <div>
      <p class="eyebrow">Transcript</p>
      <h2>{title}</h2>
      {#if meta}
        <p class="meta">{meta}</p>
      {/if}
    </div>
    {#if youtubeId}
      <a
        class="transcript-video"
        href={youtubeUrl(youtubeId)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${title} on YouTube`}
      >
        <Icon name="youtube" size={16} />
      </a>
    {/if}
  </header>

  <ol class="transcript-lines" aria-label={`Transcript for ${title}`}>
    {#each lines as line, index (index)}
      <li class="transcript-line">
        <time>{line.timestamp}</time>
        <span>{line.text}</span>
      </li>
    {/each}
  </ol>

  {#if actions.length > 0}
    <div class="row transcript-actions">
      {#each actions as action, index (index)}
        <button type="button" onclick={() => onAction(action)}>{action}</button>
      {/each}
    </div>
  {/if}
</article>

<style>
  .transcript-card {
    padding: 12px;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 8px;
    box-shadow: 4px 4px 0 #2a4748;
  }

  .transcript-head {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    justify-content: space-between;
  }

  .transcript-head > div {
    min-width: 0;
  }

  .eyebrow {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    opacity: 0.8;
  }

  h2 {
    margin: 0 0 2px;
    font-size: 16px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .meta {
    margin: 0;
    font-size: 12px;
    opacity: 0.8;
  }

  .transcript-video {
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
  }

  .transcript-video:hover {
    background: #d9e7c5;
  }

  .transcript-lines {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .transcript-line {
    display: grid;
    grid-template-columns: 44px 1fr;
    gap: 8px;
    padding: 4px 0;
    border-top: 1px solid rgba(29, 47, 48, 0.12);
  }

  .transcript-line:first-child {
    border-top: 0;
  }

  .transcript-line time {
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    opacity: 0.8;
  }

  .transcript-line span {
    font-size: 13px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .transcript-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
  }

  .transcript-actions button {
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

  .transcript-actions button:hover {
    background: #d9e7c5;
  }
</style>
