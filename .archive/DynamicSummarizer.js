// DynamicSummarizer.js - Unified Content-Focused Summarization
// Redesigned for T053: Transcript-based, chapter-aware, token-optimized

import { AIPromptTemplates } from './AIPromptTemplates.js';

class DynamicSummarizer {
  constructor() {
    this.promptTemplates = new AIPromptTemplates();
    this.model = 'qwen3:4B'; // Standardized model for consistency
    this.maxConcurrent = 3; // Max parallel Ollama calls
    this.maxTokensPerChunk = 4000; // ~16,000 chars
    this.chunkOverlapTokens = 400; // 10% overlap
    this.maxChapterAvgMinutes = 30; // Quality threshold
  }

  /**
   * Generate unified summary using best available source
   * Priority: transcript > filteredDescription > title
   * @param {Object} videoData - Video metadata with transcript, description, title
   * @param {Object} options - Optional configuration
   * @returns {Promise<Object>} Summary with metadata
   */
  async generateUnifiedSummary(videoData, options = {}) {
    const startTime = performance.now();
    
    try {
      // Determine source and strategy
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
        // Fallback to simple description/title summary
        const content = videoData.filteredDescription || videoData.description || videoData.title;
        const result = await this._generateSimpleSummary(content, videoData);
        summary = result.summary;
        summaryConfidence = result.confidence;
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
          sourceQuality: source
        }
      };
      
    } catch (error) {
      console.error('Error generating unified summary:', error);
      throw new Error(`Summary generation failed: ${error.message}`);
    }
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
      // Check if chapter exceeds token limit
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
    const combinedText = chunkSummaries.map(s => s.summary).join('\n\n');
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
    if (videoData.transcript && videoData.chapters) {
      const avgChapterLength = this._calculateAvgChapterLength(videoData.chapters);
      if (avgChapterLength <= this.maxChapterAvgMinutes) {
        return { source: 'transcript+chapters', strategy: 'chapter-aware' };
      }
    }
    
    if (videoData.transcript) {
      return { source: 'transcript', strategy: 'chunk-based' };
    }
    
    if (videoData.filteredDescription) {
      return { source: 'filteredDescription', strategy: 'simple' };
    }
    
    if (videoData.description) {
      return { source: 'description', strategy: 'simple' };
    }
    
    return { source: 'title', strategy: 'simple' };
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
    
    return (totalSeconds / chapters.length) / 60; // Convert to minutes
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
    const maxChars = this.maxTokensPerChunk * 4; // ~16,000 chars
    const overlapChars = this.chunkOverlapTokens * 4; // ~1,600 chars
    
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
      
      offset += (maxChars - overlapChars); // 10% overlap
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
      
      // Find timestamp range for this chunk
      const startChar = offset;
      const endChar = chunkEnd;
      const startSegment = this._findSegmentAtChar(transcript, startChar, fullText);
      const endSegment = this._findSegmentAtChar(transcript, endChar, fullText);
      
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
      const segLength = seg.text.length + 1; // +1 for space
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
    
    for (let i = 0; i < tasks.length; i += this.maxConcurrent) {
      const batch = tasks.slice(i, i + this.maxConcurrent);
      const batchResults = await Promise.allSettled(
        batch.map(task => processor(task))
      );
      
      // Extract successful results, log failures
      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          console.error('Batch task failed:', result.reason);
          results.push(null); // Placeholder for failed task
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
    const prompt = this.promptTemplates.generateUnifiedSummaryPrompt({
      title: chapter.title,
      description: text.slice(0, 500)
    }, { type: 'chapter', title: chapter.title });
    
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
    const prompt = `Synthesize these chunk summaries into a coherent chapter summary for "${chapter.title}":

${combinedText}

Provide a concise summary (3-5 sentences) capturing the main points.`;
    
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
   * Summarize a text chunk
   * @private
   */
  async _summarizeChunk(text, contextTitle, chunk) {
    const contextInfo = contextTitle ? `Part of: ${contextTitle}` : `Timestamp: ${chunk?.start || 0}s`;
    
    const prompt = this.promptTemplates.generateUnifiedSummaryPrompt({
      title: contextTitle || 'Video Segment',
      description: text.slice(0, 500)
    }, { type: 'chunk', context: contextInfo });
    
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
    
    const prompt = `Synthesize these section summaries into a unified video summary (4-6 sentences):

${combinedText}

Focus on: Core content, key concepts, target audience, and value.`;
    
    const response = await this._callOllama(prompt);
    return this._extractSummaryText(response);
  }

  /**
   * Generate simple summary from description/title
   * @private
   */
  async _generateSimpleSummary(content, videoData) {
    const prompt = this.promptTemplates.generateUnifiedSummaryPrompt(videoData, { type: 'simple' });
    const response = await this._callOllama(prompt);
    
    return {
      summary: this._extractSummaryText(response),
      confidence: 0.6 // Lower confidence for non-transcript sources
    };
  }

  /**
   * Call Ollama API
   * @private
   */
  async _callOllama(prompt) {
    const response = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        prompt: prompt,
        stream: false,
        options: {
          temperature: 0.4, // Balanced for summarization
          num_predict: 500  // Reasonable summary length
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    return result.response;
  }

  /**
   * Extract summary text from response
   * @private
   */
  _extractSummaryText(text) {
    // Remove thinking blocks if present
    let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    
    // Try to extract summary section
    const match = cleaned.match(/(?:summary|overview)[:\s]*(.*?)(?=\n\n|key points|$)/is);
    if (match) {
      return match[1].trim();
    }
    
    // Fallback: take first paragraph
    const firstPara = cleaned.split('\n\n')[0];
    return firstPara.slice(0, 500);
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
      .slice(0, 5); // Max 5 key points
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

export { DynamicSummarizer };
