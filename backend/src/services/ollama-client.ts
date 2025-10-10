/**
 * Task 5: Ollama HTTP Client
 * Local API integration with streaming support, error handling, and request cancellation
 */
import { contractValidator } from '../lib/validation.js';
import type {
  OllamaGenerateRequestPayload,
  OllamaChatRequestPayload,
  OllamaStreamChunk
} from '../../../specs/001-working-youtube-chrome/contracts/ollama.js';

export interface OllamaClientOptions {
  baseUrl?: string;
  timeout?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface StreamProgressCallback {
  onChunk: (chunk: OllamaStreamChunk) => void;
  onComplete: (fullResponse: string) => void;
  onError: (error: Error) => void;
}

export class OllamaConnectionError extends Error {
  constructor(message: string, public readonly cause?: Error) {
    super(message);
    this.name = 'OllamaConnectionError';
  }
}

export class OllamaTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OllamaTimeoutError';
  }
}

export class OllamaValidationError extends Error {
  constructor(message: string, public readonly validationErrors?: string[]) {
    super(message);
    this.name = 'OllamaValidationError';
  }
}

/**
 * HTTP client for local Ollama API with streaming support and robust error handling
 */
export class OllamaClient {
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly activeRequests: Set<AbortController> = new Set();

  constructor(options: OllamaClientOptions = {}) {
    this.baseUrl = options.baseUrl || 'http://localhost:11434';
    this.timeout = options.timeout || 30000; // 30 seconds default
    this.maxRetries = options.maxRetries || 3;
    this.retryDelayMs = options.retryDelayMs || 1000;
  }

  /**
   * Generate text using Ollama's generate endpoint
   */
  async generate(
    payload: OllamaGenerateRequestPayload,
    progressCallback?: StreamProgressCallback,
    signal?: AbortSignal
  ): Promise<string> {
    // Validate request payload
    if (!contractValidator.validateOllamaGenerate(payload)) {
      const errors = contractValidator.getLastErrors('ollama-generate');
      throw new OllamaValidationError('Invalid generate request payload', errors);
    }

    return this.makeRequest('/api/generate', payload, progressCallback, signal);
  }

  /**
   * Chat with Ollama using the chat endpoint
   */
  async chat(
    payload: OllamaChatRequestPayload,
    progressCallback?: StreamProgressCallback,
    signal?: AbortSignal
  ): Promise<string> {
    // Validate request payload
    if (!contractValidator.validateOllamaChat(payload)) {
      const errors = contractValidator.getLastErrors('ollama-chat');
      throw new OllamaValidationError('Invalid chat request payload', errors);
    }

    return this.makeRequest('/api/chat', payload, progressCallback, signal);
  }

  /**
   * Check if Ollama server is available
   */
  async ping(signal?: AbortSignal): Promise<boolean> {
    try {
      const controller = new AbortController();
      const combinedSignal = this.combineSignals([controller.signal, signal]);
      
      this.activeRequests.add(controller);
      
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second ping timeout
      
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: combinedSignal,
        headers: {
          'Accept': 'application/json'
        }
      });
      
      clearTimeout(timeoutId);
      this.activeRequests.delete(controller);
      
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get available models from Ollama
   */
  async getModels(signal?: AbortSignal): Promise<string[]> {
    try {
      const controller = new AbortController();
      const combinedSignal = this.combineSignals([controller.signal, signal]);
      
      this.activeRequests.add(controller);
      
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: combinedSignal,
        headers: {
          'Accept': 'application/json'
        }
      });
      
      this.activeRequests.delete(controller);
      
      if (!response.ok) {
        throw new OllamaConnectionError(`Failed to get models: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      return data.models?.map((model: any) => model.name) || [];
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new OllamaTimeoutError('Request to get models was cancelled');
      }
      throw new OllamaConnectionError('Failed to get available models', error as Error);
    }
  }

  /**
   * Cancel all active requests
   */
  cancelAllRequests(): void {
    for (const controller of this.activeRequests) {
      controller.abort();
    }
    this.activeRequests.clear();
  }

  /**
   * Make HTTP request with retry logic and streaming support
   */
  private async makeRequest(
    endpoint: string,
    payload: OllamaGenerateRequestPayload | OllamaChatRequestPayload,
    progressCallback?: StreamProgressCallback,
    signal?: AbortSignal
  ): Promise<string> {
    let lastError: Error;
    
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.attemptRequest(endpoint, payload, progressCallback, signal);
      } catch (error) {
        lastError = error as Error;
        
        // Don't retry on validation errors, cancellation, or timeout errors
        if (error instanceof OllamaValidationError || 
            error instanceof OllamaTimeoutError ||
            (error instanceof Error && error.name === 'AbortError')) {
          throw error;
        }
        
        // Don't retry on the last attempt
        if (attempt === this.maxRetries) {
          break;
        }
        
        // Wait before retry with exponential backoff
        const delayMs = this.retryDelayMs * Math.pow(2, attempt);
        await this.sleep(delayMs);
        
        console.warn(`Ollama request attempt ${attempt + 1} failed, retrying in ${delayMs}ms:`, error);
      }
    }
    
    throw lastError!;
  }

  /**
   * Single attempt at making the HTTP request
   */
  private async attemptRequest(
    endpoint: string,
    payload: OllamaGenerateRequestPayload | OllamaChatRequestPayload,
    progressCallback?: StreamProgressCallback,
    signal?: AbortSignal
  ): Promise<string> {
    const controller = new AbortController();
    const combinedSignal = this.combineSignals([controller.signal, signal]);
    
    this.activeRequests.add(controller);
    
    // Set up timeout
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, this.timeout);
    
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: combinedSignal
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        throw new OllamaConnectionError(
          `Ollama API error: ${response.status} ${response.statusText}`
        );
      }
      
      // Handle streaming response if enabled
      if (payload.stream && response.body) {
        return await this.processStreamingResponse(response.body, progressCallback);
      } else {
        // Handle non-streaming response
        const data = await response.json();
        const result = data.response || data.message?.content || '';
        progressCallback?.onComplete(result);
        return result;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new OllamaTimeoutError('Request timed out or was cancelled');
      }
      throw new OllamaConnectionError('Network error', error as Error);
    } finally {
      clearTimeout(timeoutId);
      this.activeRequests.delete(controller);
    }
  }

  /**
   * Process streaming response using ReadableStream
   */
  private async processStreamingResponse(
    body: ReadableStream<Uint8Array>,
    progressCallback?: StreamProgressCallback
  ): Promise<string> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';
    let buffer = '';
    
    try {
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;
        
        // Decode chunk and add to buffer
        buffer += decoder.decode(value, { stream: true });
        
        // Process complete JSON lines
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line in buffer
        
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          
          try {
            const chunk = JSON.parse(trimmed);
            
            // Validate chunk format
            if (!contractValidator.validateOllamaChunk(chunk)) {
              const errors = contractValidator.getLastErrors('ollama-chunk');
              console.warn('Invalid stream chunk received:', errors);
              continue;
            }
            
            // Handle error in chunk
            if (chunk.error) {
              throw new OllamaConnectionError(`Ollama error: ${chunk.error}`);
            }
            
            // Accumulate response
            fullResponse += chunk.response;
            
            // Call progress callback
            progressCallback?.onChunk(chunk);
            
            // Check if done
            if (chunk.done) {
              progressCallback?.onComplete(fullResponse);
              return fullResponse;
            }
          } catch (parseError) {
            console.warn('Failed to parse stream chunk:', trimmed, parseError);
            // Continue processing other chunks
          }
        }
      }
      
      progressCallback?.onComplete(fullResponse);
      return fullResponse;
    } catch (error) {
      progressCallback?.onError(error as Error);
      throw error;
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Combine multiple AbortSignals into one
   */
  private combineSignals(signals: (AbortSignal | undefined)[]): AbortSignal {
    const validSignals = signals.filter((s): s is AbortSignal => s !== undefined);
    
    if (validSignals.length === 0) {
      return new AbortController().signal;
    }
    
    if (validSignals.length === 1) {
      return validSignals[0];
    }
    
    const controller = new AbortController();
    
    const abort = () => controller.abort();
    
    for (const signal of validSignals) {
      if (signal.aborted) {
        controller.abort();
        break;
      }
      signal.addEventListener('abort', abort);
    }
    
    // Clean up listeners when done
    const cleanup = () => {
      for (const signal of validSignals) {
        signal.removeEventListener('abort', abort);
      }
    };
    
    controller.signal.addEventListener('abort', cleanup);
    
    return controller.signal;
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Export singleton instance with default configuration
export const ollamaClient = new OllamaClient();