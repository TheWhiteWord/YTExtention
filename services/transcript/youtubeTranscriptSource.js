/**
 * youtubeTranscriptSource.js — canonical transcript source (spec 011, Phase 1)
 *
 * Replaces the DOM-scrape robot (YouTubeExtractor.extractTranscript) with the
 * maintained `youtube-transcript` library, which reads YouTube's InnerTube /
 * timedtext caption endpoint keyed by videoId. No UI interaction, no render race.
 *
 * IMPORTANT (Chrome service-worker constraint): service workers do NOT support
 * dynamic import() of URLs or local files — `import()` is disallowed in
 * ServiceWorkerGlobalScope. The only thing that resolves in a SW is a STATIC
 * relative import. We therefore statically import the vendored snapshot
 * (`vendored/youtube-transcript.js`), which is a self-contained copy of the
 * library. To update the library, re-sync the vendored file (see its header).
 *
 * Segment mapping: the library returns `{ text, duration, offset, lang }` with
 * offset/duration in MILLISECONDS. Downstream `TranscriptExtractor._chunkTranscript`
 * and `TranscriptChunkRepository` expect `{ start, end, text, lang }` in SECONDS.
 * We map ms -> s here so every downstream consumer is unchanged (spec FR-2 / FR-6).
 */

import {
  YoutubeTranscript,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptVideoUnavailableError,
  YoutubeTranscriptTooManyRequestError
} from './vendored/youtube-transcript.js';
import { TranscriptNotAvailableError } from '../TranscriptExtractor.js';

/**
 * Fetch transcript segments for a video from the canonical caption endpoint.
 * @param {string} videoId - 11-char YouTube video id
 * @param {{lang?: string}} [options] - optional ISO language code (e.g. 'en')
 * @returns {Promise<{segments: Array<{start:number,end:number,text:string}>, language: string}>}
 *   segments in SECONDS, matching the legacy `{start,end,text}` shape.
 * @throws {TranscriptNotAvailableError} when captions are disabled / unavailable /
 *   video unavailable (so the UI can show a clear message, not junk).
 */
export async function fetchTranscriptSegments(videoId, options = {}) {
  if (!videoId || typeof videoId !== 'string' || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    throw new TranscriptNotAvailableError(videoId, 'Invalid YouTube video ID');
  }

  try {
    const raw = await YoutubeTranscript.fetchTranscript(videoId, options.lang ? { lang: options.lang } : {});
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new TranscriptNotAvailableError(videoId, 'No transcript segments returned');
    }

    // Map library ms-shape -> downstream seconds-shape.
    const segments = raw.map(seg => {
      const start = (seg.offset ?? 0) / 1000;
      const duration = (seg.duration ?? 0) / 1000;
      return {
        start,
        end: start + duration,
        text: seg.text ?? ''
      };
    });

    // Guard the regression we hit: a junk transcript (repeated UI strings) must
    // never reach the LLM. If every segment is empty/whitespace, treat as unavailable.
    const hasRealText = segments.some(s => s.text && s.text.trim().length > 0
      && !/^youtube$/i.test(s.text.trim()));
    if (!hasRealText) {
      throw new TranscriptNotAvailableError(videoId, 'Transcript contained no usable text');
    }

    const language = raw[0]?.lang || options.lang || 'en';
    return { segments, language };
  } catch (error) {
    if (error instanceof TranscriptNotAvailableError) throw error;

    if (error instanceof YoutubeTranscriptDisabledError
      || error instanceof YoutubeTranscriptNotAvailableError
      || error instanceof YoutubeTranscriptVideoUnavailableError) {
      throw new TranscriptNotAvailableError(videoId, error.message);
    }

    if (error instanceof YoutubeTranscriptTooManyRequestError) {
      const retryable = new Error(`YouTube rate-limited transcript fetch (retry later): ${error.message}`);
      retryable.retryable = true;
      throw retryable;
    }

    // Any other failure (network, parse) -> not-available so the pipeline degrades
    // to summary-only rather than crashing or returning junk.
    throw new TranscriptNotAvailableError(videoId, error.message || 'Transcript fetch failed');
  }
}

export const __testing__ = { fetchTranscriptSegments };
