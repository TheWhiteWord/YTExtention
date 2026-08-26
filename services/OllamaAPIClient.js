// OllamaAPIClient.js - Shared HTTP client for Ollama API calls
// Eliminates duplicate fetch() calls across AI services while maintaining service independence

import { AIConfig, getOllamaUrl, getTimeout } from './AIConfiguration.js';

/**
 * OllamaAPIClient - Shared HTTP client for Ollama API interactions
 * 
 * Purpose: Eliminate duplicate Ollama API call code across services
 * Benefits:
 * - DRY: Single implementation of fetch() logic
 * - Consistent error handling across all API calls
 * - Centralized timeout management
 * - Easy to add features (retry logic, request logging, etc.)
 * 
 * Design: Lightweight wrapper, doesn't impose service-specific logic
 */
class OllamaAPIClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || AIConfig.ollama.baseUrl; // legacy fallback; profile-resolved URLs come via getOllamaUrl()
    this.defaultTimeout = options.timeout || AIConfig.ollama.timeout;
    this.debug = options.debug || false;
  }

  /**
   * Get list of available models
   * @param {Object} options - Request options
   * @param {number} options.timeout - Request timeout (ms)
   * @param {AbortSignal} options.signal - Abort signal
   * @returns {Promise<Object>} Response with models array
   */
  async getTags(options = {}) {
    const url = await getOllamaUrl('tags');
    const timeout = options.timeout || getTimeout('health');
    
    if (this.debug) {
      console.log('[OllamaAPIClient] GET', url);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: options.signal || controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (this.debug) {
        console.log('[OllamaAPIClient] Response:', data.models?.length || 0, 'models');
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new Error(`Request timeout after ${timeout}ms`);
      }
      
      throw error;
    }
  }

  /**
   * Generate text using Ollama model
   * @param {string} model - Model name
   * @param {string} prompt - Prompt text
   * @param {Object} options - Generation options
   * @param {number} options.temperature - Temperature (0-1)
   * @param {number} options.maxTokens - Max tokens
   * @param {boolean} options.stream - Enable streaming
   * @param {number} options.timeout - Request timeout (ms)
   * @param {AbortSignal} options.signal - Abort signal
   * @returns {Promise<Object>} Response with generated text
   */
  async generate(model, prompt, options = {}) {
    const url = await getOllamaUrl('generate');
    const timeout = options.timeout || getTimeout('generate');
    
    if (this.debug) {
      console.log('[OllamaAPIClient] POST', url, { model, promptLength: prompt.length });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const requestBody = {
        model,
        prompt,
        stream: options.stream !== undefined ? options.stream : AIConfig.ollama.streamEnabled,
        ...(options.think !== undefined && { think: options.think }),
        options: {
          temperature: options.temperature !== undefined ? options.temperature : AIConfig.ollama.defaultTemperature,
          ...(options.maxTokens && { num_predict: options.maxTokens })
        }
      };

      if (this.debug) {
        console.log('[OllamaAPIClient] Request body:', JSON.stringify(requestBody, null, 2));
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: options.signal || controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Handle streaming response
      if (requestBody.stream) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullResponse = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          buffer += chunk;
          
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep the last incomplete line in buffer

          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const json = JSON.parse(line);
              
              if (json.response) {
                fullResponse += json.response;
                if (options.onResponse) {
                  options.onResponse(json.response);
                }
              }
              
              if (json.done) {
                 // Final stats could be handled here if needed
              }
            } catch (e) {
              console.warn('Error parsing JSON chunk', e);
            }
          }
        }
        
        return { response: fullResponse };
      }

      const data = await response.json();
      
      if (!data.response) {
        throw new Error('Empty response from Ollama');
      }

      if (this.debug) {
        console.log('[OllamaAPIClient] Response:', data.response.length, 'chars');
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new Error(`Generation timeout after ${timeout}ms`);
      }
      
      throw error;
    }
  }

  /**
   * Generate embeddings for text
   * @param {string} model - Embedding model name
   * @param {string} text - Text to embed
   * @param {Object} options - Request options
   * @param {number} options.timeout - Request timeout (ms)
   * @param {AbortSignal} options.signal - Abort signal
   * @returns {Promise<Object>} Response with embedding vector
   */
  async embeddings(model, text, options = {}) {
    const url = await getOllamaUrl('embeddings');
    const timeout = options.timeout || getTimeout('generate');
    
    if (this.debug) {
      console.log('[OllamaAPIClient] POST', url, { model, textLength: text.length });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt: text }),
        signal: options.signal || controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (!data.embedding) {
        throw new Error('Empty embedding from Ollama');
      }

      if (this.debug) {
        console.log('[OllamaAPIClient] Response:', data.embedding.length, 'dimensions');
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new Error(`Embedding timeout after ${timeout}ms`);
      }
      
      throw error;
    }
  }

  /**
   * Chat completion with native tool calling support
   * @param {string} model - Model name
   * @param {Array} messages - Chat messages [{role, content}]
   * @param {Object} options - Chat options
   * @param {Array} options.tools - Tool definitions (OpenAI-compatible format)
   * @param {number} options.temperature - Temperature (0-1)
   * @param {number} options.maxTokens - Max tokens
   * @param {boolean} options.stream - Enable streaming
   * @param {number} options.timeout - Request timeout (ms)
   * @param {AbortSignal} options.signal - Abort signal
   * @returns {Promise<Object>} Response with message and tool_calls
   */
  async chat(model, messages, options = {}) {
    const url = await getOllamaUrl('chat');
    const timeout = options.timeout || getTimeout('generate');
    
    if (this.debug) {
      console.log('[OllamaAPIClient] POST', url, { model, messageCount: messages.length, toolCount: options.tools?.length || 0 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
      const requestBody = {
        model,
        messages,
        stream: options.stream !== undefined ? options.stream : AIConfig.ollama.streamEnabled,
        ...(options.tools && { tools: options.tools }),
        ...(options.think !== undefined && { think: options.think }),
        options: {
          temperature: options.temperature !== undefined ? options.temperature : AIConfig.ollama.defaultTemperature,
          ...(options.maxTokens && { num_predict: options.maxTokens })
        }
      };

      if (this.debug) {
        console.log('[OllamaAPIClient] Chat request:', JSON.stringify(requestBody, null, 2));
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: options.signal || controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Handle streaming response
      if (requestBody.stream) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullContent = '';
        let buffer = '';
        let lastRole = 'assistant';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          buffer += chunk;
          
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep the last incomplete line in buffer

          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const json = JSON.parse(line);
              
              if (json.message) {
                if (json.message.role) lastRole = json.message.role;
                if (json.message.content) {
                  fullContent += json.message.content;
                  if (options.onResponse) {
                    options.onResponse(json.message.content);
                  }
                }
              }
            } catch (e) {
              console.warn('Error parsing JSON chunk', e);
            }
          }
        }
        
        return { message: { role: lastRole, content: fullContent } };
      }

      const data = await response.json();
      
      if (!data.message) {
        throw new Error('Empty message from Ollama chat');
      }

      if (this.debug) {
        console.log('[OllamaAPIClient] Chat response:', {
          role: data.message.role,
          contentLength: data.message.content?.length || 0,
          toolCalls: data.message.tool_calls?.length || 0
        });
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        throw new Error(`Chat timeout after ${timeout}ms`);
      }
      
      throw error;
    }
  }

  /**
   * Check if Ollama is available (lightweight health check)
   * @param {Object} options - Request options
   * @param {number} options.timeout - Request timeout (ms)
   * @returns {Promise<boolean>} True if available
   */
  async isAvailable(options = {}) {
    try {
      await this.getTags(options);
      return true;
    } catch (error) {
      if (this.debug) {
        console.log('[OllamaAPIClient] Availability check failed:', error.message);
      }
      return false;
    }
  }

  /**
   * Set debug mode
   * @param {boolean} enabled - Enable debug logging
   */
  setDebug(enabled) {
    this.debug = enabled;
  }
}

// Export singleton instance for convenience
export const ollamaClient = new OllamaAPIClient();

// Export class for custom instances
export { OllamaAPIClient };
