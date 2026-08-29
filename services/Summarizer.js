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
  buildChunks, computeLeafKeyPointCap, generateRSLeaves, buildSectionsArtifact, buildLeafGrounding, RS_LEAF_SCHEMA
} from './summary/AssemblePipeline.js';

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
   * @param {Object} options - Optional configuration
   * @returns {Promise<Object>} Summary with metadata
   */
  async generateSummary(videoData, options = {}) {
    const startTime = performance.now();

    try {
      const { source, strategy } = this._selectSourceAndStrategy(videoData);

      let summary, chapterSummaries, summaryConfidence, sections;
      const summarySources = [source];

      // Execute strategy — both chapter-aware and chunk-based converge on the same RS pipeline.
      if (strategy === 'chapter-aware' && videoData.chapters) {
        const result = await this._generateRSSummary(videoData.transcript, videoData.chapters);
        summary = result.summary;
        chapterSummaries = result.chapterSummaries;
        summaryConfidence = result.confidence;
        sections = result.sections;
      } else if (strategy === 'chunk-based' && videoData.transcript) {
        const result = await this._generateRSSummary(videoData.transcript, null);
        summary = result.summary;
        chapterSummaries = result.chapterSummaries;
        summaryConfidence = result.confidence;
        sections = result.sections;
      } else {
        // Spec 012: no transcript ⇒ no summary. Descriptions are promo/SEO noise.
        throw new Error('No transcript available — summary requires a transcript. Video not summarized.');
      }

      // Apply user feedback as a final-level refinement (single aggregation-stage call), grounded
      // by the RS leaves so the directive is meaningful to the full extracted context.
      if (options.feedback) {
        summary = await this._refineSummaryWithFeedback(summary, options.feedback, sections);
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
          refinedWithFeedback: !!options.feedback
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
   * @returns {Promise<{summary, chapterSummaries, confidence, sections}>}
   * @private
   */
  async _generateRSSummary(transcript, chapters) {
    const segments = (transcript || []).map((s) => ({ start: s.start ?? 0, text: s.text }));
    const chunks = buildChunks(segments, chapters);

    const leafCap = this.leafCapMode === 'auto'
      ? computeLeafKeyPointCap(chunks.length)
      : (this.leafCapMode === null ? null : this.leafCapMode);

    const { sections, leaves, finalText, truncated } = await generateRSLeaves(chunks, {
      callLLM: (p, o) => this._callLLM(p, o),
      chapters,
      leafCap,
      responseFormat: RS_LEAF_SCHEMA,
      thinking: false,        // LOCKED OFF: ON hallucinates named entities on the real 4B path
      maxTokens: 3000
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
   * Refine an already-generated summary against the user's regeneration feedback.
   * Single final-level call (reuses _callLLM, same endpoint/thinking policy as the RS pipeline)
   * — kept separate from chunk/chapter summarization so feedback is an aggregation-stage
   * instruction, not a per-segment one. Operates on the ASSEMBLED final string (the new
   * pipeline's output). No word-target prompt, no 2nd assemble — the old "polish" 2nd call is
   * forbidden (spec 014: reintroduces D1 + lost-in-the-middle).
   *
   * Crucially, the refine is GROUNDED by the saved RS leaves (buildLeafGrounding) so the user's
   * directive is applied against the FULL extracted context, not just the flattened prose — this is
   * what makes regeneration "meaningful to the full context" and lets the model recover threads the
   * assembly dropped. The grounding is compact (structured keyPoints/entities only, capped at one
   * stage-1-sized chunk) so it does NOT reintroduce the first-gen "one giant call overwhelms the
   * model" failure. The leaves themselves are NOT rewritten (they are the content-true constant;
   * the summary is one mutable presentation) — so repeated regen stays clean.
   * @private
   */
  async _refineSummaryWithFeedback(draftSummary, feedback, sections) {
    const grounding = buildLeafGrounding(sections);
    const prompt = `You are refining an existing video summary based on the user's feedback.

EXISTING SUMMARY:
${draftSummary}

${grounding ? `SOURCE EXTRACTION (faithful RS leaves — use to honor the feedback without dropping distinct facts; the summary may omit some):\n${grounding}\n` : ''}USER FEEDBACK:
${feedback}

Revise the summary so it fully satisfies the user's feedback while staying accurate to the source content. Use the SOURCE EXTRACTION to recover any relevant thread the existing summary omitted. Integrate the feedback; do not invent facts not present in either the summary or the extraction. Output ONLY the revised summary.`;
    const r = await this._callLLM(prompt, { maxTokens: 12000, thinking: false });
    return this._extractSummaryText(r.content);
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

  /**
   * Refine an already-assembled summary against regeneration feedback — WITHOUT re-running the RS
   * pipeline. Used when the assembled summary already exists (post-save regen, or pre-save tweaks
   * where the UI feeds the prior preview back in). Skips the expensive build-chunks → stage-1 →
   * assemble pass: the user is asking to reshape the COMPOSED prose, not re-extract from the
   * transcript. Keeps sections[]/chapterSummaries faithful to the video (they are NOT refreshed here).
   * @param {string} existingSummary - the assembled final prose
   * @param {string} feedback - user regeneration instruction
   * @param {Array} [sections] - saved RS leaves (aiInsights.sections); grounds the refine against the
   *   full extracted context so the directive is meaningful (recovered dropped threads, etc.)
   * @returns {Promise<string>} revised summary
   */
  async refineSummary(existingSummary, feedback, sections) {
    if (!existingSummary || !existingSummary.trim()) {
      throw new Error('refineSummary requires an existing summary; full pipeline must run first');
    }
    return this._refineSummaryWithFeedback(existingSummary, feedback, sections);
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
