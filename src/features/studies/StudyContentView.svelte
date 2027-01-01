<script lang="ts">
  import DOMPurify from 'dompurify';
  import { marked } from 'marked';
  import Icon from '../../shared/ui/Icon.svelte';

  let {
    content,
    editable = false,
    onSaveContent,
    aiEditable = false,
    onAiEdit,
  }: {
    content: string;
    /** Show the manual-edit pencil; onSaveContent persists the textarea value. */
    editable?: boolean;
    /** Return false (or throw) to keep the editor open with an inline error. */
    onSaveContent?: ((content: string) => Promise<boolean> | boolean) | undefined;
    /** Draft only: show the AI-edit sparkle pencil. */
    aiEditable?: boolean;
    /** Returns the revised content, or null when the AI edit failed. */
    onAiEdit?: ((instruction: string) => Promise<string | null>) | undefined;
  } = $props();

  const html = $derived(
    DOMPurify.sanitize(marked.parse(content ?? '', { gfm: true, breaks: true }) as string, {
      USE_PROFILES: { html: true },
    }),
  );

  let container: ReturnType<typeof window.document.createElement> | undefined = $state();

  let editing = $state(false);
  let draftContent = $state('');
  let saving = $state(false);
  let editError = $state('');

  let aiOpen = $state(false);
  let instruction = $state('');
  let aiPending = $state(false);
  let aiError = $state('');

  function startEdit(): void {
    draftContent = content;
    editError = '';
    editing = true;
  }

  async function handleSave(): Promise<void> {
    if (saving || !onSaveContent) return;
    saving = true;
    editError = '';
    try {
      const ok = await onSaveContent(draftContent);
      if (ok === false) {
        // The parent surfaces the real reason via its notice; keep the
        // editor open so the text is not lost.
        editError = 'The content could not be saved. Your edit is still below.';
        return;
      }
      editing = false;
    } catch {
      editError = 'The content could not be saved. Your edit is still below.';
    } finally {
      saving = false;
    }
  }

  function toggleAiEdit(): void {
    aiOpen = !aiOpen;
    aiError = '';
  }

  async function handleAiApply(): Promise<void> {
    const trimmed = instruction.trim();
    if (aiPending || !onAiEdit || !trimmed) return;
    aiPending = true;
    aiError = '';
    try {
      const revised = await onAiEdit(trimmed);
      if (revised === null) {
        // The parent surfaces the real reason via its notice; the content
        // itself is untouched on failure.
        aiError = 'The AI edit failed. The content is unchanged.';
        return;
      }
      // The parent patches the content prop with the revised text.
      aiOpen = false;
      instruction = '';
    } catch {
      aiError = 'The AI edit failed. The content is unchanged.';
    } finally {
      aiPending = false;
    }
  }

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

{#if editable || aiEditable}
  <div class="content-toolbar">
    {#if editable}
      <button
        type="button"
        class="icon-button"
        aria-label="Edit content"
        disabled={editing}
        onclick={startEdit}
      >
        <Icon name="edit" size={18} />
      </button>
    {/if}
    {#if aiEditable}
      <button
        type="button"
        class="icon-button"
        aria-label="Edit with AI"
        aria-expanded={aiOpen}
        onclick={toggleAiEdit}
      >
        <Icon name="edit-ai" size={18} />
      </button>
    {/if}
  </div>
{/if}

{#if aiOpen}
  <div class="ai-edit">
    <label class="field-label">
      Instruction for the AI edit
      <input
        type="text"
        bind:value={instruction}
        placeholder="e.g. Make the introduction shorter"
        disabled={aiPending}
      />
    </label>
    <div class="editor-actions">
      <button
        type="button"
        class="action"
        disabled={aiPending || !instruction.trim()}
        onclick={handleAiApply}
      >
        {aiPending ? 'Applying…' : 'Apply'}
      </button>
      <button
        type="button"
        class="action"
        disabled={aiPending}
        onclick={() => {
          aiOpen = false;
          aiError = '';
        }}
      >
        Cancel
      </button>
    </div>
    {#if aiError}
      <p class="inline-error" role="alert">{aiError}</p>
    {/if}
  </div>
{/if}

{#if editing}
  <div class="content-editor">
    <label class="field-label">
      Content
      <textarea rows={12} bind:value={draftContent} disabled={saving}></textarea>
    </label>
    <div class="editor-actions">
      <button type="button" class="action" disabled={saving} onclick={handleSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
      <button
        type="button"
        class="action"
        disabled={saving}
        onclick={() => {
          editing = false;
          editError = '';
        }}
      >
        Cancel
      </button>
    </div>
    {#if editError}
      <p class="inline-error" role="alert">{editError}</p>
    {/if}
  </div>
{:else}
  <div class="study-content" bind:this={container}>
    <!-- eslint-disable svelte/no-at-html-tags -->
    {#if content.trim()}
      {@html html}
    {:else}
      <p class="empty">This study has no content yet.</p>
    {/if}
    <!-- eslint-enable svelte/no-at-html-tags -->
  </div>
{/if}

<style>
  .content-toolbar {
    display: flex;
    gap: var(--space-2);
    justify-content: flex-end;
    margin-bottom: var(--space-2);
  }

  .icon-button {
    display: inline-grid;
    width: 34px;
    height: 34px;
    place-items: center;
    padding: 0;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .icon-button:hover:not(:disabled) {
    background: #dda596;
  }

  .icon-button:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .content-editor,
  .ai-edit {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
  }

  .field-label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    color: #1d2f30;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .field-label input,
  .field-label textarea {
    box-sizing: border-box;
    width: 100%;
    padding: var(--space-2);
    font: inherit;
    font-size: 15px;
    font-weight: 400;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    resize: vertical;
  }

  .editor-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .action {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .action:hover:not(:disabled) {
    background: #e4ded0;
  }

  .action:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .inline-error {
    margin: 0;
    color: #7d2b24;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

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
