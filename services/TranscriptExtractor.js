/**
 * TranscriptExtractor.js - Phase 8 Conversational Chat
 * ======================================================
 * 
 * Service wrapper for extracting video transcripts via content script
 * and generating embeddings for semantic search. Reuses existing
 * YouTubeExtractor.extractTranscript() from content-scripts.
 * 
 * Architecture:
 * - Background script coordination (this file)
 * - Content script execution (YouTubeExtractor.js)
 * - Chunking: ~30-second segments, sentence boundaries, 5-10 word overlap
 * - Embeddings: 768-dim vectors via EmbeddingService
 * 
 * Contract: specs/007-phase-8-conversational/contracts/service-contracts.md
 * Version: 1.0.0 - Phase 8 Implementation
 * Target: Chrome Extension MV3, Vanilla JavaScript
 */

import { EmbeddingService } from './EmbeddingService.js';

/**
 * Custom error for unavailable transcripts
 */
export class TranscriptNotAvailableError extends Error {
  constructor(videoId, message = 'Transcript not available') {
    super(message);
    this.name = 'TranscriptNotAvailableError';
    this.videoId = videoId;
    this.fallback = 'summary-only'; // Use summary chunks instead
  }
}

export class TranscriptExtractor {
  constructor() {
    this.maxRetries = 2;
    this.retryDelay = 1000; // ms
  }

  /**
   * Extract transcript for video and chunk with timestamps
   * 
   * Coordinates with content script to call YouTubeExtractor.extractTranscript()
   * then applies chunking strategy for optimal semantic search.
   * 
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<Array<TranscriptChunk>>} Chunked transcript segments
   * @throws {TranscriptNotAvailableError} Video has no captions
   * 
   * Contract: specs/007-phase-8-conversational/contracts/service-contracts.md#4.1
   * 
   * @example
   * const extractor = new TranscriptExtractor();
   * const chunks = await extractor.extractTranscript('dQw4w9WgXcQ');
   * console.log(`Extracted ${chunks.length} chunks`);
   */
  async extractTranscript(videoId) {
    if (!videoId || typeof videoId !== 'string') {
      throw new Error('videoId must be non-empty string');
    }

    console.log(`📝 TranscriptExtractor: Extracting transcript for ${videoId}`);

    try {
      // Get YouTube tab with this video
      const tab = await this._findYouTubeTab(videoId);
      
      if (!tab) {
        throw new TranscriptNotAvailableError(
          videoId,
          'No YouTube tab found for video - cannot extract transcript'
        );
      }

      // Execute transcript extraction in content script
      const rawTranscript = await this._executeContentScriptExtraction(tab.id, videoId);
      
      if (!rawTranscript || !rawTranscript.segments || rawTranscript.segments.length === 0) {
        throw new TranscriptNotAvailableError(
          videoId,
          'Video has no transcript or captions available'
        );
      }

      // Apply chunking strategy: ~30-second segments with overlap
      const chunks = this._chunkTranscript(
        videoId,
        rawTranscript.segments,
        rawTranscript.language || 'en'
      );

      console.log(`✅ TranscriptExtractor: Extracted ${chunks.length} chunks for ${videoId}`);
      
      return chunks;

    } catch (error) {
      if (error instanceof TranscriptNotAvailableError) {
        throw error;
      }
      
      console.error(`❌ TranscriptExtractor: Failed for ${videoId}:`, error);
      throw new TranscriptNotAvailableError(videoId, error.message);
    }
  }

  /**
   * Generate embeddings for transcript chunks
   * 
   * Uses EmbeddingService to generate 768-dim vectors for each chunk.
   * Processes sequentially due to Ollama API limitations.
   * 
   * @param {Array<TranscriptChunk>} transcriptChunks - Chunks without embeddings
   * @returns {Promise<Array<TranscriptChunk>>} Same chunks with embedding field populated
   * 
   * Contract: specs/007-phase-8-conversational/contracts/service-contracts.md#4.2
   * Performance: ~70ms per chunk (reuses EmbeddingService)
   * 
   * @example
   * const chunks = await extractor.extractTranscript('abc123');
   * const withEmbeddings = await extractor.generateEmbeddings(chunks);
   * console.log(`Generated ${withEmbeddings.length} embeddings`);
   */
  async generateEmbeddings(transcriptChunks) {
    if (!Array.isArray(transcriptChunks)) {
      throw new Error('transcriptChunks must be array');
    }

    console.log(`🔢 TranscriptExtractor: Generating embeddings for ${transcriptChunks.length} chunks`);

    const chunksWithEmbeddings = [];
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < transcriptChunks.length; i++) {
      const chunk = transcriptChunks[i];
      
      try {
        // Generate embedding for chunk text
        const embedding = await EmbeddingService.generateEmbedding(chunk.transcriptText);
        
        if (embedding && embedding instanceof Float32Array && embedding.length === 768) {
          chunksWithEmbeddings.push({
            ...chunk,
            embedding
          });
          successCount++;
        } else {
          console.warn(`⚠️ Invalid embedding for chunk ${i}: ${typeof embedding}`);
          failCount++;
          // Keep chunk without embedding (graceful degradation)
          chunksWithEmbeddings.push({
            ...chunk,
            embedding: null
          });
        }
      } catch (error) {
        console.error(`❌ Embedding generation failed for chunk ${i}:`, error);
        failCount++;
        // Keep chunk without embedding
        chunksWithEmbeddings.push({
          ...chunk,
          embedding: null
        });
      }
    }

    console.log(`✅ TranscriptExtractor: Generated ${successCount} embeddings (${failCount} failed)`);
    
    return chunksWithEmbeddings;
  }

  /**
   * Find YouTube tab with specific video
   * @private
   */
  async _findYouTubeTab(videoId) {
    try {
      const tabs = await chrome.tabs.query({});
      
      for (const tab of tabs) {
        if (tab.url && tab.url.includes('youtube.com/watch') && tab.url.includes(videoId)) {
          return tab;
        }
      }
      
      return null;
    } catch (error) {
      console.error('❌ Failed to find YouTube tab:', error);
      return null;
    }
  }

  /**
   * Execute transcript extraction in content script
   * @private
   */
  async _executeContentScriptExtraction(tabId, videoId) {
    try {
      // Send message to content script to extract transcript
      const response = await chrome.tabs.sendMessage(tabId, {
        kind: 'extract-transcript',
        payload: { videoId }
      });

      if (response && response.success) {
        return response.data;
      } else {
        throw new Error(response?.error || 'Content script extraction failed');
      }
    } catch (error) {
      // If content script not loaded, try injecting it
      if (error.message?.includes('Receiving end does not exist')) {
        console.log('⚠️ Content script not loaded, attempting injection...');
        
        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ['content-scripts/YouTubeExtractor.js']
          });
          
          // Retry after injection
          await this._delay(1000);
          
          const retryResponse = await chrome.tabs.sendMessage(tabId, {
            kind: 'extract-transcript',
            payload: { videoId }
          });
          
          if (retryResponse && retryResponse.success) {
            return retryResponse.data;
          }
        } catch (injectionError) {
          console.error('❌ Failed to inject content script:', injectionError);
        }
      }
      
      throw error;
    }
  }

  /**
   * Chunk transcript segments into ~30-second segments with overlap
   * 
   * Strategy:
   * - ~30-second segments (~75 words at 150 WPM)
   * - Preserve sentence boundaries
   * - 5-10 word overlap between chunks
   * 
   * @private
   * @param {string} videoId - Video ID
   * @param {Array<Object>} segments - Raw transcript segments from YouTubeExtractor
   * @param {string} language - ISO 639-1 language code
   * @returns {Array<TranscriptChunk>}
   */
  _chunkTranscript(videoId, segments, language) {
    const chunks = [];
    const targetChunkDuration = 30; // seconds
    const minChunkDuration = 15; // seconds
    const overlapWords = 7; // 5-10 word overlap
    
    let currentChunk = {
      segments: [],
      startTime: 0,
      endTime: 0,
      text: ''
    };
    
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      
      // Initialize chunk
      if (currentChunk.segments.length === 0) {
        currentChunk.startTime = segment.start;
      }
      
      currentChunk.segments.push(segment);
      currentChunk.endTime = segment.end || segment.start + 5;
      currentChunk.text = currentChunk.segments.map(s => s.text).join(' ');
      
      const duration = currentChunk.endTime - currentChunk.startTime;
      
      // Check if chunk should be finalized
      const shouldFinalize = 
        duration >= targetChunkDuration || // Target duration reached
        i === segments.length - 1 || // Last segment
        (duration >= minChunkDuration && this._isSentenceBoundary(segment.text)); // Sentence boundary
      
      if (shouldFinalize) {
        // Create chunk object
        chunks.push({
          videoId,
          chunkNumber: chunks.length,
          transcriptText: currentChunk.text.trim(),
          startTimestamp: Math.floor(currentChunk.startTime),
          endTimestamp: Math.ceil(currentChunk.endTime),
          embedding: null, // Generated separately
          extractionDate: Date.now(),
          language
        });
        
        // Prepare next chunk with overlap
        if (i < segments.length - 1) {
          const overlapSegments = this._getOverlapSegments(
            currentChunk.segments,
            overlapWords
          );
          
          currentChunk = {
            segments: overlapSegments,
            startTime: overlapSegments.length > 0 ? overlapSegments[0].start : segments[i + 1].start,
            endTime: overlapSegments.length > 0 ? overlapSegments[overlapSegments.length - 1].end : 0,
            text: overlapSegments.map(s => s.text).join(' ')
          };
        }
      }
    }
    
    return chunks;
  }

  /**
   * Check if text ends at sentence boundary
   * @private
   */
  _isSentenceBoundary(text) {
    if (!text) return false;
    const trimmed = text.trim();
    return /[.!?;]$/.test(trimmed) || /[。！？；]$/.test(trimmed); // English or Chinese punctuation
  }

  /**
   * Get last N words of segments for overlap
   * @private
   */
  _getOverlapSegments(segments, overlapWords) {
    const allWords = [];
    const segmentWordCounts = [];
    
    // Count words in each segment
    for (const segment of segments) {
      const words = segment.text.split(/\s+/);
      segmentWordCounts.push(words.length);
      allWords.push(...words);
    }
    
    // Calculate how many segments needed for overlap
    let wordCount = 0;
    const overlapSegments = [];
    
    for (let i = segments.length - 1; i >= 0; i--) {
      wordCount += segmentWordCounts[i];
      overlapSegments.unshift(segments[i]);
      
      if (wordCount >= overlapWords) {
        break;
      }
    }
    
    return overlapSegments;
  }

  /**
   * Utility delay function
   * @private
   */
  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get extraction statistics for debugging
   * @returns {Object} Stats object
   */
  getStats() {
    return {
      maxRetries: this.maxRetries,
      retryDelay: this.retryDelay,
      service: 'TranscriptExtractor',
      version: '1.0.0'
    };
  }
}
