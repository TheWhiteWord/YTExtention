<script lang="ts">
  import AutoDismissNotice from './AutoDismissNotice.svelte';

  let {
    text,
    tone = 'success',
    duration = 2000,
  }: {
    text: string;
    tone?: 'success' | 'error';
    duration?: number;
  } = $props();

  const successPalette = {
    backgroundColor: '#e4efdf',
    borderColor: '#5d7a5d',
    textColor: '#273b2b',
  };
  const errorPalette = {
    backgroundColor: '#f0d9d4',
    borderColor: '#7d2b24',
    textColor: '#7d2b24',
  };
</script>

<div class="notice-slot" aria-live="polite">
  {#if text}
    {#if tone === 'error'}
      <AutoDismissNotice
        {text}
        {duration}
        role="alert"
        backgroundColor={errorPalette.backgroundColor}
        borderColor={errorPalette.borderColor}
        textColor={errorPalette.textColor}
      />
    {:else}
      <AutoDismissNotice
        {text}
        {duration}
        role="status"
        backgroundColor={successPalette.backgroundColor}
        borderColor={successPalette.borderColor}
        textColor={successPalette.textColor}
      />
    {/if}
  {/if}
</div>

<style>
  .notice-slot {
    position: relative;
    width: 100%;
    height: 44px;
  }

  .notice-slot :global(.notice) {
    position: absolute;
    top: 0;
    left: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
