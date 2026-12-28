<script lang="ts">
  import Icon from './Icon.svelte';

  type RegenerateResult =
    { ok: true; value: string | readonly string[] } | { ok: false; message: string };

  type Props = {
    label: string;
    chips: string[];
    ariaPrefix: string;
    placeholder?: string;
    emptyLabel?: string;
    disabled?: boolean;
    allowAddRemove?: boolean;
    readOnly?: boolean;
    showRegenerate?: boolean;
    instruction?: string;
    onChange?: (chips: string[]) => void;
    onRegenerate?: (instruction: string) => Promise<RegenerateResult>;
    onRegenerated?: () => void;
    onRegenerateError?: (message: string) => void;
  };

  let {
    label,
    chips = $bindable<string[]>([]),
    ariaPrefix,
    placeholder = '',
    emptyLabel = 'No entries',
    disabled = false,
    allowAddRemove = true,
    readOnly = false,
    showRegenerate = false,
    instruction = $bindable<string>(''),
    onChange,
    onRegenerate,
    onRegenerated,
    onRegenerateError,
  }: Props = $props();

  let regenerating = $state(false);
  let selectedIndex = $state<number | null>(null);

  function chipList(value: string | readonly string[]): string[] {
    const entries = typeof value === 'string' ? value.split(/[,;]/) : [...value];
    return [...new Set(entries.map((entry) => entry.trim()).filter(Boolean))];
  }

  function notifyChange() {
    onChange?.(chips);
  }

  function addChip() {
    selectedIndex = chips.length;
    chips = [...chips, ''];
    notifyChange();
  }

  function removeChip() {
    if (selectedIndex === null || selectedIndex >= chips.length) {
      return;
    }

    chips = chips.filter((_, chipIndex) => chipIndex !== selectedIndex);
    selectedIndex = null;
    notifyChange();
  }

  function updateChip(index: number, value: string) {
    chips = chips.map((entry, chipIndex) => (chipIndex === index ? value : entry));
    notifyChange();
  }

  async function handleRegenerate() {
    if (!onRegenerate || regenerating) {
      return;
    }

    regenerating = true;
    try {
      const result = await onRegenerate(instruction);
      if (result.ok) {
        chips = chipList(result.value);
        instruction = '';
        onRegenerated?.();
      } else {
        onRegenerateError?.(result.message);
      }
    } catch {
      onRegenerateError?.('Regeneration failed.');
    } finally {
      regenerating = false;
    }
  }
</script>

<div class="tag-form">
  <div class="tag-form-head">
    <span class="tag-form-label">{label}</span>
    {#if allowAddRemove || (showRegenerate && onRegenerate)}
      <div class="tag-form-tools">
        {#if allowAddRemove}
          <button
            class="tag-form-tool"
            type="button"
            onclick={addChip}
            {disabled}
            aria-label={`Add ${ariaPrefix.toLowerCase()}`}
            title={`Add ${ariaPrefix.toLowerCase()}`}
          >
            <Icon name="add" size={14} />
          </button>
          <button
            class="tag-form-tool"
            type="button"
            onclick={removeChip}
            disabled={disabled || selectedIndex === null || selectedIndex >= chips.length}
            aria-label={`Remove ${ariaPrefix.toLowerCase()}`}
            title={`Remove ${ariaPrefix.toLowerCase()}`}
          >
            <Icon name="remove" size={14} />
          </button>
        {/if}
        {#if showRegenerate && onRegenerate}
          <button
            class="tag-form-tool tag-form-tool--refresh"
            type="button"
            onclick={handleRegenerate}
            disabled={disabled || regenerating}
            aria-label={`Regenerate ${label.toLowerCase()}`}
            title={`Regenerate ${label.toLowerCase()}`}
          >
            <Icon name="refresh" size={18} />
          </button>
        {/if}
      </div>
    {/if}
  </div>

  <div class="tag-form-row" role="group" aria-label={label}>
    {#each chips as chip, index (index)}
      <input
        class={`chip-input${selectedIndex === index ? ' is-selected' : ''}`}
        value={chip}
        aria-label={`${ariaPrefix} ${index + 1}`}
        {placeholder}
        readonly={readOnly}
        size={Math.max(4, chip.length + 2)}
        disabled={disabled || (showRegenerate && regenerating)}
        onpointerdown={() => (selectedIndex = index)}
        onfocus={() => (selectedIndex = index)}
        onclick={() => (selectedIndex = index)}
        oninput={(event) => updateChip(index, event.currentTarget.value)}
      />
    {/each}
    {#if chips.length === 0}
      <span class="chip-empty">{emptyLabel}</span>
    {/if}
  </div>

  {#if showRegenerate && onRegenerate}
    <input
      class="instruction-input"
      bind:value={instruction}
      placeholder="Short instruction for regeneration (optional)"
      aria-label={`Instruction for ${label.toLowerCase()} regeneration`}
      disabled={disabled || regenerating}
    />
  {/if}
</div>

<style>
  .tag-form {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .tag-form-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .tag-form-label {
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .tag-form-tools {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .tag-form-tool {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .tag-form-tool:hover:not(:disabled) {
    background: #dda596;
  }

  .tag-form-tool:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .tag-form-tool--refresh {
    width: 34px;
    height: 34px;
  }

  .tag-form-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .chip-input {
    width: auto;
    min-width: 64px;
    max-width: 100%;
    padding: 7px 10px;
    color: #1d2f30;
    font: inherit;
    font-size: var(--font-size-sm);
    field-sizing: content;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .chip-input:focus {
    outline: 2px solid #dda596;
    outline-offset: 1px;
  }

  .chip-input.is-selected {
    background: #fffdf7;
    box-shadow: 0 0 0 2px #dda596;
  }

  .chip-input:disabled {
    background: #e6e0d3;
    cursor: not-allowed;
  }

  .chip-empty {
    padding: 7px 10px;
    color: #5b6b68;
    font-size: var(--font-size-sm);
    border: 1px dashed #1d2f30;
    border-radius: 999px;
  }

  .instruction-input {
    width: 100%;
    padding: 8px 10px;
    font-size: var(--font-size-sm);
  }
</style>
