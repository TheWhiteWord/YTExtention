/**
 * Task 2 Tests: Extension Messaging Infrastructure
 * Test message routing, validation, and error handling
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ExtensionMessageRouter, MessageBuilder, MessageError, sendWithRetry } from '@backend/lib/messaging';

// Mock Chrome APIs
const mockChrome = {
  runtime: {
    onMessage: {
      addListener: vi.fn(),
      removeListener: vi.fn()
    },
    sendMessage: vi.fn(),
  },
  tabs: {
    query: vi.fn(),
    sendMessage: vi.fn()
  }
};

// @ts-ignore
global.chrome = mockChrome;

describe('Extension Messaging Infrastructure', () => {
  let router: ExtensionMessageRouter;

  beforeEach(() => {
    router = new ExtensionMessageRouter();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('ExtensionMessageRouter', () => {
    it('should register message handlers', () => {
      const handler = vi.fn();
      router.register('popup.capture.request', handler);
      
      expect(mockChrome.runtime.onMessage.addListener).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should validate incoming messages', async () => {
      const handler = vi.fn();
      router.register('popup.capture.request', handler);

      // Get the registered listener
      const listener = mockChrome.runtime.onMessage.addListener.mock.calls[0][0];
      const sendResponse = vi.fn();

      // Test with invalid message
      const result = listener({ invalid: 'message' }, {}, sendResponse);
      
      expect(result).toBe(true);
      expect(sendResponse).toHaveBeenCalledWith({ error: 'Invalid message format' });
      expect(handler).not.toHaveBeenCalled();
    });

    it('should route valid messages to correct handlers', async () => {
      const handler = vi.fn();
      router.register('popup.capture.request', handler);

      const listener = mockChrome.runtime.onMessage.addListener.mock.calls[0][0];
      const sendResponse = vi.fn();

      const validMessage = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later']
      });

      listener(validMessage, {}, sendResponse);
      
      expect(handler).toHaveBeenCalledWith(validMessage, {}, sendResponse);
    });

    it('should handle async handlers properly', async () => {
      const handler = vi.fn().mockResolvedValue({ success: true });
      router.register('popup.capture.request', handler);

      const listener = mockChrome.runtime.onMessage.addListener.mock.calls[0][0];
      const sendResponse = vi.fn();

      const validMessage = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later']
      });

      const result = listener(validMessage, {}, sendResponse);
      expect(result).toBe(true);

      // Wait for async handler
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });

    it('should handle handler errors gracefully', async () => {
      const handler = vi.fn().mockRejectedValue(new Error('Handler failed'));
      router.register('popup.capture.request', handler);

      const listener = mockChrome.runtime.onMessage.addListener.mock.calls[0][0];
      const sendResponse = vi.fn();

      const validMessage = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later']
      });

      const result = listener(validMessage, {}, sendResponse);
      expect(result).toBe(true);

      // Wait for async handler
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(sendResponse).toHaveBeenCalledWith({ error: 'Handler failed' });
    });
  });

  describe('Message Sending', () => {
    it('should send messages to background script', async () => {
      mockChrome.runtime.sendMessage.mockResolvedValue({ success: true });

      const message = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later']
      });

      const result = await router.sendMessage(message);

      expect(mockChrome.runtime.sendMessage).toHaveBeenCalledWith(message);
      expect(result).toEqual({ success: true });
    });

    it('should send messages to specific tabs', async () => {
      mockChrome.tabs.sendMessage.mockResolvedValue({ received: true });

      const message = MessageBuilder.watchStatusReport({
        youtubeId: 'test123',
        watchPercent: 45.5,
        status: 'in-progress',
        videoDurationSeconds: 200,
        lastUpdatedAt: '2025-10-08T12:00:00.000Z'
      });

      const result = await router.sendMessage(message, 123);

      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(123, message);
      expect(result).toEqual({ received: true });
    });

    it('should broadcast to matching tabs', async () => {
      mockChrome.tabs.query.mockResolvedValue([
        { id: 1, url: 'https://www.youtube.com/watch?v=abc' },
        { id: 2, url: 'https://www.youtube.com/watch?v=def' }
      ]);
      mockChrome.tabs.sendMessage.mockResolvedValue({ received: true });

      const message = MessageBuilder.insightProgress({
        videoEntryId: 'video-123',
        stage: 'completed',
        updatedAt: '2025-10-08T12:00:00.000Z'
      });

      await router.broadcastToTabs(message, 'https://www.youtube.com/*');

      expect(mockChrome.tabs.query).toHaveBeenCalledWith({ url: 'https://www.youtube.com/*' });
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledTimes(2);
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(1, message);
      expect(mockChrome.tabs.sendMessage).toHaveBeenCalledWith(2, message);
    });
  });

  describe('MessageBuilder', () => {
    it('should create valid capture request messages', () => {
      const message = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later'],
        notes: 'Test video',
        tags: ['test']
      });

      expect(message.kind).toBe('popup.capture.request');
      if (message.kind === 'popup.capture.request') {
        expect(message.payload.youtubeId).toBe('test123');
        expect(message.payload.collections).toEqual(['watch-later']);
        expect(message.payload.notes).toBe('Test video');
        expect(message.payload.tags).toEqual(['test']);
      }
    });

    it('should create valid capture success messages', () => {
      const message = MessageBuilder.captureSuccess({
        videoEntryId: 'entry-123',
        youtubeId: 'test123',
        createdAt: '2025-10-08T12:00:00.000Z',
        alreadyExisted: false
      });

      expect(message.kind).toBe('background.capture.success');
      if (message.kind === 'background.capture.success') {
        expect(message.payload.videoEntryId).toBe('entry-123');
        expect(message.payload.alreadyExisted).toBe(false);
      }
    });

    it('should create valid insight progress messages', () => {
      const message = MessageBuilder.insightProgress({
        videoEntryId: 'entry-123',
        stage: 'generating',
        detail: 'Processing video metadata',
        updatedAt: '2025-10-08T12:00:00.000Z'
      });

      expect(message.kind).toBe('background.insight.progress');
      if (message.kind === 'background.insight.progress') {
        expect(message.payload.stage).toBe('generating');
        expect(message.payload.detail).toBe('Processing video metadata');
      }
    });
  });

  describe('Error Handling', () => {
    it('should create MessageError instances', () => {
      const error = new MessageError('TEST_CODE', 'Test error', { context: 'test' });
      
      expect(error.name).toBe('MessageError');
      expect(error.code).toBe('TEST_CODE');
      expect(error.message).toBe('Test error');
      expect(error.context).toEqual({ context: 'test' });
    });
  });

  describe('Retry Logic', () => {
    it('should retry failed messages with exponential backoff', async () => {
      const message = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later']
      });

      // Mock first two calls to fail, third to succeed
      mockChrome.runtime.sendMessage
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({ success: true });

      const result = await sendWithRetry(message, 2, 10); // Reduced delay for testing

      expect(mockChrome.runtime.sendMessage).toHaveBeenCalledTimes(3);
      expect(result).toEqual({ success: true });
    });

    it('should throw after max retries exceeded', async () => {
      const message = MessageBuilder.captureRequest({
        youtubeId: 'test123',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123',
        collectedAt: '2025-10-08T12:00:00.000Z',
        collections: ['watch-later']
      });

      mockChrome.runtime.sendMessage.mockRejectedValue(new Error('Persistent error'));

      await expect(sendWithRetry(message, 2, 10)).rejects.toThrow(MessageError);
      await expect(sendWithRetry(message, 2, 10)).rejects.toThrow('SEND_RETRY_FAILED');
    });
  });

  describe('Context Detection', () => {
    it('should detect background context', () => {
      // Mock background script environment
      Object.defineProperty(global, 'chrome', {
        value: {
          ...mockChrome,
          tabs: {
            query: vi.fn()
          }
        },
        writable: true
      });

      const context = router.getContext();
      expect(context).toBe('background');
    });

    it('should detect popup context', () => {
      // Mock popup environment
      Object.defineProperty(global, 'chrome', {
        value: {
          runtime: mockChrome.runtime,
          tabs: undefined
        },
        writable: true
      });
      
      Object.defineProperty(global, 'window', {
        value: {
          location: {
            protocol: 'chrome-extension:'
          }
        },
        writable: true
      });

      const context = router.getContext();
      expect(context).toBe('popup');
    });

    it('should default to content script context', () => {
      // Mock content script environment (no chrome.tabs, no chrome-extension protocol)
      Object.defineProperty(global, 'chrome', {
        value: {
          runtime: mockChrome.runtime
        },
        writable: true
      });

      // Mock window object to not have chrome-extension protocol
      Object.defineProperty(global, 'window', {
        value: {
          location: {
            protocol: 'https:'
          }
        },
        writable: true
      });

      const context = router.getContext();
      expect(context).toBe('content');
    });
  });
});