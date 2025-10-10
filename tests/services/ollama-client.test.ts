/**
 * Test suite for Task 5: Ollama HTTP Client
 * Comprehensive tests for streaming, error handling, and request cancellation
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { 
  OllamaClient, 
  OllamaConnectionError,
  OllamaValidationError,
  type StreamProgressCallback
} from '../../backend/src/services/ollama-client.js';
import type {
  OllamaGenerateRequestPayload,
  OllamaChatRequestPayload
} from '../../specs/001-working-youtube-chrome/contracts/ollama.js';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Mock contractValidator
vi.mock('../../backend/src/lib/validation.js', () => ({
  contractValidator: {
    validateOllamaGenerate: vi.fn(),
    validateOllamaChat: vi.fn(),
    validateOllamaChunk: vi.fn(),
    getLastErrors: vi.fn()
  }
}));

import { contractValidator } from '../../backend/src/lib/validation.js';

describe('OllamaClient', () => {
  let client: OllamaClient;
  
  beforeEach(() => {
    client = new OllamaClient({
      baseUrl: 'http://localhost:11434',
      timeout: 5000,
      maxRetries: 2,
      retryDelayMs: 100
    });
    
    vi.clearAllMocks();
    
    // Default validation mocks
    vi.mocked(contractValidator.validateOllamaGenerate).mockReturnValue(true);
    vi.mocked(contractValidator.validateOllamaChat).mockReturnValue(true);
    vi.mocked(contractValidator.validateOllamaChunk).mockReturnValue(true);
    vi.mocked(contractValidator.getLastErrors).mockReturnValue([]);
  });

  afterEach(() => {
    client.cancelAllRequests();
    vi.clearAllTimers();
  });

  describe('constructor and configuration', () => {
    it('should use default configuration when no options provided', () => {
      const defaultClient = new OllamaClient();
      expect(defaultClient).toBeDefined();
    });

    it('should accept custom configuration options', () => {
      const customClient = new OllamaClient({
        baseUrl: 'http://custom:8080',
        timeout: 10000,
        maxRetries: 5,
        retryDelayMs: 500
      });
      expect(customClient).toBeDefined();
    });
  });

  describe('generate method', () => {
    const validGeneratePayload: OllamaGenerateRequestPayload = {
      model: 'llama2',
      prompt: 'Hello, world!',
      stream: false,
      metadata: {
        videoEntryId: 'entry-123',
        youtubeId: 'abc123',
        insightDepth: 'standard',
        requestedAt: new Date().toISOString()
      }
    };

    it('should validate request payload before sending', async () => {
      vi.mocked(contractValidator.validateOllamaGenerate).mockReturnValue(false);
      vi.mocked(contractValidator.getLastErrors).mockReturnValue(['Invalid payload']);

      await expect(client.generate(validGeneratePayload)).rejects.toThrow(OllamaValidationError);
      expect(contractValidator.validateOllamaGenerate).toHaveBeenCalledWith(validGeneratePayload);
    });

    it('should make successful non-streaming request', async () => {
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({ response: 'Generated text' })
      };
      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await client.generate(validGeneratePayload);
      
      expect(result).toBe('Generated text');
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:11434/api/generate',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(validGeneratePayload)
        })
      );
    });

    it('should handle streaming response', async () => {
      const streamPayload = { ...validGeneratePayload, stream: true };
      
      const chunks = [
        { model: 'llama2', created_at: new Date().toISOString(), response: 'Hello', done: false },
        { model: 'llama2', created_at: new Date().toISOString(), response: ' world', done: false },
        { model: 'llama2', created_at: new Date().toISOString(), response: '!', done: true }
      ];

      const mockStream = new ReadableStream({
        start(controller) {
          chunks.forEach(chunk => {
            controller.enqueue(new TextEncoder().encode(JSON.stringify(chunk) + '\n'));
          });
          controller.close();
        }
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        body: mockStream
      });

      const progressCallback: StreamProgressCallback = {
        onChunk: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn()
      };

      const result = await client.generate(streamPayload, progressCallback);
      
      expect(result).toBe('Hello world!');
      expect(progressCallback.onChunk).toHaveBeenCalledTimes(3);
      expect(progressCallback.onComplete).toHaveBeenCalledWith('Hello world!');
    });

    it('should handle network errors with retries', async () => {
      mockFetch
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ response: 'Success after retries' })
        });

      const result = await client.generate(validGeneratePayload);
      
      expect(result).toBe('Success after retries');
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should throw OllamaConnectionError after max retries', async () => {
      mockFetch.mockRejectedValue(new Error('Persistent network error'));

      await expect(client.generate(validGeneratePayload)).rejects.toThrow(OllamaConnectionError);
      expect(mockFetch).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
    });

    it('should handle HTTP error responses', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error'
      });

      await expect(client.generate(validGeneratePayload)).rejects.toThrow(OllamaConnectionError);
    });
  });

  describe('chat method', () => {
    const validChatPayload: OllamaChatRequestPayload = {
      model: 'llama2',
      messages: [
        { role: 'user', content: 'Hello!' }
      ],
      stream: false,
      metadata: {
        videoEntryId: 'entry-123',
        youtubeId: 'abc123',
        insightDepth: 'standard',
        requestedAt: new Date().toISOString()
      }
    };

    it('should validate chat payload before sending', async () => {
      vi.mocked(contractValidator.validateOllamaChat).mockReturnValue(false);
      vi.mocked(contractValidator.getLastErrors).mockReturnValue(['Invalid chat payload']);

      await expect(client.chat(validChatPayload)).rejects.toThrow(OllamaValidationError);
      expect(contractValidator.validateOllamaChat).toHaveBeenCalledWith(validChatPayload);
    });

    it('should make successful chat request', async () => {
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({ 
          message: { content: 'Chat response' }
        })
      };
      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await client.chat(validChatPayload);
      
      expect(result).toBe('Chat response');
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:11434/api/chat',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(validChatPayload)
        })
      );
    });
  });

  describe('ping method', () => {
    it('should return true when server is available', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true });

      const result = await client.ping();
      
      expect(result).toBe(true);
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:11434/api/tags',
        expect.objectContaining({
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        })
      );
    });

    it('should return false when server is not available', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Connection failed'));

      const result = await client.ping();
      
      expect(result).toBe(false);
    });

    it('should return false for non-OK response', async () => {
      mockFetch.mockResolvedValueOnce({ ok: false });

      const result = await client.ping();
      
      expect(result).toBe(false);
    });
  });

  describe('getModels method', () => {
    it('should return list of available models', async () => {
      const mockModels = {
        models: [
          { name: 'llama2' },
          { name: 'codellama' },
          { name: 'mistral' }
        ]
      };
      
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockModels)
      });

      const result = await client.getModels();
      
      expect(result).toEqual(['llama2', 'codellama', 'mistral']);
    });

    it('should handle empty models response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({})
      });

      const result = await client.getModels();
      
      expect(result).toEqual([]);
    });

    it('should throw error for failed request', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found'
      });

      await expect(client.getModels()).rejects.toThrow(OllamaConnectionError);
    });
  });

  describe('request cancellation', () => {
    it('should cancel request when AbortSignal is triggered', async () => {
      const controller = new AbortController();
      controller.abort(); // Pre-abort the signal
      
      mockFetch.mockImplementationOnce(() => {
        return new Promise((_, reject) => {
          setTimeout(() => {
            const error = new Error('Request cancelled');
            error.name = 'AbortError';
            reject(error);
          }, 100);
        });
      });

      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      await expect(client.generate(payload, undefined, controller.signal))
        .rejects.toThrow(); // Will throw immediately with aborted signal
    });

    it('should cancel all active requests', async () => {
      // Start multiple requests
      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      mockFetch.mockImplementation(() => {
        return new Promise((_, reject) => {
          setTimeout(() => {
            const error = new Error('Request cancelled');
            error.name = 'AbortError';
            reject(error);
          }, 1000);
        });
      });

      const promises = [
        client.generate(payload),
        client.generate(payload),
        client.generate(payload)
      ];

      // Cancel all requests
      client.cancelAllRequests();

      // All should be rejected
      const results = await Promise.allSettled(promises);
      results.forEach(result => {
        expect(result.status).toBe('rejected');
      });
    });
  });

  describe('timeout handling', () => {
    it('should timeout long-running requests', async () => {
      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      // Use a faster timeout for testing
      const fastClient = new OllamaClient({ timeout: 100, maxRetries: 1 });
      
      mockFetch.mockImplementation(() => {
        return new Promise(() => {
          // Never resolves - simulates hanging request
        });
      });

      await expect(fastClient.generate(payload)).rejects.toThrow();
    }, 10000); // 10 second test timeout
  });

  describe('streaming error handling', () => {
    it('should handle stream chunks with errors', async () => {
      const errorChunk = { 
        model: 'llama2', 
        created_at: new Date().toISOString(), 
        response: '', 
        done: false,
        error: 'Model not found'
      };

      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(JSON.stringify(errorChunk) + '\n'));
          controller.close();
        }
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        body: mockStream
      });

      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        stream: true,
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      // Stream errors should be thrown during processing
      await expect(client.generate(payload)).rejects.toThrow('Model not found');
    });

    it('should handle malformed JSON in stream', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('invalid json\n'));
          controller.enqueue(new TextEncoder().encode(JSON.stringify({
            model: 'llama2',
            created_at: new Date().toISOString(),
            response: 'valid response',
            done: true
          }) + '\n'));
          controller.close();
        }
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        body: mockStream
      });

      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        stream: true,
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      // Should still succeed by skipping malformed chunks
      const result = await client.generate(payload);
      expect(result).toBe('valid response');
    });

    it('should call error callback on stream processing failure', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.error(new Error('Stream processing failed'));
        }
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        body: mockStream
      });

      const progressCallback: StreamProgressCallback = {
        onChunk: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn()
      };

      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        stream: true,
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      await expect(client.generate(payload, progressCallback)).rejects.toThrow();
      expect(progressCallback.onError).toHaveBeenCalled();
    }, 10000); // 10 second test timeout
  });

  describe('validation error handling', () => {
    it('should not retry on validation errors', async () => {
      vi.mocked(contractValidator.validateOllamaGenerate).mockReturnValue(false);
      vi.mocked(contractValidator.getLastErrors).mockReturnValue(['Validation failed']);

      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      await expect(client.generate(payload)).rejects.toThrow(OllamaValidationError);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should handle invalid stream chunk validation', async () => {
      vi.mocked(contractValidator.validateOllamaChunk).mockReturnValue(false);
      vi.mocked(contractValidator.getLastErrors).mockReturnValue(['Invalid chunk']);

      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(JSON.stringify({
            model: 'llama2',
            response: 'test',
            done: true
          }) + '\n'));
          controller.close();
        }
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        body: mockStream
      });

      const payload: OllamaGenerateRequestPayload = {
        model: 'llama2',
        prompt: 'Test',
        stream: true,
        metadata: {
          videoEntryId: 'entry-123',
          youtubeId: 'abc123',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      };

      // Should complete with empty response since chunk was invalid
      const result = await client.generate(payload);
      expect(result).toBe('');
    });
  });
});