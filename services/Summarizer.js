// Summarizer.js - Unified Content-Focused Summarization (T053)
// Clean implementation: transcript-based, chapter-aware, token-optimized

/**
 * Summarizer - T053 Unified Summarization System
 * 
 * Generates content-focused summaries using best available source:
 * Transcript only (Spec 012). No transcript ⇒ no summary; descriptions are
 * promo/SEO noise and are not extracted, stored, or used as a fallback.
 * 
 * Features:
 * - Chapter-aware summarization (validates quality, chunks long chapters)
 * - Token-based chunking with 10% overlap
 * - Adaptive concurrency: serialized (1) on local single-GPU endpoints, parallel on cloud
 * - Graceful degradation across source types
 */
import { aiClient } from './AIClient.js';
import { resolveTaskModel } from './AIConfiguration.js';

class Summarizer {
  constructor() {
    this.model = null; // resolved from active provider profile (spec 010)
    // Local single-GPU endpoints (Ollama/lmstudio/localhost) serialize calls:
    // only one inference needs to fit at a time, and parallel generations on one
    // GPU compete for the same context and error out. Cloud endpoints can parallelize.
    this.maxConcurrentLocal = 1;
    this.maxConcurrentCloud = 3;
    this.maxTokensPerChunk = 1000; // ~4,000 chars (4KB chunks for better granularity)
    this.chunkOverlapTokens = 100; // 10% overlap
    this.maxChapterAvgMinutes = 30; // Quality threshold
  }

  /**
   * Concurrency for the active profile: 1 on local single-GPU stacks, 3 on cloud.
   * @private
   */
  async _maxConcurrent() {
    try {
      const local = await aiClient._isLocalStyle(await aiClient._profile());
      return local ? this.maxConcurrentLocal : this.maxConcurrentCloud;
    } catch (_) {
      return this.maxConcurrentLocal; // safest default for unknown endpoints
    }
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
      
      let summary, chapterSummaries, summaryConfidence;
      const summarySources = [source];
      
      // Execute strategy
      if (strategy === 'chapter-aware' && videoData.chapters) {
        const result = await this.summarizeByChapters(videoData.chapters, videoData.transcript);
        chapterSummaries = result.chapterSummaries;
        summary = result.finalSummary;
        summaryConfidence = result.confidence;
      } else if (strategy === 'chunk-based' && videoData.transcript) {
        const result = await this.summarizeByChunks(videoData.transcript);
        summary = result.summary;
        summaryConfidence = result.confidence;
      } else {
        // Spec 012: no transcript ⇒ no summary. Descriptions are promo/SEO
        // noise and are not extracted; title-only summarization is rejected.
        throw new Error('No transcript available — summary requires a transcript. Video not summarized.');
      } // end strategy

      // Apply user feedback as a final-level refinement (aggregation stage only).
      // Design note (nuance deferred to spec 015): feedback is injected at the FINAL
      // summary level, not per chunk/chapter — directives like "make it shorter" or
      // "focus on X" are aggregation instructions. When feedback is absent this is a
      // no-op, so normal (no-feedback) generation is unchanged.
      if (options.feedback) {
        summary = await this._refineSummaryWithFeedback(summary, options.feedback);
      }

      return {
        summary,
        summaryConfidence,
        summarySources,
        summaryGeneratedAt: Date.now(),
        chapterSummaries: chapterSummaries || null,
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
   * Refine an already-generated summary against the user's regeneration feedback.
   * Single final-level call (reuses _callOllama) — kept separate from chunk/chapter
   * summarization so feedback is an aggregation-stage instruction, not a per-segment one.
   * @private
   */
  async _refineSummaryWithFeedback(draftSummary, feedback) {
    const prompt = `You are refining an existing video summary based on the user's feedback.

EXISTING SUMMARY:
${draftSummary}

USER FEEDBACK:
${feedback}

Revise the summary so it fully satisfies the user's feedback while staying accurate to the source content. Do not invent facts not present in the existing summary. Output ONLY the revised summary.`;
    return this._extractSummaryText(await this._callOllama(prompt));
  }

  /**
   * Summarize video by chapters with intelligent chunking
   * @param {Array} chapters - Chapter metadata [{start, end, title}]
   * @param {Array} transcript - Transcript segments [{start, end, text}]
   * @returns {Promise<Object>} Chapter summaries and final summary
   */
  async summarizeByChapters(chapters, transcript) {
    
    // Validate chapter quality
    const avgChapterLength = this._calculateAvgChapterLength(chapters);
    if (avgChapterLength > this.maxChapterAvgMinutes) {
      console.warn(`Chapter quality poor (avg ${avgChapterLength} min), falling back to chunking`);
      return this.summarizeByChunks(transcript);
    }
    
    // Split transcript by chapters
    const chapterSegments = this._splitTranscriptByChapters(chapters, transcript);
    
    // Parallel summarization with concurrency control
    const chapterTasks = chapterSegments.map((segment, index) => ({
      index,
      segment,
      chapter: chapters[index]
    }));
    
    const chapterResults = await this._processBatched(chapterTasks, async (task) => {
      const tokens = this._estimateTokens(task.segment.text);
      
      if (tokens > this.maxTokensPerChunk) {
        // Chunk within chapter boundary
        const chunks = this._chunkWithinBoundary(task.segment.text, task.chapter);
        const chunkSummaries = await this._processBatched(chunks, async (chunk) => {
          return this._summarizeChunk(chunk.text, task.chapter.title);
        });
        
        // Reassemble chapter summary from chunks
        const combinedText = chunkSummaries.map(s => s.summary).join('\n\n');
        return this._synthesizeChapterSummary(combinedText, task.chapter, task.index);
      } else {
        return this._summarizeChapter(task.segment.text, task.chapter, task.index);
      }
    });
    
    const chapterSummaries = chapterResults.filter(r => r !== null);
    
    // Synthesize final summary from chapter summaries
    const finalSummary = await this._synthesizeFinalSummary(chapterSummaries);
    
    return {
      chapterSummaries,
      finalSummary,
      confidence: this._calculateConfidence(chapterSummaries.length, chapters.length)
    };
  }

  /**
   * Summarize video by token-based chunks with overlap
   * @param {Array} transcript - Transcript segments
   * @returns {Promise<Object>} Combined summary
   */
  async summarizeByChunks(transcript) {
    const fullText = transcript.map(seg => seg.text).join(' ');
    const chunks = this._createChunksWithOverlap(fullText, transcript);
    
    // Parallel summarization with concurrency control
    const chunkSummaries = await this._processBatched(chunks, async (chunk) => {
      return this._summarizeChunk(chunk.text, null, chunk);
    });
    
    // Synthesize final summary
    const finalSummary = await this._synthesizeFinalSummary(chunkSummaries);
    
    return {
      summary: finalSummary,
      confidence: this._calculateConfidence(chunkSummaries.length, chunks.length)
    };
  }

  // ==================== PRIVATE HELPERS ====================

  /**
   * Select best source and summarization strategy
   * @private
   */
  _selectSourceAndStrategy(videoData) {
    // Spec 012: summary requires a transcript. No transcript ⇒ the caller's
    // else-branch throws. Only transcript-backed strategies are valid.
    if (videoData.transcript && videoData.chapters) {
      const avgChapterLength = this._calculateAvgChapterLength(videoData.chapters);
      if (avgChapterLength <= this.maxChapterAvgMinutes) {
        return { source: 'transcript+chapters', strategy: 'chapter-aware' };
      }
    }
    
    if (videoData.transcript) {
      return { source: 'transcript', strategy: 'chunk-based' };
    }
    
    // No transcript: signal the caller to abort (no fallback to description/title).
    return { source: 'none', strategy: 'none' };
  }

  /**
   * Calculate average chapter length in minutes
   * @private
   */
  _calculateAvgChapterLength(chapters) {
    if (!chapters || chapters.length === 0) return Infinity;
    
    const totalSeconds = chapters.reduce((sum, ch) => {
      const duration = (ch.end || 0) - (ch.start || 0);
      return sum + duration;
    }, 0);
    
    return (totalSeconds / chapters.length) / 60;
  }

  /**
   * Split transcript by chapter boundaries
   * @private
   */
  _splitTranscriptByChapters(chapters, transcript) {
    return chapters.map((chapter, index) => {
      const start = chapter.start;
      const end = chapter.end || (chapters[index + 1]?.start || Infinity);
      
      const segments = transcript.filter(seg => {
        return seg.start >= start && seg.start < end;
      });
      
      return {
        chapterIndex: index,
        title: chapter.title,
        start,
        end,
        text: segments.map(s => s.text).join(' ')
      };
    });
  }

  /**
   * Estimate token count (rough: 1 token ≈ 4 chars)
   * @private
   */
  _estimateTokens(text) {
    if (!text) return 0;
    return Math.ceil(text.length / 4);
  }

  /**
   * Chunk text within chapter boundary (no bleeding)
   * @private
   */
  _chunkWithinBoundary(text, chapter) {
    const chunks = [];
    const maxChars = this.maxTokensPerChunk * 4;
    const overlapChars = this.chunkOverlapTokens * 4;
    
    let offset = 0;
    let chunkIndex = 0;
    
    while (offset < text.length) {
      const chunkEnd = Math.min(offset + maxChars, text.length);
      const chunkText = text.slice(offset, chunkEnd);
      
      chunks.push({
        index: chunkIndex,
        text: chunkText,
        chapterTitle: chapter.title,
        start: offset,
        end: chunkEnd
      });
      
      offset += (maxChars - overlapChars);
      chunkIndex++;
    }
    
    return chunks;
  }

  /**
   * Create chunks with 10% overlap
   * @private
   */
  _createChunksWithOverlap(fullText, transcript) {
    const chunks = [];
    const maxChars = this.maxTokensPerChunk * 4;
    const overlapChars = this.chunkOverlapTokens * 4;
    
    let offset = 0;
    let chunkIndex = 0;
    
    while (offset < fullText.length) {
      const chunkEnd = Math.min(offset + maxChars, fullText.length);
      const chunkText = fullText.slice(offset, chunkEnd);
      
      const startSegment = this._findSegmentAtChar(transcript, offset, fullText);
      const endSegment = this._findSegmentAtChar(transcript, chunkEnd, fullText);
      
      chunks.push({
        index: chunkIndex,
        text: chunkText,
        start: startSegment?.start || 0,
        end: endSegment?.end || startSegment?.end || 0
      });
      
      offset += (maxChars - overlapChars);
      chunkIndex++;
    }
    
    return chunks;
  }

  /**
   * Find transcript segment at character position
   * @private
   */
  _findSegmentAtChar(transcript, charPos, fullText) {
    let currentPos = 0;
    for (const seg of transcript) {
      const segLength = seg.text.length + 1;
      if (currentPos + segLength > charPos) {
        return seg;
      }
      currentPos += segLength;
    }
    return transcript[transcript.length - 1];
  }

  /**
   * Process tasks in batches with concurrency control
   * @private
   */
  async _processBatched(tasks, processor) {
    const results = [];
    const maxConcurrent = await this._maxConcurrent();

    for (let i = 0; i < tasks.length; i += maxConcurrent) {
      const batch = tasks.slice(i, i + maxConcurrent);
      const batchResults = await Promise.allSettled(
        batch.map(task => processor(task))
      );
      
      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          console.error('Batch task failed:', result.reason);
          results.push(null);
        }
      }
    }
    
    return results;
  }

  /**
   * Summarize a single chapter
   * @private
   */
  async _summarizeChapter(text, chapter, chapterIndex) {
    const prompt = this._buildPrompt('chapter', {
      chapterTitle: chapter.title,
      content: text.slice(0, 2000) // Increased from 500 to 2000 for more context
    });
    
    const response = await this._callOllama(prompt);
    
    return {
      chapterIndex,
      title: chapter.title,
      start: chapter.start,
      end: chapter.end,
      summary: this._extractSummaryText(response),
      keyPoints: this._extractKeyPoints(response)
    };
  }

  /**
   * Synthesize chapter summary from chunk summaries
   * @private
   */
  async _synthesizeChapterSummary(combinedText, chapter, chapterIndex) {
    const prompt = `
Synthesize these chunk summaries into a coherent chapter summary for "${chapter.title}":

${combinedText}

Provide a concise summary (3-5 sentences) capturing the main points.`;
    
    const response = await this._callOllama(prompt, 'on');
    
    return {
      chapterIndex,
      title: chapter.title,
      start: chapter.start,
      end: chapter.end,
      summary: this._extractSummaryText(response),
      keyPoints: this._extractKeyPoints(response)
    };
  }

  /**
   * Summarize a text chunk
   * @private
   */
  async _summarizeChunk(text, contextTitle, chunk) {
    const contextInfo = contextTitle ? `Part of: ${contextTitle}` : `Timestamp: ${chunk?.start || 0}s`;
    
    const prompt = this._buildPrompt('chunk', {
      context: contextInfo,
      content: text.slice(0, 2000) // Increased from 500 to 2000 for more context
    });
    
    const response = await this._callOllama(prompt);
    
    return {
      summary: this._extractSummaryText(response),
      start: chunk?.start || 0,
      end: chunk?.end || 0
    };
  }

  /**
   * Synthesize final summary from chapter/chunk summaries
   * @private
   */
  async _synthesizeFinalSummary(summaries) {
    const combinedText = summaries
      .filter(s => s && s.summary)
      .map(s => s.summary)
      .join('\n\n');
    
    // Use same content-density ratio as individual chunk/chapter summaries
    // Calibrated ratio: ~1 sentence per 150-200 chars (fine-tuned for quality)
    const totalChars = combinedText.length;
    const sectionCount = summaries.length;
    let lengthGuidance;
    
    if (totalChars < 2000) {
      // ~10-13 sentences (same ratio as 1500 chars → 8-12 sentences per chunk)
      lengthGuidance = '10-15 sentences (comprehensive coverage)';
    } else if (totalChars < 4000) {
      // ~20-26 sentences
      lengthGuidance = '20-25 sentences (detailed coverage)';
    } else if (totalChars < 8000) {
      // ~40-53 sentences
      lengthGuidance = '35-45 sentences (thorough coverage)';
    } else if (totalChars < 12000) {
      // ~60-80 sentences
      lengthGuidance = '50-65 sentences (extensive coverage)';
    } else {
      // ~80+ sentences for very long content
      lengthGuidance = '65-85 sentences (comprehensive coverage of dense content)';
    }
    
    
    const prompt = `/no_think

Synthesize these ${sectionCount} section summaries into a unified, comprehensive video summary.

${combinedText}

Create a DETAILED summary that:
- Starts with "This video..." or "In this video..."
- Covers ALL major topics, concepts, and key points from every section (beginning to end)
- Preserves specific details, examples, tools, and technical information mentioned
- Maintains logical flow and connections between topics
- Uses complete, well-formed sentences with proper transitions
- Does NOT over-condense or omit important content

**Target length**: ${lengthGuidance}
**Goal**: Give readers a thorough understanding of the video's full content, not just a brief overview.
**Format**: Start with a complete sentence introducing the video's main topic, then systematically cover all sections.

Begin your response with the summary now:`;
    
    const response = await this._callOllama(prompt, 'on');
    const extracted = this._extractSummaryText(response);
    return extracted;
  }

  /**
   * Build the final synthesis prompt
   * @private
   */
  _buildPrompt(type, data) {
    let prompt = '/no_think\n\nYou are an expert content analyst. Create a clear, content-focused summary.\n\n';
    
    // Determine appropriate summary length based on content
    let lengthGuidance = this._getAdaptiveLengthGuidance(type, data);
    
    if (type === 'chapter') {
      prompt += `**Chapter**: ${data.chapterTitle}\n`;
      prompt += `**Content**: ${data.content}...\n\n`;
    } else if (type === 'chunk') {
      prompt += `**Context**: ${data.context}\n`;
      prompt += `**Content**: ${data.content}...\n\n`;
    }
    // NOTE: 'simple' type (description/title summary) removed in Spec 012 —
    // summaries are transcript-only now.
    
    prompt += `## Task: Create a Detailed Summary

Provide a comprehensive summary that:
- **Core Content**: What is specifically discussed and demonstrated?
- **Key Concepts**: All main ideas, techniques, tools, and methods mentioned
- **Important Details**: Specific examples, names, numbers, technical terms, and references
- **Context**: Background information and connections to broader topics
- **Value**: What viewers will learn and takeaways

**Length**: ${lengthGuidance}
**Style**: Detailed and informative. Preserve specific content rather than generalizing.
**Goal**: Give readers a thorough understanding of this section's content.

Summary:`;
    
    return prompt;
  }

  /**
   * Get adaptive length guidance based on content characteristics
   * @private
   */
  _getAdaptiveLengthGuidance(type, data) {
    if (type === 'chunk' || type === 'chapter') {
      // For chunks/chapters: base on content length - increased for more detail
      const contentLength = data.content?.length || 0;
      
      if (contentLength < 500) {
        return '4-6 sentences (cover all key points)';
      } else if (contentLength < 1500) {
        return '8-12 sentences (comprehensive coverage)';
      } else if (contentLength < 3000) {
        return '12-16 sentences (detailed coverage)';
      } else if (contentLength < 5000) {
        return '16-22 sentences (extensive coverage)';
      } else {
        return '22-30 sentences (thorough coverage of dense content)';
      }
    } else if (type === 'final') {
      // For final summaries: base on content complexity
      const hasChapters = data.chapters?.length > 0;
      const contentLength = data.transcript?.length || 0;
      
      if (contentLength < 1000) {
        return '5-8 sentences (comprehensive brief video)';
      } else if (contentLength < 3000) {
        return '10-15 sentences (thorough standard video)';
      } else if (contentLength < 10000) {
        return hasChapters ? '20-30 sentences (detailed video with all chapter content)' : '15-20 sentences (comprehensive longer video)';
      } else {
        return hasChapters ? '30-45 sentences (extensive coverage of all chapters)' : '25-35 sentences (thorough very long video)';
      }
    }
    
    return '10-15 sentences'; // Default fallback - increased from 5-7
  }

  /**
   * Call the active AI provider (OpenAI-compatible chat endpoint)
   * @private
   */
  async _callOllama(prompt, thinkingMode = 'off') {
    if (!this.model) {
      this.model = await resolveTaskModel('summary');
    }
    const result = await aiClient.generate(this.model, prompt, { maxTokens: 12000, thinkingMode });
    return result.content;
  }

  /**
   * Extract summary text from response
   * @private
   */
  _extractSummaryText(text) {
    
    // With think=false API parameter, Qwen3 should not output <think> blocks at all
    // But keep cleaning logic as defensive measure in case of older Ollama versions
    let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    
    // Remove common prefixes like "Summary:", "Overview:", etc.
    cleaned = cleaned.replace(/^(?:summary|overview|description|about)[:\s]*/i, '').trim();
    
    return this._ensureProperSentence(cleaned);
  }

  /**
   * Ensure text starts with a capital letter and is a complete sentence
   * @private
   */
  _ensureProperSentence(text) {
    if (!text) return text;
    
    // Capitalize first letter
    text = text.charAt(0).toUpperCase() + text.slice(1);
    
    // If it starts with a lowercase word (like "highlights"), prepend "This video"
    if (text.match(/^[a-z]/)) {
      return `This video ${text}`;
    }
    
    return text;
  }

  /**
   * Extract key points from response
   * @private
   */
  _extractKeyPoints(text) {
    const pointsMatch = text.match(/key points?[:\s]*([\s\S]*?)(?=\n\n|$)/i);
    if (!pointsMatch) return [];
    
    return pointsMatch[1]
      .split(/\n/)
      .map(line => line.replace(/^[-*•]\s*/, '').trim())
      .filter(line => line.length > 0)
      .slice(0, 5);
  }

  /**
   * Calculate confidence based on success rate
   * @private
   */
  _calculateConfidence(successCount, totalCount) {
    if (totalCount === 0) return 0;
    const successRate = successCount / totalCount;
    return Math.max(0.5, Math.min(0.95, successRate));
  }
}

export { Summarizer };
