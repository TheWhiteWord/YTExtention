<script lang="ts">
  type Props = {
    title: string;
    meta?: string | undefined;
    thumbnailUrl?: string | undefined;
    stages: readonly string[];
  };

  let { title, meta, thumbnailUrl, stages }: Props = $props();

  // The newest stage is the prominent message; the list keeps the full trail.
  const currentStage = $derived(
    stages.length > 0 ? stages[stages.length - 1]! : 'Preparing the save preview…',
  );
</script>

<!-- Full-panel white overlay like the legacy PreviewModal loading state: it
     covers the chat while the save preview is prepared. -->
<div class="loading-overlay" aria-busy="true">
  <div class="loading-content">
    <header class="loading-header">
      {#if thumbnailUrl}
        <img class="loading-thumb" src={thumbnailUrl} alt="" />
      {/if}
      <div class="loading-copy">
        <strong>{title}</strong>
        {#if meta}
          <span>{meta}</span>
        {/if}
      </div>
    </header>

    <!-- SMIL rotation mirrors the legacy spinner; no keyframes token exists. -->
    <svg
      class="loading-spinner"
      width="48"
      height="48"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="24"
        cy="24"
        r="20"
        stroke="currentColor"
        stroke-width="4"
        stroke-linecap="round"
        stroke-dasharray="125.6"
        stroke-dashoffset="62.8"
      >
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 24 24"
          to="360 24 24"
          dur="1s"
          repeatCount="indefinite"
        />
      </circle>
    </svg>

    <p class="loading-message" role="status" aria-live="polite">{currentStage}</p>

    {#if stages.length > 0}
      <ol class="loading-stages">
        {#each stages as stage, index (index)}
          <li class={{ current: index === stages.length - 1 }}>{stage}</li>
        {/each}
      </ol>
    {/if}
  </div>
</div>

<style>
  .loading-overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    padding: var(--space-5);
    background: rgba(255, 255, 255, 0.95);
    backdrop-filter: blur(4px);
  }

  .loading-content {
    display: flex;
    width: min(360px, 100%);
    flex-direction: column;
    align-items: center;
    gap: var(--space-4);
    text-align: center;
  }

  .loading-header {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    text-align: left;
  }

  .loading-thumb {
    width: 96px;
    flex: 0 0 96px;
    border-radius: var(--radius-md);
    background: var(--color-surface-strong);
    object-fit: cover;
  }

  .loading-copy {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: var(--space-1);
  }

  .loading-copy strong {
    color: var(--color-text);
    font-size: var(--font-size-base);
  }

  .loading-copy span {
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .loading-spinner {
    color: var(--color-accent);
  }

  .loading-message {
    margin: 0;
    color: var(--color-text);
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-bold);
  }

  .loading-stages {
    display: flex;
    margin: 0;
    padding: 0;
    flex-direction: column;
    gap: var(--space-2);
    color: var(--color-muted);
    font-size: var(--font-size-sm);
    list-style: none;
    text-align: left;
  }

  .loading-stages li {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
  }

  /* Subtle marker per stage; the in-flight stage stands out from the trail. */
  .loading-stages li::before {
    content: '';
    width: 6px;
    height: 6px;
    flex: 0 0 6px;
    border-radius: 50%;
    background: var(--color-border);
    opacity: 0.35;
  }

  .loading-stages li.current {
    color: var(--color-text);
  }

  .loading-stages li.current::before {
    background: var(--color-accent);
    opacity: 1;
  }
</style>
