/**
 * SemanticChunker.js - Phase 8 Multi-Level Embedding Chunking
 * =============================================================
 * 
 * Semantic section chunker for breaking down video summaries into
 * searchable sections with embeddings. Uses heuristic-based chunking
 * with paragraph detection + YouTube chapter leverage.
 * 
 * Research Decision (R1):
 * - LLM-based semantic chunking too slow (30-60s per video)
 * - Heuristic approach balances speed and quality
 * - YouTube chapters provide natural boundaries when available
 * 
 * Target: 5-10 sections per video, ~2000 chars each
 * 
 * Version: 1.0.0 - Phase 8 Implementation
 * Target: Chrome Extension MV3, Vanilla JavaScript
 */

import { aiClient } from './AIClient.js';
import { resolveTaskCall } from './AIConfiguration.js';

/**
 * SemanticChunker - Chunk summaries into semantic sections
 * 
 * @example
 * const sections = SemanticChunker.chunkSummary(summary, youtubeChapters);
 * // Returns: [{ sectionNumber: 0, sectionTitle: 'Intro', text: '...', startChar: 0, endChar: 2000 }]
 */
export class SemanticChunker {
  
  /**
   * Chunk a video summary into semantic sections
   * 
   * Priority 1: Use YouTube chapters if available
   * Priority 2: Heuristic paragraph-based chunking
   * 
   * @param {string} summary - Full video summary text
   * @param {Array<{title: string, startSeconds: number}>} youtubeChapters - YouTube chapter metadata
   * @returns {Array<{sectionNumber: number, sectionTitle: string, text: string, startChar: number, endChar: number}>}
   * 
   * @example
   * const sections = SemanticChunker.chunkSummary(summary, [
   *   { title: 'Introduction', startSeconds: 0 },
   *   { title: 'Main Topic', startSeconds: 120 }
   * ]);
   */
  static chunkSummary(summary, youtubeChapters = []) {
    if (!summary || typeof summary !== 'string') {
      console.error('[SemanticChunker] Invalid summary:', summary);
      return [];
    }
    
    // Priority 1: Use YouTube chapters if available
    if (youtubeChapters && youtubeChapters.length > 2) {
      console.log(`[SemanticChunker] Using ${youtubeChapters.length} YouTube chapters for section boundaries`);
      return this.chunkByChapters(summary, youtubeChapters);
    }
    
    // Priority 2: Heuristic chunking
    console.log('[SemanticChunker] Using heuristic paragraph-based chunking (no YouTube chapters)');
    return this.chunkByParagraphs(summary, 2000);
  }
  
  /**
   * Chunk summary by YouTube chapter titles
   * 
   * Distributes summary text proportionally across chapters based on
   * chapter duration ratios. More sophisticated than timestamp-based
   * splitting since summary doesn't have timing info.
   * 
   * @param {string} summary - Full video summary
   * @param {Array<{title: string, startSeconds: number}>} chapters - YouTube chapters
   * @returns {Array} Section objects
   */
  static chunkByChapters(summary, chapters) {
    const sections = [];
    const summaryLength = summary.length;
    
    // Calculate chapter durations (proxy for importance/content)
    const chapterDurations = chapters.map((chapter, i) => {
      const nextStart = i < chapters.length - 1 
        ? chapters[i + 1].startSeconds 
        : chapter.startSeconds + 300; // Assume 5min for last chapter
      return nextStart - chapter.startSeconds;
    });
    
    const totalDuration = chapterDurations.reduce((sum, d) => sum + d, 0);
    
    // Distribute summary text by chapter duration ratio
    let currentChar = 0;
    chapters.forEach((chapter, i) => {
      const ratio = chapterDurations[i] / totalDuration;
      const sectionLength = Math.floor(summaryLength * ratio);
      const endChar = Math.min(currentChar + sectionLength, summaryLength);
      
      // Extract text for this section
      let sectionText = summary.slice(currentChar, endChar);
      
      // Ensure minimum section size (merge small sections)
      if (sectionText.length < 500 && i > 0) {
        // Merge with previous section
        sections[sections.length - 1].text += '\n\n' + sectionText;
        sections[sections.length - 1].endChar = endChar;
        currentChar = endChar;
        return;
      }
      
      sections.push({
        sectionNumber: sections.length,
        sectionTitle: this.cleanChapterTitle(chapter.title),
        text: sectionText,
        startChar: currentChar,
        endChar: endChar
      });
      
      currentChar = endChar;
    });
    
    // Re-number sections after potential merges
    sections.forEach((section, i) => {
      section.sectionNumber = i;
    });
    
    console.log(`[SemanticChunker] Created ${sections.length} sections from ${chapters.length} YouTube chapters`);
    return sections;
  }
  
  /**
   * Chunk summary by paragraph breaks with target character count
   * 
   * Heuristic approach:
   * - Split on double newlines (\n\n) as paragraph boundaries
   * - Accumulate paragraphs until reaching ~targetChars
   * - Allow 25% overflow to avoid breaking mid-thought
   * 
   * @param {string} text - Text to chunk
   * @param {number} targetChars - Target characters per section (~2000)
   * @returns {Array} Section objects
   */
  static chunkByParagraphs(text, targetChars = 2000) {
    const paragraphs = text.split(/\n\n+/);
    const sections = [];
    let currentSection = '';
    let sectionStartChar = 0;
    
    for (const para of paragraphs) {
      const wouldBeLength = currentSection.length + para.length + 2; // +2 for \n\n
      
      if (wouldBeLength > targetChars * 1.25 && currentSection.length > 0) {
        // Section is large enough, finalize it
        sections.push({
          sectionNumber: sections.length,
          sectionTitle: null, // Will be generated later with LLM
          text: currentSection.trim(),
          startChar: sectionStartChar,
          endChar: sectionStartChar + currentSection.length
        });
        
        sectionStartChar += currentSection.length;
        currentSection = para;
      } else {
        // Add paragraph to current section
        currentSection += (currentSection ? '\n\n' : '') + para;
      }
    }
    
    // Add final section
    if (currentSection.trim().length > 0) {
      sections.push({
        sectionNumber: sections.length,
        sectionTitle: null,
        text: currentSection.trim(),
        startChar: sectionStartChar,
        endChar: sectionStartChar + currentSection.length
      });
    }
    
    console.log(`[SemanticChunker] Created ${sections.length} sections from paragraph chunking (avg ${Math.round(text.length / sections.length)} chars each)`);
    return sections;
  }
  
  /**
   * Generate a descriptive title for a section using LLM
   * 
   * Uses Depth 1 model (qwen3:4B) for fast title generation.
   * Falls back to first sentence if LLM fails.
   * 
   * @param {string} sectionText - Section text to generate title for
   * @param {string} model - Ollama model to use (default: qwen3:4B)
   * @returns {Promise<string>} Generated section title (3-7 words)
   * 
   * @example
   * const title = await SemanticChunker.generateSectionTitle(sectionText);
   * // Returns: "Introduction to Gerontocracy"
   */
  static async generateSectionTitle(sectionText, model = null) {
    try {
      // Resolve from active profile when no model injected (fail-loud if unset)
      const resolved = model || (await resolveTaskCall('chat')).model;
      const thinkingMode = 'off'; // tiny title generation; no reasoning needed
      // Use first 500 chars to keep prompt small
      const excerpt = sectionText.slice(0, 500);
      
      const prompt = `Generate a descriptive 3-7 word title for this section. Respond with ONLY the title, no quotes or extra text.

Section text:
${excerpt}

Title:`;
      
      const response = await aiClient.generate(resolved, prompt, {
        maxTokens: 15,
        thinkingMode
      });

      const title = response.content.trim().replace(/^["']|["']$/g, ''); // Remove quotes if present
      
      // Validate title length (3-50 chars is reasonable)
      if (title.length >= 3 && title.length <= 50) {
        return title;
      }
      
      // Fallback: Use first sentence
      return this.extractFirstSentence(sectionText);
      
    } catch (error) {
      console.error('[SemanticChunker] Failed to generate section title:', error);
      // Fallback: Use first sentence
      return this.extractFirstSentence(sectionText);
    }
  }
  
  /**
   * Generate titles for all sections in parallel
   * 
   * @param {Array} sections - Sections without titles (sectionTitle: null)
   * @param {string} model - Ollama model to use
   * @returns {Promise<Array>} Sections with generated titles
   * 
   * @example
   * const sectionsWithTitles = await SemanticChunker.generateAllSectionTitles(sections);
   */
  static async generateAllSectionTitles(sections, model = null) {
    console.log(`[SemanticChunker] Generating titles for ${sections.length} sections...`);
    
    const titlePromises = sections.map(async (section) => {
      if (section.sectionTitle && section.sectionTitle !== null) {
        // Already has title (from YouTube chapters)
        return section;
      }
      
      const title = await this.generateSectionTitle(section.text, model);
      return {
        ...section,
        sectionTitle: title
      };
    });
    
    const sectionsWithTitles = await Promise.all(titlePromises);
    console.log('[SemanticChunker] Section title generation complete');
    return sectionsWithTitles;
  }
  
  /**
   * Extract first sentence from text as fallback title
   * 
   * @param {string} text - Text to extract from
   * @returns {string} First sentence (max 50 chars)
   */
  static extractFirstSentence(text) {
    const match = text.match(/^[^.!?]+[.!?]/);
    if (match) {
      const sentence = match[0].trim();
      return sentence.length > 50 ? sentence.slice(0, 47) + '...' : sentence;
    }
    // Fallback: First 50 chars
    return text.slice(0, 50).trim() + '...';
  }
  
  /**
   * Clean YouTube chapter title (remove timestamps, emoji, etc.)
   * 
   * @param {string} title - Raw chapter title
   * @returns {string} Cleaned title
   * 
   * @example
   * cleanChapterTitle('0:00 - Introduction 🎬') // 'Introduction'
   */
  static cleanChapterTitle(title) {
    return title
      .replace(/^\d+:\d+\s*-?\s*/, '') // Remove leading timestamp
      .replace(/[\u{1F300}-\u{1F9FF}]/gu, '') // Remove emoji
      .trim();
  }
  
  /**
   * Validate section array for v8 schema compliance
   * 
   * @param {Array} sections - Sections to validate
   * @returns {Object} { valid: boolean, errors: string[] }
   */
  static validateSections(sections) {
    const errors = [];
    
    if (!Array.isArray(sections)) {
      errors.push('sections must be array');
      return { valid: false, errors };
    }
    
    if (sections.length < 3 || sections.length > 15) {
      errors.push(`sections array must have 3-15 elements, got ${sections.length}`);
    }
    
    sections.forEach((section, i) => {
      if (typeof section.sectionNumber !== 'number' || section.sectionNumber !== i) {
        errors.push(`sections[${i}].sectionNumber must be ${i}`);
      }
      if (!section.sectionTitle || typeof section.sectionTitle !== 'string') {
        errors.push(`sections[${i}].sectionTitle is required`);
      }
      if (!section.text || typeof section.text !== 'string') {
        errors.push(`sections[${i}].text is required`);
      } else if (section.text.length < 500 || section.text.length > 3000) {
        errors.push(`sections[${i}].text must be 500-3000 chars, got ${section.text.length}`);
      }
      if (typeof section.startChar !== 'number' || typeof section.endChar !== 'number') {
        errors.push(`sections[${i}] must have startChar and endChar numbers`);
      } else if (section.startChar >= section.endChar) {
        errors.push(`sections[${i}].startChar must be < endChar`);
      }
    });
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}
