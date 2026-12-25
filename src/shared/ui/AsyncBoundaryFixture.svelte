<script lang="ts">
  import AsyncBoundary from './AsyncBoundary.svelte';
  import type { AsyncStatus } from './state';

  let { status }: { status: AsyncStatus } = $props();
</script>

<AsyncBoundary {status}>
  <p>Loaded content</p>
</AsyncBoundary>
