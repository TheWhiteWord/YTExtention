<script lang="ts">
  import type { StudySummary } from './model';
  import StudyCard from './StudyCard.svelte';

  let { studies, sampleMode }: { studies: readonly StudySummary[]; sampleMode: boolean } = $props();
</script>

<div class="studies-grid">
  {#each studies as study (study.id)}
    <StudyCard {study} {sampleMode} />
  {/each}
</div>

<style>
  .studies-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }

  @media (max-width: 1000px) {
    .studies-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 620px) {
    .studies-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
