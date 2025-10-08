/**
 * Task 2: Extension Messaging Infrastructure - Backend
 * Runtime message passing between popup, background, content scripts
 */
import { contractValidator } from './validation';
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages';

/**
 * Message handler function type for different extension contexts
 */
type MessageHandler<T = any> = (
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: T) => void
) => boolean | Promise<T> | void;

/**
 * Message routing configuration
 */
interface MessageRoute {
  kind: string;
  handler: MessageHandler;
  context: 'background' | 'popup' | 'content' | 'any';
}

/**
 * Central message router for extension communication
 */
export class ExtensionMessageRouter {
  private routes: Map<string, MessageRoute> = new Map();
  private isListening = false;

  /**
   * Register a message handler for a specific message kind
   */
  register(kind: string, handler: MessageHandler, context: MessageRoute['context'] = 'any'): void {
    this.routes.set(kind, { kind, handler, context });
    
    if (!this.isListening) {
      this.startListening();
    }
  }

  /**
   * Start listening for messages
   */
  private startListening(): void {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      return this.handleMessage(message, sender, sendResponse);
    });
    this.isListening = true;
  }

  /**
   * Handle incoming message with validation and routing
   */
  private handleMessage(
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: any) => void
  ): boolean {
    // Validate message structure
    if (!contractValidator.validateMessage(message)) {
      console.error('Invalid message received:', message);
      sendResponse({ error: 'Invalid message format' });
      return true; // Keep channel open for async response
    }

    const typedMessage = message as ExtensionMessage;
    const route = this.routes.get(typedMessage.kind);

    if (!route) {
      console.warn(`No handler registered for message kind: ${typedMessage.kind}`);
      sendResponse({ error: `Unknown message kind: ${typedMessage.kind}` });
      return true;
    }

    try {
      const result = route.handler(typedMessage, sender, sendResponse);
      
      // Handle async responses
      if (result instanceof Promise) {
        result
          .then(response => sendResponse(response))
          .catch(error => {
            console.error(`Error handling message ${typedMessage.kind}:`, error);
            sendResponse({ error: error.message });
          });
        return true; // Keep channel open
      }

      // Handle sync responses
      return result === true;
    } catch (error) {
      console.error(`Error handling message ${typedMessage.kind}:`, error);
      sendResponse({ error: (error as Error).message });
      return true;
    }
  }

  /**
   * Send a message to a specific target
   */
  async sendMessage<TResponse = any>(
    message: ExtensionMessage,
    tabId?: number
  ): Promise<TResponse> {
    // Validate outgoing message
    if (!contractValidator.validateMessage(message)) {
      throw new Error('Invalid message format');
    }

    try {
      if (tabId) {
        // Send to specific tab (content script)
        return await chrome.tabs.sendMessage(tabId, message);
      } else {
        // Send to background script or popup
        return await chrome.runtime.sendMessage(message);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      throw error;
    }
  }

  /**
   * Broadcast message to all tabs matching URL pattern
   */
  async broadcastToTabs(
    message: ExtensionMessage,
    urlPattern: string = '*://*/*'
  ): Promise<void> {
    const tabs = await chrome.tabs.query({ url: urlPattern });
    
    const promises = tabs.map(tab => {
      if (tab.id) {
        return this.sendMessage(message, tab.id).catch(error => {
          console.warn(`Failed to send to tab ${tab.id}:`, error);
        });
      }
    });

    await Promise.allSettled(promises);
  }

  /**
   * Get current context (background, popup, content)
   */
  getContext(): 'background' | 'popup' | 'content' {
    try {
      // Check for background context first (has chrome.tabs)
      if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.query === 'function') {
        return 'background';
      }
      
      // Check for popup context (has chrome.runtime but not chrome.tabs, and chrome-extension protocol)
      if (typeof chrome !== 'undefined' && chrome.runtime && 
          (!chrome.tabs || typeof chrome.tabs.query !== 'function') &&
          typeof window !== 'undefined' && window.location && 
          window.location.protocol === 'chrome-extension:') {
        return 'popup';
      }
      
      // Default to content script context
      return 'content';
    } catch {
      return 'content';
    }
  }
}

/**
 * Singleton message router instance
 */
export const messageRouter = new ExtensionMessageRouter();

/**
 * Convenience functions for common message patterns
 */

/**
 * Send a request and wait for response (popup → background)
 */
export async function sendRequest<TResponse = any>(
  message: ExtensionMessage
): Promise<TResponse> {
  return messageRouter.sendMessage<TResponse>(message);
}

/**
 * Send a notification (background → popup/content)
 */
export async function sendNotification(
  message: ExtensionMessage,
  tabId?: number
): Promise<void> {
  try {
    await messageRouter.sendMessage(message, tabId);
  } catch (error) {
    console.warn('Notification delivery failed:', error);
  }
}

/**
 * Register a request handler (background context)
 */
export function onRequest<TRequest extends ExtensionMessage, TResponse = any>(
  messageKind: TRequest['kind'],
  handler: (payload: TRequest['payload'], sender: chrome.runtime.MessageSender) => Promise<TResponse> | TResponse
): void {
  messageRouter.register(messageKind, async (message, sender, sendResponse) => {
    try {
      const response = await handler((message as TRequest).payload, sender);
      sendResponse(response);
    } catch (error) {
      console.error(`Request handler error for ${messageKind}:`, error);
      sendResponse({ error: (error as Error).message });
    }
    return true;
  });
}

/**
 * Register a notification handler (popup/content context)
 */
export function onNotification<TNotification extends ExtensionMessage>(
  messageKind: TNotification['kind'],
  handler: (payload: TNotification['payload'], sender: chrome.runtime.MessageSender) => void
): void {
  messageRouter.register(messageKind, (message, sender) => {
    handler((message as TNotification).payload, sender);
  });
}

/**
 * Type-safe message builders for common patterns
 */
export const MessageBuilder = {
  /**
   * Capture request from popup to background
   */
  captureRequest: (payload: {
    youtubeId: string;
    canonicalUrl: string;
    collectedAt: string;
    collections: string[];
    notes?: string;
    tags?: string[];
  }): ExtensionMessage => ({
    kind: 'popup.capture.request',
    payload
  }),

  /**
   * Capture success from background to popup
   */
  captureSuccess: (payload: {
    videoEntryId: string;
    youtubeId: string;
    createdAt: string;
    alreadyExisted: boolean;
  }): ExtensionMessage => ({
    kind: 'background.capture.success',
    payload
  }),

  /**
   * Capture error from background to popup
   */
  captureError: (payload: {
    youtubeId: string;
    reason: 'invalid-url' | 'storage-failure' | 'already-saving' | 'unknown';
    message: string;
  }): ExtensionMessage => ({
    kind: 'background.capture.error',
    payload
  }),

  /**
   * Insight progress from background to popup
   */
  insightProgress: (payload: {
    videoEntryId: string;
    stage: 'queued' | 'generating' | 'streaming' | 'completed' | 'failed';
    detail?: string;
    updatedAt: string;
  }): ExtensionMessage => ({
    kind: 'background.insight.progress',
    payload
  }),

  /**
   * Insight refresh request from popup to background
   */
  insightRefresh: (payload: {
    videoEntryId: string;
    youtubeId: string;
    trigger: 'manual';
    requestedAt: string;
  }): ExtensionMessage => ({
    kind: 'popup.insight.refresh',
    payload
  }),

  /**
   * Watch status report from content to background
   */
  watchStatusReport: (payload: {
    youtubeId: string;
    watchPercent: number;
    status: 'unwatched' | 'in-progress' | 'watched';
    videoDurationSeconds: number;
    lastUpdatedAt: string;
  }): ExtensionMessage => ({
    kind: 'content.watch-status',
    payload
  })
};

/**
 * Error handling utilities
 */
export class MessageError extends Error {
  constructor(
    public code: string,
    message: string,
    public context?: any
  ) {
    super(message);
    this.name = 'MessageError';
  }
}

/**
 * Retry message sending with exponential backoff
 */
export async function sendWithRetry<TResponse>(
  message: ExtensionMessage,
  maxRetries = 3,
  baseDelay = 1000,
  tabId?: number
): Promise<TResponse> {
  let lastError: Error = new Error('No attempts made');

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await messageRouter.sendMessage<TResponse>(message, tabId);
    } catch (error) {
      lastError = error as Error;
      
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw new MessageError(
    'SEND_RETRY_FAILED',
    `SEND_RETRY_FAILED: Failed to send message after ${maxRetries + 1} attempts: ${lastError.message}`,
    { message, attempts: maxRetries + 1 }
  );
}