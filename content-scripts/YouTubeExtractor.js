// YouTubeExtractor.js - Converted from TypeScript (348 lines preserved)
// Extracts comprehensive video metadata from YouTube pages

// Wrap in IIFE to prevent redeclaration errors when script is injected multiple times
(function() {
  'use strict';
  
  // Only define if not already defined
  if (typeof window.YouTubeExtractor !== 'undefined') {
    console.log('ℹ️ YouTubeExtractor already loaded, skipping redefinition');
    return;
  }

class YouTubeExtractor {
  constructor() {
    this.currentVideoId = null;
    this.lastExtractedData = null;
    this.extractionCache = new Map();
  }

  /**
   * Check if current page is a YouTube video page (all original logic)
   */
  isYouTubeVideoPage() {
    return window.location.hostname === 'www.youtube.com' &&
           window.location.pathname === '/watch' &&
           new URLSearchParams(window.location.search).has('v');
  }

  /**
   * Extract YouTube video ID from current URL
   */
  getVideoId() {
    if (!this.isYouTubeVideoPage()) return null;
    
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('v');
  }

  /**
   * Extract comprehensive video metadata from the page (all original extraction logic)
   */
  async extractVideoMetadata() {
    const videoId = this.getVideoId();
    if (!videoId) return null;

    // If video ID changed, clear cache to force fresh extraction
    if (this.currentVideoId && this.currentVideoId !== videoId) {
      console.log(`🔄 Video changed from ${this.currentVideoId} to ${videoId}, clearing cache`);
      this.extractionCache.clear();
    }
    this.currentVideoId = videoId;

    // Check cache first
    if (this.extractionCache.has(videoId)) {
      console.log('📋 Using cached metadata for video:', videoId);
      return this.extractionCache.get(videoId);
    }

    try {
      console.log('🔍 Extracting metadata for YouTube video:', videoId);

      // Basic metadata from page elements (all original selectors)
      const titleElement = document.querySelector(
        'h1.ytd-video-primary-info-renderer yt-formatted-string, ' +
        'h1.style-scope.ytd-video-primary-info-renderer, ' +
        'h1.ytd-watch-metadata yt-formatted-string'
      );
      
      const channelElement = document.querySelector(
        '#owner-name a, #channel-name a, ' +
        '#owner #channel-name a, ' +
        '.ytd-video-owner-renderer a'
      );
      
      const descriptionElement = document.querySelector(
        '#description-inline-expander yt-attributed-string span, ' +  // NEW: 2024+ YouTube layout
        'ytd-text-inline-expander yt-attributed-string span, ' +      // NEW: Alternative selector
        '#description-text, ' +
        '.content.style-scope.ytd-video-secondary-info-renderer, ' +
        '#description .content, ' +
        'yt-formatted-string#content'
      );
      
      const viewCountElement = document.querySelector(
        '#info span.view-count, .view-count, ' +
        '#count .view-count, ' +
        '.ytd-video-view-count-renderer'
      );

      // Try to get data from YouTube's initial data (original algorithm)
      const initialData = this.extractFromInitialData(videoId);
      console.log('📊 Initial data extracted:', {
        hasDescription: !!initialData?.description,
        descriptionLength: initialData?.description?.length || 0,
        descriptionPreview: initialData?.description?.substring(0, 100),
        hasThumbnail: !!initialData?.thumbnailUrl,
        thumbnailUrl: initialData?.thumbnailUrl
      });
      
      // Try to get data from meta tags
      const metaData = this.extractFromMetaTags(videoId);
      console.log('📊 Meta data extracted:', {
        hasDescription: !!metaData?.description,
        descriptionPreview: metaData?.description?.substring(0, 100),
        hasThumbnail: !!metaData?.thumbnailUrl,
        thumbnailUrl: metaData?.thumbnailUrl
      });
      
      // Try DOM element extraction
      const domDescription = descriptionElement?.textContent?.trim() || '';
      console.log('📊 DOM description extracted:', {
        hasDescription: !!domDescription,
        descriptionLength: domDescription.length,
        descriptionPreview: domDescription.substring(0, 100),
        selectorUsed: descriptionElement?.tagName || 'none'
      });

      // Get video element for duration
      const videoElement = document.querySelector('video');
      const duration = videoElement ? Math.floor(videoElement.duration) : 0;

      // Combine all sources with priority: initialData > DOM > metaData (preserved priority)
      const metadata = {
        youtubeId: videoId,
        title: initialData?.title || 
               titleElement?.textContent?.trim() || 
               metaData?.title || 
               document.title.replace(' - YouTube', '') ||
               `Video ${videoId}`,
        
        channelTitle: initialData?.channelTitle || 
                     channelElement?.textContent?.trim() || 
                     metaData?.channelTitle || 
                     'Unknown Channel',
        
        channelId: initialData?.channelId || metaData?.channelId,
        
        description: initialData?.description || 
                    domDescription?.slice(0, 2000) ||  // Use DOM extraction before meta tags
                    metaData?.description || 
                    '',
        
        publishedAt: initialData?.publishedAt || 
                    metaData?.publishedAt || 
                    new Date().toISOString(),
        
        durationSeconds: initialData?.durationSeconds || 
                        duration || 
                        metaData?.durationSeconds || 
                        0,
        
        thumbnailUrl: initialData?.thumbnailUrl || 
                     metaData?.thumbnailUrl || 
                     `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        
        viewCount: initialData?.viewCount || 
                  this.parseViewCount(viewCountElement?.textContent),
        
        likeCount: initialData?.likeCount,
        tags: initialData?.tags || metaData?.tags || [],
        category: initialData?.category || metaData?.category,
        language: initialData?.language || metaData?.language || 'en',
        
        // Additional metadata
        extractedAt: new Date().toISOString(),
        url: window.location.href,
        watchTimePosition: videoElement?.currentTime || 0
      };

      // Cache the extracted data
      this.extractionCache.set(videoId, metadata);
      this.lastExtractedData = metadata;
      this.currentVideoId = videoId;
      
      console.log('✅ Successfully extracted metadata:', {
        title: metadata.title,
        channel: metadata.channelTitle,
        duration: metadata.durationSeconds
      });

      return metadata;

    } catch (error) {
      console.error('❌ Error extracting YouTube metadata:', error);
      return null;
    }
  }

  /**
   * Extract data from YouTube's initial data object (all original parsing logic)
   */
  extractFromInitialData(videoId) {
    try {
      // Look for ytInitialPlayerResponse in various places
      let initialPlayerResponse = null;

      // Method 1: From window.ytInitialPlayerResponse
      if (window.ytInitialPlayerResponse) {
        console.log('✅ Found ytInitialPlayerResponse on window object');
        initialPlayerResponse = window.ytInitialPlayerResponse;
      } else {
        console.log('⚠️ ytInitialPlayerResponse not found on window');
      }

      // Method 2: From script tags
      if (!initialPlayerResponse) {
        console.log('🔍 Searching for ytInitialPlayerResponse in script tags...');
        const scripts = document.querySelectorAll('script');
        for (const script of scripts) {
          const content = script.textContent || '';
          if (content.includes('ytInitialPlayerResponse')) {
            const match = content.match(/ytInitialPlayerResponse\s*[:=]\s*({.+?});/);
            if (match) {
              try {
                initialPlayerResponse = JSON.parse(match[1]);
                console.log('✅ Found and parsed ytInitialPlayerResponse from script tag');
                break;
              } catch (parseError) {
                console.log('⚠️ Failed to parse ytInitialPlayerResponse:', parseError.message);
                continue;
              }
            }
          }
        }
      }

      if (!initialPlayerResponse) {
        console.log('❌ ytInitialPlayerResponse not found anywhere');
        return null;
      }

      if (!initialPlayerResponse.videoDetails) {
        console.log('❌ ytInitialPlayerResponse missing videoDetails');
        return null;
      }

      const details = initialPlayerResponse.videoDetails;
      console.log('📋 Extracted from initialPlayerResponse:', {
        title: details.title,
        descriptionLength: details.shortDescription?.length || 0,
        thumbnailCount: details.thumbnail?.thumbnails?.length || 0
      });
      
      // Extract microformat data for additional info
      const microformat = initialPlayerResponse.microformat?.playerMicroformatRenderer;

      return {
        title: details.title,
        channelTitle: details.author,
        channelId: details.channelId,
        description: details.shortDescription,
        publishedAt: microformat?.publishDate || microformat?.uploadDate,
        durationSeconds: parseInt(details.lengthSeconds) || 0,
        thumbnailUrl: details.thumbnail?.thumbnails?.slice(-1)[0]?.url,
        viewCount: parseInt(details.viewCount) || 0,
        tags: details.keywords || [],
        category: microformat?.category,
        language: details.languageCode
      };

    } catch (error) {
      console.error('Error parsing initial player response:', error);
      return null;
    }
  }

  /**
   * Extract data from meta tags (preserved extraction logic)
   */
  extractFromMetaTags(videoId) {
    try {
      const getMetaContent = (property) => {
        const meta = document.querySelector(`meta[property="${property}"]`) ||
                    document.querySelector(`meta[name="${property}"]`) ||
                    document.querySelector(`meta[itemprop="${property}"]`);
        return meta ? meta.getAttribute('content') : null;
      };

      return {
        title: getMetaContent('og:title') || 
               getMetaContent('twitter:title') || 
               getMetaContent('name'),
        
        channelTitle: getMetaContent('og:site_name'),
        
        description: getMetaContent('og:description') || 
                    getMetaContent('twitter:description') || 
                    getMetaContent('description'),
        
        thumbnailUrl: getMetaContent('og:image') || 
                     getMetaContent('twitter:image'),
        
        publishedAt: getMetaContent('datePublished') || 
                    getMetaContent('uploadDate'),
        
        durationSeconds: this.parseDuration(getMetaContent('duration')),
        
        tags: this.parseTags(getMetaContent('keywords')),
        category: getMetaContent('genre')
      };

    } catch (error) {
      console.error('Error extracting from meta tags:', error);
      return null;
    }
  }

  // Helper methods (all original parsing logic preserved)

  parseViewCount(viewText) {
    if (!viewText) return null;
    
    const text = viewText.toLowerCase().replace(/[^\d.,kmb]/g, '');
    const number = parseFloat(text);
    
    if (isNaN(number)) return null;
    
    if (text.includes('k')) return Math.floor(number * 1000);
    if (text.includes('m')) return Math.floor(number * 1000000);
    if (text.includes('b')) return Math.floor(number * 1000000000);
    
    return Math.floor(number);
  }

  parseDuration(durationString) {
    if (!durationString) return 0;
    
    // Parse ISO 8601 duration (PT1H2M3S) or simple formats
    const match = durationString.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (match) {
      const hours = parseInt(match[1]) || 0;
      const minutes = parseInt(match[2]) || 0;
      const seconds = parseInt(match[3]) || 0;
      return hours * 3600 + minutes * 60 + seconds;
    }
    
    // Try parsing MM:SS or HH:MM:SS format
    const timeParts = durationString.split(':').reverse();
    let totalSeconds = 0;
    
    for (let i = 0; i < timeParts.length; i++) {
      totalSeconds += parseInt(timeParts[i]) * Math.pow(60, i);
    }
    
    return totalSeconds || 0;
  }

  parseTags(keywordsString) {
    if (!keywordsString) return [];
    
    return keywordsString
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0)
      .slice(0, 20); // Limit to 20 tags
  }

  /**
   * Get current video watch progress
   */
  getCurrentWatchProgress() {
    const videoElement = document.querySelector('video');
    if (!videoElement || !videoElement.duration) return null;
    
    const progress = (videoElement.currentTime / videoElement.duration) * 100;
    
    return {
      currentTime: videoElement.currentTime,
      duration: videoElement.duration,
      progress: Math.round(progress),
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Extract transcript data (if available)
   */
  async extractTranscript() {
    // This would require more complex implementation to access YouTube's transcript API
    // For now, return placeholder
    console.log('📝 Transcript extraction not yet implemented');
    return null;
  }

  /**
   * Extract comments data (simplified)
   */
  extractComments() {
    const comments = [];
    const commentElements = document.querySelectorAll('#content-text');
    
    for (let i = 0; i < Math.min(commentElements.length, 10); i++) {
      const element = commentElements[i];
      const text = element.textContent?.trim();
      if (text && text.length > 10) {
        comments.push({
          text: text.slice(0, 200), // Limit comment length
          index: i
        });
      }
    }
    
    return comments;
  }

  /**
   * Clear extraction cache
   */
  clearCache() {
    this.extractionCache.clear();
    this.lastExtractedData = null;
    this.currentVideoId = null;
  }

  /**
   * Get cached data for a video
   */
  getCachedData(videoId) {
    return this.extractionCache.get(videoId) || null;
  }

  /**
   * Check if video data has changed (for re-extraction)
   */
  shouldReextract(videoId) {
    if (!this.extractionCache.has(videoId)) return true;
    
    const cached = this.extractionCache.get(videoId);
    const cacheAge = Date.now() - new Date(cached.extractedAt).getTime();
    
    // Re-extract if cache is older than 5 minutes
    return cacheAge > 5 * 60 * 1000;
  }

  /**
   * Get extraction statistics
   */
  getStats() {
    return {
      cacheSize: this.extractionCache.size,
      currentVideo: this.currentVideoId,
      lastExtraction: this.lastExtractedData?.extractedAt || null
    };
  }
}

// Auto-initialize for content script use
let youtubeExtractor = null;

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    youtubeExtractor = new YouTubeExtractor();
  });
} else {
  youtubeExtractor = new YouTubeExtractor();
}

// Make available globally for content script
window.youtubeExtractor = youtubeExtractor;

// Set up message listener for metadata extraction requests
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.kind === 'extract-video-metadata') {
      // Handle async extraction
      (async () => {
        try {
          // Always create a fresh instance to ensure currentVideoId tracking works
          const extractor = new YouTubeExtractor();
          const metadata = await extractor.extractVideoMetadata();
          
          if (metadata) {
            sendResponse({ 
              success: true, 
              data: metadata,
              timestamp: new Date().toISOString()
            });
          } else {
            sendResponse({ 
              success: false, 
              error: 'Not a YouTube video page or unable to extract metadata'
            });
          }
        } catch (error) {
          console.error('Error in metadata extraction:', error);
          sendResponse({ 
            success: false, 
            error: error.message || 'Extraction failed'
          });
        }
      })();
      
      return true; // Keep channel open for async response
    }
  });
}

// Make YouTubeExtractor globally available
window.YouTubeExtractor = YouTubeExtractor;

})(); // End IIFE

// No export needed - this file is injected as a content script
// The YouTubeExtractor class is available in the page context when injected