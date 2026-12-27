<script lang="ts">
  import type { ChatSource } from './chatModel';

  let {
    text,
    sources = [] as ChatSource[],
    actions = [] as string[],
    onOpenSource,
    onAddSource,
    onAction,
  }: {
    text: string;
    sources?: ChatSource[];
    actions?: string[];
    onOpenSource: (source: ChatSource) => void;
    onAddSource: (source: ChatSource) => void;
    onAction: (action: string) => void;
  } = $props();
</script>

<article class="answer-card">
  <p class="answer-text">{text}</p>

  {#if sources.length > 0}
    <section class="sources" aria-label="Sources">
      <h3 class="sources-title">Sources</h3>
      <ul class="source-list">
        {#each sources as source (source.title)}
          <li class="source-card">
            <div class="source-copy">
              <span class="source-title">{source.title}</span>
              {#if source.timestamp}
                <span class="source-time">{source.timestamp}</span>
              {/if}
            </div>
            <div class="source-actions">
              <button
                type="button"
                class="source-action"
                aria-label={`Open ${source.title} in Library`}
                onclick={() => onOpenSource(source)}
              >
                Open
              </button>
              <button
                type="button"
                class="source-action"
                aria-label={`Add ${source.title} to context`}
                onclick={() => onAddSource(source)}
              >
                Add
              </button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if actions.length > 0}
    <div class="answer-actions">
      {#each actions as action (action)}
        <button type="button" onclick={() => onAction(action)}>{action}</button>
      {/each}
    </div>
  {/if}
</article>

<style>
  .answer-card {
    padding: 12px;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 8px;
    box-shadow: 4px 4px 0 #2a4748;
  }

  .answer-text {
    margin: 0 0 8px;
    font-size: 14px;
    line-height: 1.4;
  }

  .sources {
    margin-top: 8px;
  }

  .sources-title {
    margin: 0 0 6px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    opacity: 0.8;
  }

  .source-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .source-card {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    padding: 6px 8px;
    background: #fffdf7;
    border: 1px solid #1d2f30;
    border-radius: 6px;
  }

  .source-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .source-title {
    font-size: 12px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .source-time {
    font-size: 11px;
    opacity: 0.8;
  }

  .source-actions {
    display: flex;
    flex: none;
    gap: 3px;
  }

  .source-action {
    padding: 1px 4px;
    font:
      700 12px 'Rubik',
      sans-serif;
    color: #1d2f30;
    background: transparent;
    border: 1px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .source-action:hover {
    background: #e9dcc0;
  }

  .answer-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
  }

  .answer-actions button {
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

  .answer-actions button:hover {
    background: #e9dcc0;
  }
</style>
