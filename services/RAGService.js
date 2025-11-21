// RAGService.js - Retrieval-Augmented Generation Context Building
// Phase 9: Mode-Based Pipeline Architecture (Simplified)

/**
 * RAGService - Context Building and Prompt Generation for RAG Pipeline
 * 
 * Responsibilities:
 * - Format video chunks into context for AI prompts
 * - Build prompts with conversation history
 * - Token budget management (8192 total, 6000 for context)
 * 
 * Simplified for Phase 9:
 * - Removed tier management (now handled by PipelineOrchestrator/Pipelines)
 * - Removed execution logic (moved to ChatPipeline)
 * - Purely functional context/prompt builder
 */
class RAGService {
  constructor() {
    this.defaultMaxTokens = 6000; // Context budget (leaves 2192 for system + history + response)
    this.charsPerToken = 4; // Rough estimate for English text
  }

  /**
   * Build context from video sources for AI prompt
   * Formats sources with metadata, prioritizes by score, truncates to token budget
   * 
   * @param {Array<Source>} sources - Re-ranked video sources
   * @param {Number} maxTokens - Maximum tokens for context (default: 6000)
   * @returns {String} Formatted context block
   */
  buildContext(sources, maxTokens = this.defaultMaxTokens) {
    if (!sources || !Array.isArray(sources) || sources.length === 0) {
      return 'No relevant context found in video library.';
    }

    // Sort by reRankScore if available (0-100), otherwise by score (0-1)
    // Both higher is better
    const sortedSources = [...sources].sort((a, b) => {
      const scoreA = a.reRankScore || a.score || 0;
      const scoreB = b.reRankScore || b.score || 0;
      return scoreB - scoreA;
    });

    let context = 'Context from video library:\n\n';
    let currentTokens = this._estimateTokens(context);
    const maxContextTokens = maxTokens;

    // Add sources until token budget exhausted
    for (let i = 0; i < sortedSources.length; i++) {
      const source = sortedSources[i];
      const sourceBlock = this._formatSource(source, i + 1);
      const sourceTokens = this._estimateTokens(sourceBlock);

      // Check if adding this source would exceed budget
      if (currentTokens + sourceTokens > maxContextTokens) {
        console.log(`📊 RAGService: Token budget reached at source ${i + 1}/${sortedSources.length} (${currentTokens}/${maxContextTokens} tokens)`);
        break;
      }

      context += sourceBlock + '\n\n';
      currentTokens += sourceTokens;
    }

    return context.trim();
  }

  /**
   * Build complete prompt for Ollama chat
   * Includes system instructions, context, conversation history, and current question
   * 
   * @param {String} context - Formatted context from buildContext()
   * @param {String} question - Current user question
   * @param {Array<Message>} conversationHistory - Last N messages (default: last 5 or summarized)
   * @returns {String} Complete prompt for Ollama
   */
  buildPrompt(context, question, conversationHistory = []) {
    // System instructions
    let prompt = `/no_think

You are a helpful AI assistant answering questions about the user's YouTube video library.

Your task:
- Answer the user's question using ONLY the context provided below
- Cite sources by number when referencing information (e.g., "According to Source 1...")
- Be conversational and friendly in your responses
- If the context doesn't contain enough information to answer fully, say so clearly
- Do not make up information that isn't in the sources

`;

    // Add context
    prompt += `${context}\n\n`;

    // Add conversation history if present
    if (conversationHistory && conversationHistory.length > 0) {
      prompt += 'Conversation history:\n';
      for (const msg of conversationHistory) {
        if (msg.senderType === 'user') {
          prompt += `User: ${msg.content}\n`;
        } else if (msg.senderType === 'ai') {
          prompt += `AI: ${msg.content}\n`;
        }
      }
      prompt += '\n';
    }

    // Add current question
    prompt += `Current question: ${question}\n\n`;
    prompt += 'Answer:';

    return prompt;
  }

  // ==================== PRIVATE HELPER METHODS ====================

  /**
   * Format a single source for context
   * @private
   */
  _formatSource(source, sourceNumber) {
    // Always display the original similarity score (0-1 scale) for readability
    // Even if reRankScore is present, show the base similarity score
    const displayScore = (source.score || 0).toFixed(2);

    let formatted = `[Source ${sourceNumber}] Video: "${source.title}" by ${source.channelTitle}\n`;
    
    // Add chunk metadata
    if (source.chunkNumber !== undefined && source.chunkNumber !== null) {
      formatted += `Chunk ${source.chunkNumber + 1}`;
    } else {
      formatted += 'Full summary';
    }

    // Add chunk type
    if (source.chunkType) {
      formatted += ` (${source.chunkType}`;
    }

    // Add timestamp for transcripts
    if (source.chunkType === 'transcript' && source.timestamp !== null && source.timestamp !== undefined) {
      const time = this._formatTimestamp(source.timestamp);
      formatted += ` @ ${time}`;
    }

    // Close parenthesis and add similarity score
    if (source.chunkType) {
      formatted += `, similarity: ${displayScore})`;
    } else {
      formatted += ` (similarity: ${displayScore})`;
    }

    formatted += `: "${source.chunkText}"`;

    return formatted;
  }

  /**
   * Format timestamp in HH:MM:SS or MM:SS
   * @private
   */
  _formatTimestamp(seconds) {
    if (typeof seconds !== 'number' || seconds < 0) {
      return '0:00';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }
  }

  /**
   * Estimate token count from text (rough: ~4 chars per token)
   * @private
   */
  _estimateTokens(text) {
    if (!text || typeof text !== 'string') {
      return 0;
    }
    return Math.ceil(text.length / this.charsPerToken);
  }
}

export { RAGService };
