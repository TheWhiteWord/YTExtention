<script lang="ts">
  export type IconName =
    'add' | 'edit' | 'edit-ai' | 'remove' | 'refresh' | 'youtube' | 'library' | 'chevron-down';

  let {
    name,
    size = 20,
    class: className = '',
  }: {
    name: IconName;
    size?: number;
    class?: string;
  } = $props();
</script>

<svg
  class={`icon ${className}`.trim()}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'add'}
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  {:else if name === 'edit'}
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  {:else if name === 'edit-ai'}
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    <path d="M6 3v4" />
    <path d="M4 5h4" />
  {:else if name === 'remove'}
    <path d="M5 12h14" />
  {:else if name === 'refresh'}
    <path d="M21 12a9 9 0 1 1-3.2-6.9" />
    <path d="M21 3v6h-6" />
  {:else if name === 'chevron-down'}
    <path d="m6 9 6 6 6-6" />
  {:else if name === 'youtube'}
    <rect x="2" y="5" width="20" height="14" rx="4" fill="#c25b4e" stroke="none" />
    <path d="M10 9.2 14.5 12 10 14.8V9.2Z" fill="#ffffff" stroke="none" />
  {:else if name === 'library'}
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
  {/if}
</svg>

<style>
  .icon {
    display: block;
    flex: none;
  }
</style>
