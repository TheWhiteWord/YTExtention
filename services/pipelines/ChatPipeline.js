/**
 * ChatPipeline.js
 * Handles conversational responses in Chat Mode
 */
class ChatPipeline {
  /**
   * @param {Object} dependencies
   * @param {Object} dependencies.ragService - For prompt building
   * @param {Object} dependencies.ollamaClient - For LLM calls
   */
  constructor(dependencies) {
    this.ragService = dependencies.ragService;
    this.ollamaClient = dependencies.ollamaClient;
  }

  /**
   * Execute chat pipeline
   * @param {string} userMessage 
   * @param {Object} context - { items: [], history: [] }
   * @param {Function} onStream 
   * @returns {Promise<Object>}
   */
  async execute(userMessage, context, onStream) {
    try {
      // 1. Build prompt
      const prompt = await this._buildPrompt(userMessage, context);

      // 2. Generate response (streaming)
      let fullResponse = '';
      
      // Use qwen3:4B or preferred model
      const model = 'qwen2.5:3b'; // Using consistent model

      await this.ollamaClient.generate(model, prompt, {
        stream: true,
        onResponse: (chunk) => {
          fullResponse += chunk;
          if (onStream) {
            onStream(chunk);
          }
        }
      });

      return {
        type: 'chat-response',
        text: fullResponse
      };
    } catch (error) {
      console.error('ChatPipeline execution failed:', error);
      throw error;
    }
  }

  /**
   * Build prompt with context
   * @private
   */
  async _buildPrompt(userMessage, context) {
    const contextItems = context?.items || [];
    const history = context?.history || [];

    // Use RAGService to build prompt
    if (this.ragService) {
        // 1. Build context string from items
        // Map items to source format expected by RAGService
        const sources = contextItems.map(item => ({
            title: item.title,
            channelTitle: item.channelTitle || 'Unknown',
            chunkText: item.summary || item.content || '',
            score: item.relevance || 1.0,
            chunkType: item.type || 'summary'
        }));

        const contextString = this.ragService.buildContext(sources);
        
        // 2. Build full prompt
        return this.ragService.buildPrompt(contextString, userMessage, history);
    }

    // Fallback prompt construction (should not happen if dependencies injected correctly)
    let prompt = `You are a helpful AI assistant for a YouTube video library.
User Query: ${userMessage}`;

    if (contextItems.length > 0) {
      prompt += `\n\nContext:\n`;
      contextItems.forEach(item => {
        prompt += `- [${item.type}] ${item.title}: ${item.summary}\n`;
      });
    }

    return prompt;
  }
}

export default ChatPipeline;
