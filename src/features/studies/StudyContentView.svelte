<script lang="ts">
  import DOMPurify from 'dompurify';
  import { marked } from 'marked';

  let { content }: { content: string } = $props();

  const html = $derived(
    DOMPurify.sanitize(marked.parse(content ?? '', { gfm: true, breaks: true }) as string, {
      USE_PROFILES: { html: true },
    }),
  );

  let container: ReturnType<typeof window.document.createElement> | undefined = $state();

  $effect(() => {
    if (!container || !html) return;

    container.querySelectorAll('a[href]').forEach((link) => {
      const href = link.getAttribute('href');
      if (!href) return;

      try {
        const url = new window.URL(href, window.location.href);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
      } catch {
        link.removeAttribute('target');
        link.removeAttribute('rel');
      }
    });
  });
</script>

<div class="study-content" bind:this={container}>
  <!-- eslint-disable svelte/no-at-html-tags -->
  {#if content.trim()}
    {@html html}
  {:else}
    <p class="empty">This study has no content yet.</p>
  {/if}
  <!-- eslint-enable svelte/no-at-html-tags -->
</div>

<style>
  .study-content {
    color: #3b4a4b;
    font-size: 15px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }

  .study-content :global(h1),
  .study-content :global(h2),
  .study-content :global(h3),
  .study-content :global(h4) {
    color: #1d2f30;
    font-weight: 700;
    line-height: 1.3;
  }

  .study-content :global(h1) {
    margin: 0 0 var(--space-4);
    font-size: 26px;
  }

  .study-content :global(h2) {
    margin: var(--space-6) 0 var(--space-3);
    padding-bottom: var(--space-2);
    font-size: 20px;
    border-bottom: 1px solid #d9d2c4;
  }

  .study-content :global(h3) {
    margin: var(--space-5) 0 var(--space-3);
    font-size: 17px;
  }

  .study-content :global(p) {
    margin: 0 0 var(--space-4);
  }

  .study-content :global(ul),
  .study-content :global(ol) {
    margin: 0 0 var(--space-4);
    padding-left: var(--space-6);
  }

  .study-content :global(li) {
    margin-bottom: var(--space-2);
  }

  .study-content :global(blockquote) {
    margin: var(--space-4) 0;
    padding: var(--space-3) var(--space-4);
    color: #4d5b5c;
    font-style: italic;
    background: #efe9dc;
    border-left: 4px solid #1d2f30;
    border-radius: var(--radius-sm);
  }

  .study-content :global(pre) {
    margin: var(--space-4) 0;
    padding: var(--space-3);
    overflow-x: auto;
    color: #e8e8e8;
    background: #1d2f30;
    border-radius: var(--radius-sm);
  }

  .study-content :global(code) {
    font-family: Consolas, Monaco, 'Courier New', monospace;
    font-size: 0.92em;
  }

  .study-content :global(pre code) {
    padding: 0;
    background: transparent;
  }

  .study-content :global(:not(pre) > code) {
    padding: 2px 6px;
    color: #1d2f30;
    background: #efe9dc;
    border-radius: var(--radius-sm);
  }

  .study-content :global(a) {
    color: #173d3f;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .study-content :global(a:hover) {
    color: #0d2526;
  }

  .study-content :global(img) {
    max-width: 100%;
    height: auto;
  }

  .study-content :global(table) {
    width: 100%;
    margin: var(--space-4) 0;
    border-collapse: collapse;
  }

  .study-content :global(th),
  .study-content :global(td) {
    padding: var(--space-2) var(--space-3);
    text-align: left;
    vertical-align: top;
    border: 1px solid #d9d2c4;
  }

  .study-content :global(th) {
    font-weight: 700;
    background: #efe9dc;
  }

  .empty {
    margin: 0;
    color: var(--color-muted);
  }
</style>
