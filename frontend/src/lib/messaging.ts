/**
 * Task 2: Extension Messaging Infrastructure - Frontend
 * Popup and options page messaging utilities
 */
import React from 'react';
import type { ExtensionMessage } from '@contracts/messages';

/**
 * Frontend message service for popup and options pages
 */
export class FrontendMessaging {
  /**
   * Send a message to the background script and wait for response
   */
  async sendToBackground<TResponse = any>(message: ExtensionMessage): Promise<TResponse> {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      console.error('Failed to send message to background:', error);
      throw new MessageError('BACKGROUND_SEND_FAILED', (error as Error).message);
    }
  }

  /**
   * Send a message to the active tab (content script)
   */
  async sendToActiveTab<TResponse = any>(message: ExtensionMessage): Promise<TResponse> {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!activeTab?.id) {
      throw new MessageError('NO_ACTIVE_TAB', 'No active tab found');
    }

    try {
      return await chrome.tabs.sendMessage(activeTab.id, message);
    } catch (error) {
      console.error('Failed to send message to active tab:', error);
      throw new MessageError('TAB_SEND_FAILED', (error as Error).message);
    }
  }

  /**
   * Listen for messages from background script
   */
  onMessage<TMessage extends ExtensionMessage>(
    messageKind: TMessage['kind'],
    handler: (payload: TMessage['payload']) => void
  ): () => void {
    const listener = (message: ExtensionMessage) => {
      if (message.kind === messageKind) {
        handler((message as TMessage).payload);
      }
    };

    chrome.runtime.onMessage.addListener(listener);

    // Return cleanup function
    return () => {
      chrome.runtime.onMessage.removeListener(listener);
    };
  }

  /**
   * Get current tab information
   */
  async getCurrentTab(): Promise<chrome.tabs.Tab | null> {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return activeTab || null;
    } catch (error) {
      console.error('Failed to get current tab:', error);
      return null;
    }
  }

  /**
   * Check if current tab is a YouTube page
   */
  async isYouTubePage(): Promise<boolean> {
    try {
      const tab = await this.getCurrentTab();
      console.log('Checking YouTube page for URL:', tab?.url);
      
      if (!tab?.url) return false;
      
      // Check for various YouTube URL patterns
      const youtubePatterns = [
        /youtube\.com\/watch\?.*v=/,
        /youtu\.be\//,
        /youtube\.com\/embed\//,
        /m\.youtube\.com\/watch\?.*v=/
      ];
      
      return youtubePatterns.some(pattern => pattern.test(tab.url!));
    } catch (error) {
      console.error('Error checking YouTube page:', error);
      return false;
    }
  }

  /**
   * Extract YouTube video ID from current tab
   */
  async getYouTubeVideoId(): Promise<string | null> {
    try {
      const tab = await this.getCurrentTab();
      if (!tab?.url) return null;

      console.log('Extracting video ID from URL:', tab.url);

      // Try different YouTube URL patterns
      const patterns = [
        /[?&]v=([^&]+)/,           // youtube.com/watch?v=ID
        /youtu\.be\/([^?&]+)/,     // youtu.be/ID
        /embed\/([^?&]+)/,         // youtube.com/embed/ID
      ];

      for (const pattern of patterns) {
        const match = tab.url.match(pattern);
        if (match) {
          console.log('Found video ID:', match[1]);
          return match[1];
        }
      }

      return null;
    } catch (error) {
      console.error('Error extracting video ID:', error);
      return null;
    }
  }
}

/**
 * Singleton frontend messaging instance
 */
export const frontendMessaging = new FrontendMessaging();

/**
 * React hook for messaging with automatic cleanup
 */
export function useExtensionMessaging() {
  const [isConnected, setIsConnected] = React.useState(true);
  const listenersRef = React.useRef<Array<() => void>>([]);

  React.useEffect(() => {
    // Test connection to background script
    const testConnection = async () => {
      try {
        await frontendMessaging.sendToBackground({
          kind: 'popup.capture.request',
          payload: {
            youtubeId: 'test',
            canonicalUrl: 'test',
            collectedAt: new Date().toISOString(),
            collections: []
          }
        });
      } catch (error) {
        setIsConnected(false);
      }
    };

    testConnection();

    // Cleanup listeners on unmount
    return () => {
      listenersRef.current.forEach(cleanup => cleanup());
      listenersRef.current = [];
    };
  }, []);

  const sendToBackground = React.useCallback(
    async <TResponse = any>(message: ExtensionMessage): Promise<TResponse> => {
      return frontendMessaging.sendToBackground<TResponse>(message);
    },
    []
  );

  const sendToActiveTab = React.useCallback(
    async <TResponse = any>(message: ExtensionMessage): Promise<TResponse> => {
      return frontendMessaging.sendToActiveTab<TResponse>(message);
    },
    []
  );

  const onMessage = React.useCallback(
    <TMessage extends ExtensionMessage>(
      messageKind: TMessage['kind'],
      handler: (payload: TMessage['payload']) => void
    ): void => {
      const cleanup = frontendMessaging.onMessage(messageKind, handler);
      listenersRef.current.push(cleanup);
    },
    []
  );

  const getCurrentTab = React.useCallback(
    async (): Promise<chrome.tabs.Tab | null> => {
      return frontendMessaging.getCurrentTab();
    },
    []
  );

  const isYouTubePage = React.useCallback(
    async (): Promise<boolean> => {
      return frontendMessaging.isYouTubePage();
    },
    []
  );

  const getYouTubeVideoId = React.useCallback(
    async (): Promise<string | null> => {
      return frontendMessaging.getYouTubeVideoId();
    },
    []
  );

  return {
    isConnected,
    sendToBackground,
    sendToActiveTab,
    onMessage,
    getCurrentTab,
    isYouTubePage,
    getYouTubeVideoId
  };
}

/**
 * Message builders for frontend contexts
 */
export const FrontendMessages = {
  /**
   * Request to capture current video
   */
  captureVideo: (collections: string[], notes?: string, tags?: string[]) => ({
    kind: 'popup.capture.request' as const,
    payload: {
      youtubeId: '', // Will be filled by background
      canonicalUrl: '', // Will be filled by background
      collectedAt: new Date().toISOString(),
      collections,
      notes,
      tags
    }
  }),

  /**
   * Request to refresh insights
   */
  refreshInsights: (videoEntryId: string, youtubeId: string) => ({
    kind: 'popup.insight.refresh' as const,
    payload: {
      videoEntryId,
      youtubeId,
      trigger: 'manual' as const,
      requestedAt: new Date().toISOString()
    }
  }),

  /**
   * Request manual sync
   */
  manualSync: () => ({
    kind: 'popup.sync.request' as const,
    payload: {
      mode: 'manual-now' as const
    }
  }),

  /**
   * Update sync schedule
   */
  updateSyncSchedule: (cadence: 'daily' | 'weekly', nextRunAt: string) => ({
    kind: 'popup.sync.request' as const,
    payload: {
      mode: 'schedule-update' as const,
      schedule: { cadence, nextRunAt }
    }
  })
};

/**
 * Custom error class for messaging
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
 * Loading state management for async operations
 */
export function useAsyncMessage<TResponse = any>() {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [data, setData] = React.useState<TResponse | null>(null);

  const execute = React.useCallback(async (
    messageFn: () => Promise<TResponse>
  ): Promise<TResponse | null> => {
    setLoading(true);
    setError(null);

    try {
      const result = await messageFn();
      setData(result);
      return result;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMsg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = React.useCallback(() => {
    setLoading(false);
    setError(null);
    setData(null);
  }, []);

  return { loading, error, data, execute, reset };
}

/**
 * Message validation helpers for frontend
 */
export function validateMessageResponse<T>(response: any): response is T {
  return response && typeof response === 'object' && !response.error;
}

export function isMessageError(response: any): response is { error: string } {
  return response && typeof response === 'object' && response.error;
}

/**
 * Utility for handling message responses with error states
 */
export async function handleMessageResponse<T>(
  messagePromise: Promise<T | { error: string }>
): Promise<T> {
  const response = await messagePromise;
  
  if (isMessageError(response)) {
    throw new MessageError('RESPONSE_ERROR', response.error);
  }
  
  return response as T;
}

// Note: React hooks will be available when React is imported in components that use this module