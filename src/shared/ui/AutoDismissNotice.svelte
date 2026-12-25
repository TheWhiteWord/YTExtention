<script lang="ts">
  let {
    text,
    backgroundColor = '#f3efe2',
    borderColor = '#1d2f30',
    textColor = '#1d2f30',
    duration = 2000,
    role = 'status',
  }: {
    text: string;
    backgroundColor?: string;
    borderColor?: string;
    textColor?: string;
    duration?: number;
    role?: 'status' | 'alert';
  } = $props();

  let visible = $state(true);
  let timer: number | null = null;

  $effect(() => {
    if (!text) {
      visible = false;
      return;
    }

    visible = true;

    if (timer !== null) {
      window.clearTimeout(timer);
    }

    timer = window.setTimeout(() => {
      visible = false;
      timer = null;
    }, duration);

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };
  });
</script>

{#if visible}
  <p
    class="notice"
    {role}
    style:background-color={backgroundColor}
    style:border-color={borderColor}
    style:color={textColor}
  >
    {text}
  </p>
{/if}

<style>
  .notice {
    width: fit-content;
    max-width: 100%;
    margin: 0 0 var(--space-4);
    padding: var(--space-2) var(--space-3);
    font-size: var(--font-size-sm);
    line-height: 1.4;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }
</style>
