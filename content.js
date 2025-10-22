// content.js - Content script for YouTube pages
// Simplified vanilla JavaScript without ES6 imports

class YouTubeWatcher {
  constructor() {
    this.videoId = null;
    this.watchStartTime = null;
    this.lastProgressUpdate = 0;
    this.init();
  }

  init() {
    console.log('🎬 YouTube Watcher initialized!');
    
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
      // Wait a bit for page to load, then extract
      setTimeout(() => this.extractVideoData(), 2000);
    }
  }

  async extractVideoData() {
    console.log('🔍 Extracting video data from YouTube page...');
    
    try {
      const videoData = this.getVideoMetadata();
      
      if (videoData && videoData.title) {
        console.log('✅ Video data extracted:', {
          title: videoData.title,
          channel: videoData.channelTitle,
          duration: `${videoData.durationSeconds || 0}s`
        });

        // Send data to background script
        await this.notifyVideoDetected(videoData);
        
        console.log('📡 Video data sent to background service');
      } else {
        console.warn('⚠️ Could not extract video data on first attempt');
        
        // Retry after a delay (page might still be loading)
        setTimeout(() => {
          console.log('🔄 Retrying video data extraction...');
          const retryData = this.getVideoMetadata();
          
          if (retryData && retryData.title) {
            console.log('✅ Video data extracted on retry:', retryData.title);
            this.notifyVideoDetected(retryData);
          } else {
            console.error('❌ Failed to extract video data after retry. Context:', {
              url: window.location.href,
              videoId: this.videoId,
              documentTitle: document.title
            });
          }
        }, 3000); // Wait 3 more seconds
      }
    } catch (error) {
      console.error('❌ Error in video extraction:', error);
      console.error('Stack trace:', error.stack);
    }
  }

  async notifyVideoDetected(videoData) {
    try {
      // Check if extension context is valid
      if (!chrome.runtime?.id) {
        console.log('⚠️ Extension context invalidated, skipping notification');
        return;
      }
      
      await chrome.runtime.sendMessage({
        kind: 'video-detected',
        payload: {
          ...videoData,
          extractionMethod: 'content-script'
        }
      });
      console.log('📡 Video detection sent to background');
    } catch (error) {
      if (error.message.includes('Extension context invalidated')) {
        console.log('⚠️ Extension was reloaded, video detection skipped');
      } else {
        console.error('Error notifying background:', error);
      }
    }
  }

  getVideoMetadata() {
    try {
      // YouTube page selectors (updated for current YouTube layout - 2024)
      const titleElement = document.querySelector(
        'h1.ytd-watch-metadata yt-formatted-string, ' +
        'h1.title.ytd-video-primary-info-renderer, ' +
        'h1 yt-formatted-string.style-scope.ytd-watch-metadata, ' +
        'yt-formatted-string.style-scope.ytd-watch-metadata[slot="title"]'
      );
      
      const channelElement = document.querySelector(
        'ytd-channel-name#channel-name yt-formatted-string a, ' +
        '#owner #channel-name a, ' +
        '#upload-info #channel-name a, ' +
        '.ytd-video-owner-renderer #channel-name a, ' +
        'ytd-channel-name a'
      );
      
      const descElement = document.querySelector(
        'yt-attributed-string.ytd-text-inline-expander span, ' +
        '#description-text, ' +
        '#meta-contents #description, ' +
        '.content.ytd-video-secondary-info-renderer, ' +
        'yt-formatted-string.ytd-text-inline-expander'
      );
      
      if (!titleElement) {
        console.log('⚠️ Video title not found - selectors:', {
          checked: [
            'h1.ytd-watch-metadata yt-formatted-string',
            'h1.title.ytd-video-primary-info-renderer',
            'h1 yt-formatted-string.style-scope.ytd-watch-metadata'
          ],
          pageTitle: document.title,
          urlVideoId: this.videoId
        });
        
        // Try fallback: extract title from page title (format: "Video Title - YouTube")
        const pageTitle = document.title.replace(' - YouTube', '').trim();
        if (pageTitle && pageTitle !== 'YouTube') {
          console.log('✅ Using page title as fallback:', pageTitle);
          return {
            youtubeId: this.videoId,
            title: pageTitle,
            channelTitle: channelElement?.textContent?.trim() || 'Unknown Channel',
            description: descElement?.textContent?.trim()?.substring(0, 1000) || '',
            canonicalUrl: window.location.href,
            thumbnailUrl: this.getThumbnailUrl(),
            durationSeconds: this.getVideoDuration(),
            publishedAt: this.getPublishedDate(),
            extractedAt: new Date().toISOString()
          };
        }
        
        return null;
      }

      const metadata = {
        youtubeId: this.videoId,
        title: titleElement.textContent?.trim() || document.title.replace(' - YouTube', ''),
        channelTitle: channelElement?.textContent?.trim() || 'Unknown Channel',
        description: descElement?.textContent?.trim()?.substring(0, 1000) || '',
        canonicalUrl: window.location.href,
        thumbnailUrl: this.getThumbnailUrl(),
        durationSeconds: this.getVideoDuration(),
        publishedAt: this.getPublishedDate(),
        extractedAt: new Date().toISOString()
      };
      
      console.log('✅ Metadata extracted:', {
        title: metadata.title.substring(0, 50) + '...',
        channel: metadata.channelTitle,
        duration: metadata.durationSeconds + 's'
      });
      
      return metadata;
    } catch (error) {
      console.error('Error extracting metadata:', error);
      return null;
    }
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
    const trackingInterval = setInterval(() => {
      try {
        // Check if extension context is still valid
        if (!chrome.runtime?.id) {
          console.log('🔄 Extension context lost, stopping progress tracking');
          clearInterval(trackingInterval);
          return;
        }
        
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
                kind: 'update-watch-progress',
                payload: {
                  videoId: this.videoId,
                  currentTime,
                  duration,
                  progress,
                  timestamp: new Date().toISOString()
                }
              }).catch((error) => {
                // Silently handle context invalidation
                if (!error.message.includes('Extension context invalidated')) {
                  console.error('Progress update error:', error);
                }
              });
            }
          }
        }
      } catch (error) {
        // Prevent uncaught errors from breaking the interval
        console.error('Progress tracking error:', error);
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

// Set up message listener for metadata extraction requests
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.kind === 'extract-video-metadata') {
    console.log('📩 Received metadata extraction request');
    
    try {
      const metadata = youtubeWatcher.getCurrentVideoData();
      
      if (metadata && metadata.title) {
        console.log('✅ Sending metadata:', metadata.title);
        sendResponse({
          success: true,
          data: metadata
        });
      } else {
        console.warn('⚠️ No video metadata available');
        sendResponse({
          success: false,
          error: 'No video data available',
          data: null
        });
      }
    } catch (error) {
      console.error('❌ Error extracting metadata:', error);
      sendResponse({
        success: false,
        error: error.message,
        data: null
      });
    }
    
    return true; // Keep channel open for async response
  }
});