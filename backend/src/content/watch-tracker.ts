/**
 * Watch Progress Tracker
 * Monitors video playback and updates watch status
 * Task 11: Watch Progress Tracking
 */

import { validateMessage } from '../lib/validation';
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages';

export interface WatchProgressData {
  youtubeId: string;
  watchPercent: number;
  status: 'unwatched' | 'in-progress' | 'watched';
  currentTime: number;
  duration: number;
  sessionStartTime: number;
  lastUpdateTime: number;
}

export interface WatchThresholds {
  unwatchedThreshold: number; // Below this percentage = unwatched
  inProgressThreshold: number; // Between unwatched and this = in-progress
  watchedThreshold: number; // Above this percentage = watched
}

export class WatchTracker {
  private isTracking: boolean = false;
  private videoElement: HTMLVideoElement | null = null;
  private currentVideoId: string | null = null;
  private progressData: WatchProgressData | null = null;
  private updateInterval: number | null = null;
  private sessionStartTime: number = 0;

  // Default thresholds based on research
  private thresholds: WatchThresholds = {
    unwatchedThreshold: 20, // Less than 20% = unwatched
    inProgressThreshold: 90, // 20-89% = in-progress  
    watchedThreshold: 90 // 90%+ = watched
  };

  private readonly UPDATE_INTERVAL_MS = 10000; // Update every 10 seconds
  private readonly MIN_SESSION_TIME_MS = 5000; // Minimum 5 seconds to count as viewing

  /**
   * Start tracking video progress for the current video
   */
  startTracking(youtubeId: string): void {
    if (this.isTracking && this.currentVideoId === youtubeId) {
      return; // Already tracking this video
    }

    this.stopTracking(); // Stop tracking previous video if any

    this.currentVideoId = youtubeId;
    this.sessionStartTime = Date.now();
    this.videoElement = document.querySelector('video');

    if (!this.videoElement) {
      console.warn('Video element not found, cannot track progress');
      return;
    }

    this.isTracking = true;
    this.initializeProgressData();
    this.startUpdateLoop();
    this.addVideoEventListeners();

    console.log(`Started tracking video: ${youtubeId}`);
  }

  /**
   * Stop tracking video progress
   */
  stopTracking(): void {
    if (!this.isTracking) {
      return;
    }

    this.isTracking = false;
    
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }

    this.removeVideoEventListeners();
    
    // Send final update if we have progress data
    if (this.progressData) {
      this.sendProgressUpdate();
    }

    this.cleanup();
    console.log(`Stopped tracking video: ${this.currentVideoId}`);
  }

  /**
   * Update thresholds for watch status calculation
   */
  updateThresholds(thresholds: Partial<WatchThresholds>): void {
    this.thresholds = { ...this.thresholds, ...thresholds };
  }

  /**
   * Get current progress data
   */
  getCurrentProgress(): WatchProgressData | null {
    return this.progressData;
  }

  /**
   * Force a progress update
   */
  forceUpdate(): void {
    if (this.isTracking && this.progressData) {
      this.updateProgressData();
      this.sendProgressUpdate();
    }
  }

  /**
   * Initialize progress data structure
   */
  private initializeProgressData(): void {
    if (!this.currentVideoId || !this.videoElement) {
      return;
    }

    this.progressData = {
      youtubeId: this.currentVideoId,
      watchPercent: 0,
      status: 'unwatched',
      currentTime: this.videoElement.currentTime || 0,
      duration: this.videoElement.duration || 0,
      sessionStartTime: this.sessionStartTime,
      lastUpdateTime: Date.now()
    };
  }

  /**
   * Start the periodic update loop
   */
  private startUpdateLoop(): void {
    this.updateInterval = window.setInterval(() => {
      if (this.isTracking && this.videoElement && !this.videoElement.paused) {
        this.updateProgressData();
        this.sendProgressUpdate();
      }
    }, this.UPDATE_INTERVAL_MS);
  }

  /**
   * Update progress data based on current video state
   */
  private updateProgressData(): void {
    if (!this.progressData || !this.videoElement) {
      return;
    }

    const currentTime = this.videoElement.currentTime;
    const duration = this.videoElement.duration;
    
    if (!duration || duration === 0) {
      return; // Can't calculate progress without duration
    }

    const watchPercent = Math.min(100, (currentTime / duration) * 100);
    const status = this.calculateWatchStatus(watchPercent);

    // Only update if there's meaningful progress (at least 1% change or status change)
    const percentChange = Math.abs(watchPercent - this.progressData.watchPercent);
    const statusChanged = status !== this.progressData.status;

    if (percentChange >= 1 || statusChanged) {
      this.progressData = {
        ...this.progressData,
        watchPercent: Math.round(watchPercent),
        status,
        currentTime,
        duration,
        lastUpdateTime: Date.now()
      };
    }
  }

  /**
   * Calculate watch status based on progress percentage
   */
  private calculateWatchStatus(watchPercent: number): 'unwatched' | 'in-progress' | 'watched' {
    if (watchPercent < this.thresholds.unwatchedThreshold) {
      return 'unwatched';
    } else if (watchPercent >= this.thresholds.watchedThreshold) {
      return 'watched';
    } else {
      return 'in-progress';
    }
  }

  /**
   * Send progress update to background script
   */
  private sendProgressUpdate(): void {
    if (!this.progressData) {
      return;
    }

    const sessionDuration = Date.now() - this.sessionStartTime;
    if (sessionDuration < this.MIN_SESSION_TIME_MS) {
      return; // Don't send updates for very short sessions
    }

    try {
      const message: ExtensionMessage = {
        kind: 'content.watch-status',
        payload: {
          youtubeId: this.progressData.youtubeId,
          watchPercent: this.progressData.watchPercent,
          status: this.progressData.status,
          videoDurationSeconds: Math.round(this.progressData.duration),
          lastUpdatedAt: new Date(this.progressData.lastUpdateTime).toISOString()
        }
      };

      // Validate message before sending
      if (validateMessage(message)) {
        chrome.runtime.sendMessage(message);
      }
    } catch (error) {
      console.warn('Failed to send progress update:', error);
    }
  }

  /**
   * Add event listeners to video element
   */
  private addVideoEventListeners(): void {
    if (!this.videoElement) {
      return;
    }

    // Update progress when user seeks
    this.videoElement.addEventListener('seeked', this.handleVideoSeeked.bind(this));
    
    // Update progress when video ends
    this.videoElement.addEventListener('ended', this.handleVideoEnded.bind(this));
    
    // Update progress when playback starts/stops
    this.videoElement.addEventListener('play', this.handlePlayStateChange.bind(this));
    this.videoElement.addEventListener('pause', this.handlePlayStateChange.bind(this));
    
    // Update progress when video metadata loads (duration available)
    this.videoElement.addEventListener('loadedmetadata', this.handleMetadataLoaded.bind(this));
  }

  /**
   * Remove event listeners from video element
   */
  private removeVideoEventListeners(): void {
    if (!this.videoElement) {
      return;
    }

    this.videoElement.removeEventListener('seeked', this.handleVideoSeeked.bind(this));
    this.videoElement.removeEventListener('ended', this.handleVideoEnded.bind(this));
    this.videoElement.removeEventListener('play', this.handlePlayStateChange.bind(this));
    this.videoElement.removeEventListener('pause', this.handlePlayStateChange.bind(this));
    this.videoElement.removeEventListener('loadedmetadata', this.handleMetadataLoaded.bind(this));
  }

  /**
   * Handle video seek events
   */
  private handleVideoSeeked(): void {
    this.updateProgressData();
    this.sendProgressUpdate();
  }

  /**
   * Handle video ended event
   */
  private handleVideoEnded(): void {
    if (this.progressData) {
      this.progressData.watchPercent = 100;
      this.progressData.status = 'watched';
      this.progressData.lastUpdateTime = Date.now();
      this.sendProgressUpdate();
    }
  }

  /**
   * Handle play/pause state changes
   */
  private handlePlayStateChange(): void {
    // Update immediately when play state changes
    this.updateProgressData();
    this.sendProgressUpdate();
  }

  /**
   * Handle metadata loaded (duration becomes available)
   */
  private handleMetadataLoaded(): void {
    this.updateProgressData();
  }

  /**
   * Clean up tracking state
   */
  private cleanup(): void {
    this.currentVideoId = null;
    this.progressData = null;
    this.videoElement = null;
    this.sessionStartTime = 0;
  }
}

// Create singleton instance for the content script
export const watchTracker = new WatchTracker();

// Auto-start tracking when on YouTube video pages
function initializeWatchTracking() {
  if (window.location.pathname === '/watch') {
    const urlParams = new URLSearchParams(window.location.search);
    const videoId = urlParams.get('v');
    
    if (videoId) {
      // Small delay to ensure video element is loaded
      setTimeout(() => {
        watchTracker.startTracking(videoId);
      }, 1000);
    }
  } else {
    watchTracker.stopTracking();
  }
}

// Initialize on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeWatchTracking);
} else {
  initializeWatchTracking();
}

// Handle YouTube navigation (they use pushState)
let lastUrl = location.href;
new MutationObserver(() => {
  const currentUrl = location.href;
  if (currentUrl !== lastUrl) {
    lastUrl = currentUrl;
    initializeWatchTracking();
  }
}).observe(document, { subtree: true, childList: true });

console.log('YouTube Collections: Watch tracker initialized');