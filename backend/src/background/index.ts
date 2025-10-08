/**
 * Chrome MV3 Service Worker Entry Point
 * Handles extension lifecycle, message routing, and keep-alive management
 */

import { messageRouter } from '../lib/messaging.js';
import { initializeDatabase } from '../services/database.js';
import { MessageHandlers } from './handlers.js';

console.log('🚀 YouTube Collections Extension - Service Worker Starting');

/**
 * Extension Installation Handler
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('📦 Extension installed:', details.reason);
  
  try {
    // Initialize database on installation
    await initializeDatabase();
    console.log('✅ Database initialized successfully');
    
    // Set up keep-alive alarm
    await setupKeepAlive();
    
    if (details.reason === 'install') {
      console.log('🎉 Welcome! YouTube Collections Extension is ready');
      
      // Optional: Show welcome notification
      if (chrome.notifications) {
        chrome.notifications.create({
          type: 'basic',
          iconUrl: 'icons/icon48.png',
          title: 'YouTube Collections Extension',
          message: 'Ready to help you organize your YouTube videos!'
        });
      }
    }
  } catch (error) {
    console.error('❌ Failed to initialize extension:', error);
  }
});

/**
 * Extension Startup Handler
 */
chrome.runtime.onStartup.addListener(async () => {
  console.log('🔄 Service Worker restarted');
  
  try {
    // Re-initialize database connection
    await initializeDatabase();
    
    // Restore keep-alive alarm
    await setupKeepAlive();
    
    console.log('✅ Service Worker ready');
  } catch (error) {
    console.error('❌ Failed to restart service worker:', error);
  }
});

// Message router setup is handled automatically by the ExtensionMessageRouter
// It sets up its own listener when handlers are registered

/**
 * Message Handlers Registration
 * Register all our message handlers with the router
 */
async function registerMessageHandlers() {
  const handlers = new MessageHandlers();
  
  // Video capture handlers
  messageRouter.register('popup.capture.request', handlers.handleVideoCapture.bind(handlers), 'background');
  
  // Insight handlers
  messageRouter.register('popup.insight.refresh', handlers.handleInsightRefresh.bind(handlers), 'background');
  
  // Sync handlers
  messageRouter.register('popup.sync.request', handlers.handleSyncRequest.bind(handlers), 'background');
  
  // Watch status handlers
  messageRouter.register('content.watch-status', handlers.handleWatchStatus.bind(handlers), 'background');
  
  console.log('📝 Message handlers registered');
}

/**
 * Keep-Alive System
 * Prevents service worker from being terminated using alarms
 */
async function setupKeepAlive() {
  try {
    // Create a recurring alarm to keep service worker alive
    await chrome.alarms.create('keepAlive', {
      delayInMinutes: 1,
      periodInMinutes: 1
    });
    
    console.log('⏰ Keep-alive alarm set up');
  } catch (error) {
    console.error('❌ Failed to set up keep-alive:', error);
  }
}

/**
 * Alarm Handler
 * Handles keep-alive and scheduled tasks
 */
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'keepAlive') {
    // Keep service worker alive with minimal work
    console.log('💓 Service worker heartbeat');
    
    // Optional: Perform lightweight maintenance tasks
    await performMaintenanceTasks();
  }
});

/**
 * Maintenance Tasks
 * Lightweight background tasks to keep extension healthy
 */
async function performMaintenanceTasks() {
  try {
    // Clean up old refresh ledger entries (keep last 7 days)
    const { refreshLedgerRepository } = await import('../models/index.js');
    const cleanedCount = await refreshLedgerRepository.cleanupOldEntries(7);
    
    if (cleanedCount > 0) {
      console.log(`🧹 Cleaned up ${cleanedCount} old refresh ledger entries`);
    }
  } catch (error) {
    // Don't let maintenance errors crash the service worker
    console.warn('⚠️ Maintenance task failed:', error);
  }
}

/**
 * Tab Update Handler
 * Inject content script when navigating to YouTube
 */
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // Only act when page is completely loaded
  if (changeInfo.status !== 'complete') return;
  
  // Check if it's a YouTube page
  if (!tab.url?.includes('youtube.com/watch')) return;
  
  try {
    // Inject content script for YouTube video pages
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/youtube-extractor.js']
    });
    
    console.log(`📺 Content script injected into YouTube tab: ${tabId}`);
  } catch (error) {
    // Script injection can fail for various reasons (permissions, etc.)
    console.warn(`⚠️ Failed to inject content script into tab ${tabId}:`, error);
  }
});

/**
 * Context Menu Setup (Optional)
 * Add right-click menu items for quick access
 */
chrome.runtime.onInstalled.addListener(() => {
  try {
    chrome.contextMenus.create({
      id: 'saveToCollection',
      title: 'Save to YouTube Collection',
      contexts: ['page'],
      documentUrlPatterns: ['*://www.youtube.com/watch*']
    });
    
    console.log('📋 Context menu created');
  } catch (error) {
    console.warn('⚠️ Failed to create context menu:', error);
  }
});

/**
 * Context Menu Click Handler
 */
chrome.contextMenus?.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'saveToCollection' && tab?.url) {
    try {
      // Extract YouTube ID from URL
      const youtubeId = extractYouTubeId(tab.url);
      if (youtubeId && tab.id) {
        // Send capture request to current tab
        await chrome.tabs.sendMessage(tab.id, {
          kind: 'background.capture.trigger',
          payload: { youtubeId }
        });
      }
    } catch (error) {
      console.error('❌ Context menu action failed:', error);
    }
  }
});

/**
 * Utility: Extract YouTube ID from URL
 */
function extractYouTubeId(url: string): string | null {
  const match = url.match(/[?&]v=([^&#]*)/);
  return match ? match[1] : null;
}

/**
 * Error Boundary
 * Global error handler for unhandled errors
 */
self.addEventListener('error', (event) => {
  console.error('🚨 Unhandled service worker error:', event.error);
  
  // Optional: Report errors to analytics or logging service
  // reportError(event.error);
});

self.addEventListener('unhandledrejection', (event) => {
  console.error('🚨 Unhandled promise rejection:', event.reason);
  
  // Prevent the default browser error reporting
  event.preventDefault();
});

/**
 * Initialize Service Worker
 */
async function initializeServiceWorker() {
  try {
    console.log('🔧 Initializing service worker...');
    
    // Initialize database
    await initializeDatabase();
    
    // Register message handlers
    await registerMessageHandlers();
    
    console.log('✅ Service worker initialized successfully');
  } catch (error) {
    console.error('❌ Service worker initialization failed:', error);
  }
}

// Start initialization
initializeServiceWorker();