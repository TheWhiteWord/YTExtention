// content.js - Content script for YouTube pages
// Vanilla JavaScript - integrates converted TypeScript extractors

import { YouTubeExtractor } from './content-scripts/YouTubeExtractor.js';
import { ContentMessaging } from './lib/messaging.js';

class YouTubeWatcher {
  constructor() {
    this.videoId = null;
    this.watchStartTime = null;
    this.lastProgressUpdate = 0;
    this.extractor = new YouTubeExtractor();
    this.messaging = new ContentMessaging();
    this.init();
  }

  init() {
    console.log('🎬 YouTube Watcher initialized with converted extractors!');
    
    // Watch for URL changes (YouTube is a SPA)
    this.watchForVideoChanges();
    
    // Check current page
    this.checkForVideo();
    
    // Set up video progress tracking
    this.setupProgressTracking();
  }

  watchForVideoChanges() {
    let currentUrl = location.href;
    
    new MutationObserver(() => {
      if (location.href !== currentUrl) {
        currentUrl = location.href;
        setTimeout(() => this.checkForVideo(), 1000); // Wait for page to load
      }
    }).observe(document, { subtree: true, childList: true });
  }

  checkForVideo() {
    const urlParams = new URLSearchParams(location.search);
    const videoId = urlParams.get('v');
    
    if (videoId && videoId !== this.videoId) {
      this.videoId = videoId;
      this.extractVideoData();
    }
  }

  async extractVideoData() {
    console.log('🔍 Using converted YouTubeExtractor for comprehensive data extraction...');
    
    try {
      // Use converted TypeScript extractor (348 lines of logic preserved!)
      const videoData = await this.extractor.extractVideoMetadata();
      
      if (videoData && videoData.title) {
        console.log('✅ Rich video data extracted:', {
          title: videoData.title,
          channel: videoData.channelTitle,
          duration: `${videoData.durationSeconds}s`,
          views: videoData.viewCount
        });

        // Send enriched data to background script using converted messaging
        await this.messaging.notifyVideoDetected({
          ...videoData,
          extractionMethod: 'converted-typescript-extractor'
        });
        
        console.log('📡 Video data sent to background service');
      } else {
        console.warn('⚠️ Failed to extract video data, falling back to simple extraction');
        this.fallbackExtraction();
      }
    } catch (error) {
      console.error('❌ Error in video extraction:', error);
      this.fallbackExtraction();
    }
  }

  // Fallback to simple extraction if the comprehensive extractor fails
  fallbackExtraction() {
    const videoData = this.getSimpleVideoMetadata();
    
    if (videoData.title) {
      chrome.runtime.sendMessage({
        action: 'video-detected',
        data: { ...videoData, extractionMethod: 'fallback-simple' }
      }).catch(console.error);
    }
  }

  getSimpleVideoMetadata() {
    const titleElement = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
    const channelElement = document.querySelector('#owner #channel-name a, #owner .ytd-video-owner-renderer a');
    
    return {
      id: this.videoId,
      url: location.href,
      title: titleElement?.textContent?.trim() || document.title,
      channel: channelElement?.textContent?.trim() || 'Unknown Channel',
      extractedAt: new Date().toISOString()
    };
  }

  getThumbnailUrl() {
    const video = document.querySelector('video');
    const thumbnail = document.querySelector('link[rel="image_src"]');
    
    if (video && video.poster) return video.poster;
    if (thumbnail) return thumbnail.href;
    return `https://img.youtube.com/vi/${this.videoId}/hqdefault.jpg`;
  }

  getVideoDuration() {
    const video = document.querySelector('video');
    if (video && video.duration) {
      return Math.floor(video.duration);
    }
    
    // Fallback: try to get from page elements
    const durationText = document.querySelector('.ytp-time-duration')?.textContent;
    if (durationText) {
      return this.parseTimeToSeconds(durationText);
    }
    
    return 0;
  }

  getPublishedDate() {
    const dateElement = document.querySelector('#info-text #date yt-formatted-string');
    return dateElement?.textContent?.trim() || '';
  }

  parseTimeToSeconds(timeStr) {
    const parts = timeStr.split(':').reverse();
    let seconds = 0;
    
    for (let i = 0; i < parts.length; i++) {
      seconds += parseInt(parts[i]) * Math.pow(60, i);
    }
    
    return seconds;
  }

  setupProgressTracking() {
    setInterval(() => {
      const video = document.querySelector('video');
      
      if (video && !video.paused && this.videoId) {
        const currentTime = video.currentTime;
        const duration = video.duration;
        
        if (duration > 0) {
          const progress = (currentTime / duration) * 100;
          
          // Only update every 10 seconds to avoid spam
          if (Math.abs(progress - this.lastProgressUpdate) > 2) {
            this.lastProgressUpdate = progress;
            
            chrome.runtime.sendMessage({
              action: 'update-watch-progress',
              data: {
                videoId: this.videoId,
                currentTime,
                duration,
                progress,
                timestamp: new Date().toISOString()
              }
            }).catch(console.error);
          }
        }
      }
    }, 5000); // Check every 5 seconds
  }

  // Public method to get current video data (used by popup)
  getCurrentVideoData() {
    if (!this.videoId) return null;
    return this.getVideoMetadata();
  }
}

// Initialize YouTube watcher
const youtubeWatcher = new YouTubeWatcher();

// Make available to injected scripts
window.youtubeWatcher = youtubeWatcher;