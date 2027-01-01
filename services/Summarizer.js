// Summarizer.js - Unified Content-Focused Summarization (T053), ported to the RS-leaf +
// recursive-assemble pipeline (spec 014).
//
// Pipeline (spec 014, locked):
//   transcript (+chapters) ──> buildChunks ──> per-chunk RS leaves {topic,key_points[],entities[]}
//     (schema-forced via response_format on local-style stacks; 0/18 parse fails vs 1/18 prompt-only)
//   ──> structural key-point cap (volume-aware; replaces the rejected soft word-target)
//   ──> recursive assemble → ONE fluid prose block = aiInsights.summary
//   ──> structured sections[] artifact (Level-2 embeddings) built from the same leaves.
//
// The final-string contract is unchanged: generateSummary returns { summary (string),
// summaryConfidence, chapterSummaries, metadata }. aiInsights.summary (a string) is preserved
// so all downstream consumers (Analysis/Timeline/PipelineOrchestrator, searchSummaries) keep working.
//
// Endpoint knowledge lives ONLY in aiClient (spec 010). We inject a callLLM that routes through
// aiClient and forwards response_format local-stacks-only; no URL/port is hardcoded here.

import { aiClient } from './AIClient.js';
import { resolveTaskModel } from './AIConfiguration.js';
import {
  buildChunks, computeLeafKeyPointCap, generateRSLeaves, buildSectionsArtifact, assemble, RS_LEAF_SCHEMA
} from './summary/AssemblePipeline.js';

// design/018 unified pre-save options: `depth` maps onto the EXISTING assemble `lengthTarget`
// knob (soft word target on the final merge call — see assemblePrompt in AssemblePipeline).
// quick ~350 words, deep ~1200; standard (or anything unrecognized) => undefined, i.e. the
// current no-lengthTarget behavior. The saved-leaves regen route (regenerateFromLeaves)
// deliberately stays word-target-free per spec 014 and never receives a lengthTarget.
const DEPTH_LENGTH_TARGETS = { quick: 350, deep: 1200 };

/**
 * The audience-perspective line composed into the summary directive for a `direction`
 * option (design/018). Single source of truth: background.js composes the same line
 * upstream, and mergeDirectionIntoFeedback dedupes on it so it lands exactly once.
 * @param {string} direction
 * @returns {string}
 */
export function directionAudienceLine(direction) {
  return `Perspective: write this summary for a ${direction} audience — emphasize what matters to that audience.`;
}

/**
 * Compose the single summary directive passed as `feedback` into the RS pipeline:
 * the direction line first, then the instructions, joined with a blank line, empty
 * parts omitted (design/018 pre-save options).
 * @param {{direction?:string|null, instructions?:string}} parts
 * @returns {string}
 */
export function composeSummaryDirective({ direction = null, instructions = '' } = {}) {
  const parts = [];
  if (direction) parts.push(directionAudienceLine(direction));
  if (instructions) parts.push(instructions);
  return parts.join('\n\n');
}

/**
 * Merge a `direction` option into an existing feedback directive EXACTLY ONCE. Callers
 * that already composed the direction line upstream (background.js does) are detected by
 * the line itself and returned unchanged; otherwise the line is prepended. Either way the
 * directive lands once, at assemble()'s final merge — no second refine pass.
 * @param {string|null|undefined} feedback
 * @param {string|null|undefined} direction
 * @returns {string}
 */
export function mergeDirectionIntoFeedback(feedback, direction) {
  const base = (feedback || '').trim();
  if (!direction) return base;
  const line = directionAudienceLine(direction);
  if (base.includes(line)) return base;
  return base ? `${line}\n\n${base}` : line;
}

class Summarizer {
  constructor() {
    this.model = null; // resolved from active provider profile (spec 010)
    // Local single-GPU endpoints (Ollama/lmstudio/localhost) serialize calls:
    this.maxConcurrentLocal = 1;
    this.maxConcurrentCloud = 3;
    // Structural cap is the live compression lever (spec 014). Kept named + tunable; KP_MAX_TOTAL
    // is flagged aggressive (48) — tune on a known-content video, do NOT hard-lock from 2 samples.
    this.leafCapMode = 'auto'; // 'auto' | number | null(off)
  }

  /**
   * Injected LLM call bound to the active aiClient. Signature matches AssemblePipeline's contract:
   * (prompt, {maxTokens, temperature, thinking, forceJson, responseFormat}) => {content}.
   * response_format is forwarded ONLY on local-style stacks (cloud APIs reject it with 400),
   * per the spec 014 prod-port gate.
   * @private
   */
  async _callLLM(prompt, opts = {}) {
    if (!this.model) this.model = await resolveTaskModel('summary');
    const callOpts = { maxTokens: opts.maxTokens, temperature: opts.temperature, thinkingMode: opts.thinking ? 'on' : 'off' };
    if (opts.responseFormat) {
      const profile = await aiClient._profile();
      if (aiClient._isLocalStyle(profile)) callOpts.responseFormat = opts.responseFormat;
    }
    const r = await aiClient.generate(this.model, prompt, callOpts);
    return { content: r.content, promptTokens: r.raw?.usage?.prompt_tokens || 0, completionTokens: r.raw?.usage?.completion_tokens || 0 };
  }

  /**
   * Generate unified summary using best available source
   * @param {Object} videoData - Video metadata with transcript, description, title
   * @param {Object} options - Optional configuration: { feedback, depth, direction }
   *   (design/018 pre-save options: feedback = directive string; depth = quick|standard|deep
   *   mapped to the assemble lengthTarget; direction = audience, composed into the directive)
   * @returns {Promise<Object>} Summary with metadata
   */
  async generateSummary(videoData, options = {}) {
    const startTime = performance.now();

    try {
      const { source, strategy } = this._selectSourceAndStrategy(videoData);

      // design/018: direction composes into the feedback directive exactly once (idempotent
      // merge — upstream callers may already have composed the line); depth maps to the
      // existing assemble lengthTarget knob (standard/absent => undefined = current behavior).
      const directive = mergeDirectionIntoFeedback(options.feedback, options.direction);
      const lengthTarget = DEPTH_LENGTH_TARGETS[options.depth];

      let summary, chapterSummaries, summaryConfidence, sections;
      const summarySources = [source];

      // Execute strategy — both chapter-aware and chunk-based converge on the same RS pipeline.
      // Feedback (if any) is threaded into _generateRSSummary → assemble() and applied ONCE at the
      // final merge (see AssemblePipeline). No separate refine pass.
      if (strategy === 'chapter-aware' && videoData.chapters) {
        const result = await this._generateRSSummary(videoData.transcript, videoData.chapters, directive, lengthTarget);
        summary = result.summary;
        chapterSummaries = result.chapterSummaries;
        summaryConfidence = result.confidence;
        sections = result.sections;
      } else if (strategy === 'chunk-based' && videoData.transcript) {
        const result = await this._generateRSSummary(videoData.transcript, null, directive, lengthTarget);
        summary = result.summary;
        chapterSummaries = result.chapterSummaries;
        summaryConfidence = result.confidence;
        sections = result.sections;
      } else {
        // Spec 012: no transcript ⇒ no summary. Descriptions are promo/SEO noise.
        throw new Error('No transcript available — summary requires a transcript. Video not summarized.');
      }
      return {
        summary,
        summaryConfidence,
        summarySources,
        summaryGeneratedAt: Date.now(),
        chapterSummaries: chapterSummaries || null,
        // New in 014: structured sections artifact (Level-2 embeddings). Persisted by background.js.
        sections: sections || null,
        metadata: {
          strategy,
          processingTimeMs: performance.now() - startTime,
          model: this.model,
          sourceQuality: source,
          refinedWithFeedback: !!directive,
          // design/018: pass the pre-save options through for observability.
          depth: options.depth || 'standard',
          direction: options.direction || null,
          lengthTarget: lengthTarget ?? null
        }
      };

    } catch (error) {
      console.error('Error generating summary:', error);
      throw new Error(`Summary generation failed: ${error.message}`);
    }
  }

  /**
   * RS-leaf + assemble summary for any transcript (chapter-aware or flat). Single implementation
   * for both strategies — chapters only shape the chunks; the merge preserves chapter order.
   * @param {Array} transcript
   * @param {Array|null} chapters
   * @param {string} [feedback] - directive string, applied once at assemble()'s final merge
   * @param {number|undefined} [lengthTarget] - design/018 depth option mapped to the existing
   *   assemble lengthTarget knob (soft word target on the final call; undefined = off)
   * @returns {Promise<{summary, chapterSummaries, confidence, sections}>}
   * @private
   */
  async _generateRSSummary(transcript, chapters, feedback = '', lengthTarget = undefined) {
    const chunks = buildChunks(transcript || [], chapters);

    const leafCap = this.leafCapMode === 'auto'
      ? computeLeafKeyPointCap(chunks.length)
      : (this.leafCapMode === null ? null : this.leafCapMode);

    const { sections, leaves, finalText, truncated } = await generateRSLeaves(chunks, {
      callLLM: (p, o) => this._callLLM(p, o),
      chapters,
      leafCap,
      responseFormat: RS_LEAF_SCHEMA,
      thinking: false,        // LOCKED OFF: ON hallucinates named entities on the real 4B path
      maxTokens: 3000,
      // design/018: depth → soft word target on the final assemble call (existing knob;
      // undefined for standard => current behavior). generateRSLeaves forwards opts to assemble.
      lengthTarget,
      // Feedback is threaded into assemble() (final-merge-only) so first-generation-with-feedback
      // and regeneration share ONE mechanism — directive lands exactly once, at the top.
      feedback: feedback || ''
    });

    // chapterSummaries: re-sourced from RS leaves. Kept an ARRAY (backward-compatible with the
    // persisted aiInsights.chapterSummaries shape: [{chapterIndex,title,keyPoints[]}]). The new
    // structured sections[] artifact travels as a separate top-level field (see generateSummary).
    const chapterSummaries = leaves.map((l) => ({
      chapterIndex: l.chapterIndex,
      title: l.chapterTitle || (l.parsed?.ok ? l.parsed.value.topic : 'Section'),
      keyPoints: l.parsed?.ok ? (l.parsed.value.key_points || []) : []
    }));
    // Embedding artifact (Level 2) — faithful, not char-cut.
    const sectionArtifact = buildSectionsArtifact(leaves);

    return {
      summary: finalText,
      chapterSummaries,
      confidence: this._calculateConfidence(chunks.length, chunks.length),
      sections: sectionArtifact,
      truncated
    };
  }

  /**
   * Regenerate the summary from the SAVED RS leaves (aiInsights.sections) — WITHOUT re-running
   * extraction (build-chunks → stage-1). The expensive part of the pipeline (Steps 1–2) is already
   * cached as sections; regeneration only re-runs the cheap composition: group leaves into ≤8000-char
   * blocks, per-block merge (directive-free, identical to first-gen), then ONE final merge that
   * carries the user's feedback. This is Step 3 replayed from persisted leaves — full coverage, no
   * truncation, no blind 4000-char cutoff. The prior summary prose is NOT fed back in (the leaves are
   * the source of truth; feeding the old prose would just re-edit a flattened string). Leaves
   * themselves are NOT rewritten — they stay faithful to the video, so repeated regen stays clean.
   *
   * @param {Array<{chapterTitle?,chapterIndex?,text:string,keyPoints?,entities?}>} sections - saved RS leaves
   * @param {string} feedback - user regeneration directive
   * @param {Array} [chapters] - video chapters (context only)
   * @returns {Promise<string>} revised summary
   */
  async regenerateFromLeaves(sections, feedback, chapters) {
    if (!Array.isArray(sections) || sections.length === 0) {
      throw new Error('regenerateFromLeaves requires saved sections (aiInsights.sections); full pipeline must run first');
    }
    const assembled = await assemble(sections, chapters || null, {
      callLLM: (p, o) => this._callLLM(p, o),
      thinking: false,        // LOCKED OFF (same as first-gen): ON hallucinates entities
      maxTokens: 3000,
      feedback: feedback || ''
    });
    return this._extractSummaryText(assembled.text);
  }


  // ==================== PRIVATE HELPERS ====================

  _selectSourceAndStrategy(videoData) {
    // Spec 012: summary requires a transcript.
    if (videoData.transcript && videoData.chapters) {
      const avgChapterLength = this._calculateAvgChapterLength(videoData.chapters);
      if (avgChapterLength <= this.maxChapterAvgMinutes) {
        return { source: 'transcript+chapters', strategy: 'chapter-aware' };
      }
    }
    if (videoData.transcript) {
      return { source: 'transcript', strategy: 'chunk-based' };
    }
    return { source: 'none', strategy: 'none' };
  }

  _calculateAvgChapterLength(chapters) {
    if (!chapters || chapters.length === 0) return Infinity;
    const totalSeconds = chapters.reduce((sum, ch) => {
      const duration = (ch.end || 0) - (ch.start || 0);
      return sum + duration;
    }, 0);
    return (totalSeconds / chapters.length) / 60;
  }

  /**
   * Legacy chunk-based entry point — kept for non-014 callers (e.g. ConversationManager chat
   * summarization). Routes through the same RS pipeline; returns { summary, confidence }.
   * @param {Array<{text:string}>} transcript
   */
  async summarizeByChunks(transcript) {
    const result = await this._generateRSSummary(transcript, null);
    return { summary: result.summary, confidence: result.confidence };
  }

  _extractSummaryText(text) {
    let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    cleaned = cleaned.replace(/^(?:summary|overview|description|about)[:\s]*/i, '').trim();
    return this._ensureProperSentence(cleaned);
  }

  _ensureProperSentence(text) {
    if (!text) return text;
    text = text.charAt(0).toUpperCase() + text.slice(1);
    if (text.match(/^[a-z]/)) {
      return `This video ${text}`;
    }
    return text;
  }

  _calculateConfidence(successCount, totalCount) {
    if (totalCount === 0) return 0;
    const successRate = successCount / totalCount;
    return Math.max(0.5, Math.min(0.95, successRate));
  }
}

export { Summarizer };
