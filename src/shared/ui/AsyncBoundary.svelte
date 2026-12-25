<script lang="ts">
  import type { Snippet } from 'svelte';
  import StatePanel from './StatePanel.svelte';
  import { getAsyncStateCopy, type AsyncStatus } from './state';

  let { status, children }: { status: AsyncStatus; children: Snippet } = $props();

  const copy = $derived(getAsyncStateCopy(status));
</script>

{#if status === 'success'}
  {@render children()}
{:else}
  <StatePanel state={status} title={copy.title} description={copy.description} />
{/if}
