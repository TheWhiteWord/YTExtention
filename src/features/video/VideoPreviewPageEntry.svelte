<script lang="ts">
  import VideoPreviewPage from './VideoPreviewPage.svelte';
  import type { VideoDetail } from './model';

  const params = new URLSearchParams(window.location.search);
  const sampleMode = import.meta.env.DEV && params.has('sample');

  let video = $state<VideoDetail | null>(null);

  $effect(() => {
    if (!sampleMode) {
      return;
    }

    void import('./fixtures/sampleVideoDetails').then((module) => {
      video =
        module.findSampleVideoDetail(params.get('video') ?? '') ??
        module.sampleVideoDetails[0] ??
        null;
    });
  });

  function cancel() {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    window.location.assign('./library.html?sample=1');
  }
</script>

{#if !sampleMode}
  <div class="preview-unavailable">
    <p class="unavailable-kicker">Preview</p>
    <h1>Preview unavailable</h1>
    <p>
      This prototype page is available in the development build with <code>?sample=1</code>.
    </p>
    <button class="back-link" type="button" onclick={cancel}>← Back</button>
  </div>
{:else if !video}
  <div class="preview-loading">Loading preview…</div>
{:else}
  <VideoPreviewPage {video} onCancel={cancel} />
{/if}

<style>
  .preview-unavailable,
  .preview-loading {
    min-height: 100vh;
    padding: 32px;
    color: #ffffff;
    background: #3f6668;
  }

  .preview-unavailable {
    max-width: 640px;
    margin: 0 auto;
  }

  .unavailable-kicker {
    margin: 0 0 8px;
    color: #d9e7c5;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0 0 12px;
    font-size: 32px;
  }

  p {
    margin: 0 0 20px;
    line-height: 1.5;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    padding: 8px 14px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .back-link:hover {
    background: #dda596;
  }
</style>
