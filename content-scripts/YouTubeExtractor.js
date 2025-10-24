// YouTubeExtractor.js - Converted from TypeScript (348 lines preserved)
// Extracts comprehensive video metadata from YouTube pages

'use strict';

// Define the class (works in both module and script contexts)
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
   * @param {Object} options - Extraction options
   * @param {boolean} options.minimal - Only extract title, channel, thumbnail (default: true for auto-detection)
   * @param {boolean} options.includeTranscript - Whether to extract transcript (default: false)
   * @param {boolean} options.includeChapters - Whether to extract chapters (default: false)
   */
  async extractVideoMetadata(options = {}) {
    const { minimal = false, includeTranscript = false, includeChapters = false } = options;
    
    const videoId = this.getVideoId();
    if (!videoId) return null;

    // If video ID changed, clear cache to force fresh extraction
    if (this.currentVideoId && this.currentVideoId !== videoId) {
      console.log(`🔄 Video changed from ${this.currentVideoId} to ${videoId}, clearing cache`);
      this.extractionCache.clear();
      this.lastExtractedData = null; // Clear last extracted data too
    }
    this.currentVideoId = videoId;

    // Check cache first (only use cache if extraction options match AND videoId matches)
    const cacheKey = `${videoId}-minimal:${minimal}-transcript:${includeTranscript}-chapters:${includeChapters}`;
    if (this.extractionCache.has(cacheKey)) {
      const cached = this.extractionCache.get(cacheKey);
      // Verify cached data is for the correct video
      if (cached.youtubeId === videoId) {
        console.log(`✅ Using cached data for ${videoId} (mode: ${minimal ? 'minimal' : 'full'})`);
        return cached;
      } else {
        // Stale cache entry, remove it
        console.warn(`⚠️ Stale cache entry detected (cached: ${cached.youtubeId}, current: ${videoId}), clearing`);
        this.extractionCache.delete(cacheKey);
      }
    }

    try {
      // MINIMAL MODE: Only extract what's needed for save form display
      if (minimal) {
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
        
        // Get video element for thumbnail
        const videoElement = document.querySelector('video');
        const thumbnailUrl = videoElement?.poster || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        
        const minimalMetadata = {
          youtubeId: videoId,
          title: titleElement?.textContent?.trim() || document.title.replace(' - YouTube', '') || `Video ${videoId}`,
          channelTitle: channelElement?.textContent?.trim() || 'Unknown Channel',
          thumbnailUrl: thumbnailUrl,
          canonicalUrl: window.location.href,
          extractedAt: new Date().toISOString(),
          extractionMode: 'minimal'
        };
        
        // Cache and return minimal data
        this.extractionCache.set(cacheKey, minimalMetadata);
        this.lastExtractedData = minimalMetadata;
        this.currentVideoId = videoId;
        
        console.log('✅ Minimal:', minimalMetadata.title.substring(0, 50));
        return minimalMetadata;
      }

      // FULL MODE: Extract comprehensive metadata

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
      
      // Try multiple selectors to find the description container
      // NOTE: We don't expand description here - full text comes from metadata (microformat)
      // DOM extraction is just a fallback if metadata unavailable
      const descriptionSelectors = [
        '#description-inline-expander yt-attributed-string',  // Container with full text
        'ytd-text-inline-expander yt-attributed-string',
        '#description-inline-expander',
        'ytd-text-inline-expander',
        '#description-text',
        '.content.style-scope.ytd-video-secondary-info-renderer',
        '#description .content',
        'yt-formatted-string#content'
      ];
      
      let descriptionElement = null;
      for (const selector of descriptionSelectors) {
        const element = document.querySelector(selector);
        if (element && element.textContent?.trim()) {
          descriptionElement = element;
          console.log(`🔍 Found description with selector: ${selector} (${element.textContent.length} chars)`);
          break;
        }
      }
      
      const viewCountElement = document.querySelector(
        '#info span.view-count, .view-count, ' +
        '#count .view-count, ' +
        '.ytd-video-view-count-renderer'
      );

      // Try to get data from YouTube's initial data
      const initialData = this.extractFromInitialData(videoId);
      const metaData = this.extractFromMetaTags(videoId);
      
      // DON'T extract from DOM - it includes UI elements and other junk
      // Description should ONLY come from metadata (initialData or metaData)
      const domDescription = ''; // Disabled - causes pollution with UI elements
      
      console.log('📊 Full extraction:', {
        title: titleElement?.textContent?.trim()?.substring(0, 40),
        hasInitialData: !!initialData,
        initialDataDesc: initialData?.description?.substring(0, 100),
        hasMetaData: !!metaData,
        metaDataDesc: metaData?.description?.substring(0, 100),
        descSource: initialData?.description ? 'initialData' : (metaData?.description ? 'metaData' : 'none')
      });

      // Get video element for duration
      const videoElement = document.querySelector('video');
      const duration = videoElement ? Math.floor(videoElement.duration) : 0;

      // Extract transcript and chapters only if requested
      let transcriptData = null;
      let chapters = null;
      
      if (includeTranscript || includeChapters) {
        const promises = [];
        if (includeTranscript) {
          promises.push(this.extractTranscript(videoId));
        } else {
          promises.push(Promise.resolve(null));
        }
        
        if (includeChapters) {
          promises.push(this.extractChapters());
        } else {
          promises.push(Promise.resolve(null));
        }
        
        [transcriptData, chapters] = await Promise.all(promises);
        console.log('✅ Additional:', { 
          transcript: transcriptData?.length || 0, 
          chapters: chapters?.length || 0 
        });
      }

      // Verify we're still on the same video (DOM might have old data from previous video)
      const currentVideoId = this.getVideoId();
      if (currentVideoId !== videoId) {
        console.warn(`⚠️ Video ID changed during extraction (expected: ${videoId}, current: ${currentVideoId}), aborting`);
        return null;
      }
      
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
        
        description: initialData?.description ||   // Priority 1: Full description from ytInitialPlayerResponse
                    metaData?.description ||       // Priority 2: Description from meta tags
                    '',                            // Priority 3: Empty (DOM extraction disabled - too polluted)
        
        publishedAt: initialData?.publishedAt || 
                    metaData?.publishedAt || 
                    new Date().toISOString(),
        
        durationSeconds: initialData?.durationSeconds || 
                        duration || 
                        metaData?.durationSeconds || 
                        0,
        
        // Validate thumbnail URL contains correct video ID, otherwise use fallback
        thumbnailUrl: (initialData?.thumbnailUrl?.includes(videoId) ? initialData.thumbnailUrl : null) ||
                     (metaData?.thumbnailUrl?.includes(videoId) ? metaData.thumbnailUrl : null) ||
                     `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        
        canonicalUrl: window.location.href,
        
        viewCount: initialData?.viewCount || 
                  this.parseViewCount(viewCountElement?.textContent),
        
        likeCount: initialData?.likeCount,
        tags: initialData?.tags || metaData?.tags || [],
        category: initialData?.category || metaData?.category,
        language: initialData?.language || metaData?.language || 'en',
        
        // Transcript data (T053)
        transcript: transcriptData?.segments || null,
        transcriptLanguage: transcriptData?.language || null,
        transcriptAutoGenerated: transcriptData?.autoGenerated || null,
        transcriptExtractedAt: transcriptData?.extractedAt || null,
        
        // Chapters (T053)
        chapters: chapters || null,
        
        // Additional metadata
        extractedAt: new Date().toISOString(),
        url: window.location.href,
        watchTimePosition: videoElement?.currentTime || 0
      };

      // Cache the extracted data with options-aware key
      this.extractionCache.set(cacheKey, metadata);
      this.lastExtractedData = metadata;
      this.currentVideoId = videoId;
      
      console.log('✅ Successfully extracted metadata:', {
        title: metadata.title,
        channel: metadata.channelTitle,
        duration: metadata.durationSeconds,
        hasTranscript: !!metadata.transcript,
        transcriptSegments: metadata.transcript?.length || 0,
        hasChapters: !!metadata.chapters,
        chapterCount: metadata.chapters?.length || 0
      });

      // Debug: Log actual transcript data
      if (metadata.transcript && metadata.transcript.length > 0) {
        console.log('📝 Transcript preview (first 3 segments):', 
          metadata.transcript.slice(0, 3).map(seg => ({
            time: `${seg.start.toFixed(1)}s - ${seg.end.toFixed(1)}s`,
            text: seg.text.slice(0, 50) + (seg.text.length > 50 ? '...' : '')
          }))
        );
      }

      // Debug: Log chapter data
      if (metadata.chapters && metadata.chapters.length > 0) {
        console.log('📚 Chapters preview (first 3):', 
          metadata.chapters.slice(0, 3).map(ch => ({
            time: `${ch.start}s - ${ch.end}s`,
            title: ch.title
          }))
        );
      }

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
      
      // CRITICAL: Verify the ytInitialPlayerResponse is for the current video
      const currentVideoId = this.getVideoId();
      if (details.videoId !== currentVideoId) {
        console.warn(`⚠️ ytInitialPlayerResponse is STALE (has: ${details.videoId}, expected: ${currentVideoId}) - rejecting data`);
        return null; // Don't use stale data from wrong video
      }
      
      // Extract microformat data for additional info (has full description!)
      const microformat = initialPlayerResponse.microformat?.playerMicroformatRenderer;
      
      // IMPORTANT: details.shortDescription is truncated!
      // The FULL description is in microformat.description.simpleText
      const fullDescription = microformat?.description?.simpleText || details.shortDescription || '';
      
      console.log('📋 Extracted from initialPlayerResponse:', {
        title: details.title,
        shortDescLength: details.shortDescription?.length || 0,
        fullDescLength: fullDescription.length,
        usedFullDesc: !!microformat?.description?.simpleText,
        thumbnailCount: details.thumbnail?.thumbnails?.length || 0
      });

      return {
        title: details.title,
        channelTitle: details.author,
        channelId: details.channelId,
        description: fullDescription,  // Use full description, not shortDescription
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
   * Extract transcript data using DOM-based approach (clicks "Show transcript" button)
   * This bypasses YouTube's timedtext API blocking by interacting with the UI
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<Object|null>} Transcript data or null if unavailable
   */
  async extractTranscript(videoId) {
    try {
      console.log('📝 Extracting transcript for video:', videoId);

      // Helper: Wait for element to appear
      const waitForElement = (selector, timeout = 10000) => {
        return new Promise((resolve, reject) => {
          const element = document.querySelector(selector);
          if (element) {
            resolve(element);
            return;
          }

          const observer = new MutationObserver((mutations, obs) => {
            const element = document.querySelector(selector);
            if (element) {
              obs.disconnect();
              resolve(element);
            }
          });

          observer.observe(document.body, {
            childList: true,
            subtree: true
          });

          setTimeout(() => {
            observer.disconnect();
            reject(new Error(`Element ${selector} not found within ${timeout}ms`));
          }, timeout);
        });
      };

      // Helper: Wait for specified time
      const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

      // Step 1: Expand description if collapsed
      try {
        const expandButton = document.querySelector('#expand-sizer, tp-yt-paper-button[id="expand-sizer"]');
        if (expandButton && expandButton.offsetParent !== null) {
          expandButton.click();
          await wait(1000);
        }
      } catch (e) {
        // Description already expanded
      }

      // Step 2: Find and click transcript button
      const transcriptButtonSelectors = [
        'button[aria-label*="Show transcript"]',
        'button[aria-label*="transcript"]',
        'button[aria-label*="顯示轉錄稿"]',
        'button[aria-label*="轉錄稿"]',
        'ytd-button-renderer button[aria-label*="transcript"]',
        'ytd-video-description-transcript-section-renderer button',
        'ytd-expandable-video-description-body-renderer button[aria-label*="transcript"]'
      ];

      let transcriptButton = null;
      for (const selector of transcriptButtonSelectors) {
        try {
          transcriptButton = document.querySelector(selector);
          if (transcriptButton && transcriptButton.offsetParent !== null) {
            break;
          }
        } catch (e) {
          // Try next selector
        }
      }

      // Fallback: Search by text content
      if (!transcriptButton) {
        const allButtons = document.querySelectorAll('button');
        for (const button of allButtons) {
          const text = button.textContent || button.innerText || '';
          const ariaLabel = button.getAttribute('aria-label') || '';
          if (text.toLowerCase().includes('transcript') || 
              text.includes('轉錄稿') || 
              ariaLabel.toLowerCase().includes('transcript') || 
              ariaLabel.includes('轉錄稿')) {
            transcriptButton = button;
            break;
          }
        }
      }

      if (!transcriptButton) {
        console.log('⚠️ No transcript available');
        return null;
      }

      // Click the transcript button
      transcriptButton.click();
      await wait(2000);

      // Step 3: Wait for transcript panel to load
      const transcriptContainer = await waitForElement(
        'ytd-transcript-segment-list-renderer, ytd-transcript-segment-renderer',
        15000
      );

      // Step 4: Extract transcript segments from DOM
      const segmentSelectors = [
        'ytd-transcript-segment-renderer',
        '.segment.style-scope.ytd-transcript-segment-renderer',
        '[class*="transcript-segment"]'
      ];

      let segmentElements = [];
      for (const selector of segmentSelectors) {
        segmentElements = document.querySelectorAll(selector);
        if (segmentElements.length > 0) {
          console.log(`📝 Transcript: ${segmentElements.length} segments`);
          break;
        }
      }

      if (segmentElements.length === 0) {
        console.log('❌ No transcript segments found');
        return null;
      }

      // Extract segments with timestamps
      const segments = [];
      const seenSegments = new Set(); // Prevent duplicates

      for (let i = 0; i < segmentElements.length; i++) {
        const segment = segmentElements[i];
        try {
          // Extract timestamp
          const timestampSelectors = [
            '.segment-timestamp',
            '.segment-start-offset .segment-timestamp',
            '[class*="timestamp"]',
            '.ytd-transcript-segment-renderer .segment-start-offset div'
          ];
          
          let timestampElement = null;
          for (const timestampSelector of timestampSelectors) {
            timestampElement = segment.querySelector(timestampSelector);
            if (timestampElement && timestampElement.textContent.trim()) {
              break;
            }
          }
          
          // Extract text
          const textSelectors = [
            '.segment-text',
            'yt-formatted-string.segment-text',
            'yt-formatted-string[class*="segment-text"]'
          ];
          
          let textElement = null;
          for (const textSelector of textSelectors) {
            textElement = segment.querySelector(textSelector);
            if (textElement && textElement.textContent.trim()) {
              break;
            }
          }

          if (timestampElement && textElement) {
            const timestamp = timestampElement.textContent.trim();
            const text = textElement.textContent.trim();
            
            if (timestamp && text) {
              // Convert timestamp (MM:SS or HH:MM:SS) to seconds
              const parts = timestamp.split(':').map(p => parseInt(p));
              let timeSeconds = 0;
              if (parts.length === 2) {
                timeSeconds = parts[0] * 60 + parts[1];
              } else if (parts.length === 3) {
                timeSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
              }
              
              // Check for duplicates
              const segmentKey = `${timestamp}-${text}`;
              if (!seenSegments.has(segmentKey)) {
                segments.push({
                  start: timeSeconds,
                  end: timeSeconds + 5,
                  text: text
                });
                seenSegments.add(segmentKey);
              }
            }
          }
        } catch (e) {
          // Skip failed segment
        }
      }

      if (segments.length === 0) {
        console.log('❌ No transcript segments found');
        return null;
      }

      console.log(`✅ Transcript extracted: ${segments.length} segments`);

      // Detect language from UI
      let detectedLanguage = 'en';
      try {
        const headerElement = document.querySelector('ytd-transcript-section-header-renderer h2');
        if (headerElement) {
          const headerText = headerElement.textContent;
          if (headerText.includes('轉錄稿') || document.documentElement.lang === 'zh') {
            detectedLanguage = 'zh';
          }
        }
      } catch (e) {
        // Use default language
      }

      return {
        segments,
        language: detectedLanguage,
        autoGenerated: true, // Usually auto-generated from UI
        extractedAt: Date.now(),
        extractionMethod: 'dom' // Track that we used DOM method
      };

    } catch (error) {
      console.error('❌ Error extracting transcript:', error);
      return null;
    }
  }

  /**
   * Extract chapters from video description or YouTube UI
   * @returns {Array<Object>|null} Array of chapters or null if not found
   */
  extractChapters() {
    try {
      console.log('📑 Extracting chapters...');

      let chapters = [];

      // Method 1: Extract from YouTube's chapter UI (only from visible chapter list)
      // Target the specific chapter list container to avoid duplicates
      const chapterContainer = document.querySelector('ytd-macro-markers-list-renderer, ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-macro-markers-description-chapters"]');
      const chapterElements = chapterContainer 
        ? chapterContainer.querySelectorAll('ytd-macro-markers-list-item-renderer')
        : document.querySelectorAll('ytd-macro-markers-list-item-renderer');
      
      console.log(`🔍 Found ${chapterElements.length} chapter elements`);
      
      if (chapterElements.length >= 3) {
        for (const element of chapterElements) {
          // Try multiple selectors for time element
          let timeElement = element.querySelector('[data-macro-markers-list-item-renderer-time]');
          if (!timeElement) timeElement = element.querySelector('#time');
          if (!timeElement) timeElement = element.querySelector('.macro-markers-time');
          if (!timeElement) timeElement = element.querySelector('span[id*="time"]');
          
          const titleElement = element.querySelector('h4');
          
          if (timeElement && titleElement) {
            let start = 0;
            const timeAttr = timeElement.getAttribute('data-macro-markers-list-item-renderer-time');
            if (timeAttr) {
              start = parseInt(timeAttr) || 0;
            } else {
              const timeText = timeElement.textContent.trim();
              const parts = timeText.split(':').map(p => parseInt(p) || 0);
              if (parts.length === 2) {
                start = parts[0] * 60 + parts[1];
              } else if (parts.length === 3) {
                start = parts[0] * 3600 + parts[1] * 60 + parts[2];
              }
            }
            
            const title = titleElement.textContent.trim();
            chapters.push({ start, title });
          }
        }
      }

      // Method 2: Parse timestamps from description
      if (chapters.length < 3) {
        const descriptionElement = document.querySelector(
          '#description-inline-expander yt-attributed-string span, ' +
          'ytd-text-inline-expander yt-attributed-string span, ' +
          '#description-text, ' +
          '.content.style-scope.ytd-video-secondary-info-renderer'
        );
        
        if (descriptionElement) {
          const description = descriptionElement.textContent || '';
          const timestampPattern = /(?:^|\n)\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.+?)(?=\n|$)/gm;
          const matches = [...description.matchAll(timestampPattern)];
          
          if (matches.length >= 3) {
            const parsedChapters = matches.map(match => {
              const hours = parseInt(match[1]) || 0;
              const minutes = parseInt(match[2]) || 0;
              const seconds = parseInt(match[3]) || 0;
              const start = hours * 3600 + minutes * 60 + seconds;
              const title = match[4].trim();
              return { start, title };
            });
            
            if (parsedChapters[0].start === 0) {
              chapters = parsedChapters;
            }
          }
        }
      }

      if (chapters.length < 3) {
        return null;
      }

      // Calculate end times and validate chapter quality
      const videoElement = document.querySelector('video');
      const videoDuration = videoElement ? Math.floor(videoElement.duration) : 0;
      
      for (let i = 0; i < chapters.length; i++) {
        const end = (i < chapters.length - 1) ? chapters[i + 1].start : (videoDuration || 9999);
        chapters[i].end = end;
      }

      // Validate chapter quality: average length < 30 minutes
      if (videoDuration > 0) {
        const totalDuration = chapters[chapters.length - 1].end - chapters[0].start;
        const avgChapterLength = totalDuration / chapters.length;
        const avgChapterMinutes = avgChapterLength / 60;
        
        if (avgChapterMinutes > 30) {
          console.log('⚠️ Chapters too long (poor quality)');
          return null;
        }
      }

      // Deduplicate chapters by start time (defensive - container selector should prevent this)
      const uniqueChapters = [];
      const seenStarts = new Set();
      for (const chapter of chapters) {
        if (!seenStarts.has(chapter.start)) {
          uniqueChapters.push(chapter);
          seenStarts.add(chapter.start);
        }
      }
      
      if (uniqueChapters.length !== chapters.length) {
        console.log(`⚠️ Deduplicated ${chapters.length} → ${uniqueChapters.length} chapters (removed duplicates)`);
      }

      console.log(`✅ Chapters: ${uniqueChapters.length} extracted`);
      return uniqueChapters;

    } catch (error) {
      console.error('❌ Error extracting chapters:', error);
      return null;
    }
  }

  /**
   * Recursively extract all text from an element, including nested elements
   * Preserves line breaks and handles links properly
   */
  extractAllText(element) {
    if (!element) return '';
    
    let text = '';
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        // Recursively get text from child elements
        text += this.extractAllText(node);
        
        // Add line break after block-level elements
        const blockElements = ['BR', 'DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI'];
        if (blockElements.includes(node.tagName)) {
          text += '\n';
        }
      }
    }
    return text;
  }

  /**
   * Expand YouTube description by clicking the "...more" button
   * This ensures we get the full description text, not the truncated preview
   */
  async expandDescription() {
    try {
      // Try multiple selectors for the "Show more" / "...more" button
      const showMoreSelectors = [
        'tp-yt-paper-button#expand',
        '#expand.ytd-text-inline-expander',
        'ytd-text-inline-expander #expand',
        '#description-inline-expander tp-yt-paper-button#expand',
        '#description-inline-expander button[aria-label*="more"]',
        'tp-yt-paper-button[aria-label*="Show more"]',
        'button.yt-spec-button-shape-next--call-to-action.yt-spec-button-shape-next--text',
        // Fallback: search by text content
        'ytd-text-inline-expander button',
        '#description-inline-expander button'
      ];

      let showMoreButton = null;
      for (const selector of showMoreSelectors) {
        const button = document.querySelector(selector);
        if (button && button.offsetParent !== null && !button.hidden) {
          // Verify it's actually a "show more" button by checking text content
          const buttonText = button.textContent?.toLowerCase() || '';
          const ariaLabel = button.getAttribute('aria-label')?.toLowerCase() || '';
          
          if (buttonText.includes('more') || 
              ariaLabel.includes('more') || 
              buttonText.includes('show') ||
              selector.includes('#expand')) {
            showMoreButton = button;
            console.log(`🔍 Found "Show more" button with selector: ${selector}`);
            break;
          }
        }
      }

      if (showMoreButton) {
        console.log('🖱️ Clicking "Show more" to expand description...');
        showMoreButton.click();
        
        // Wait for DOM to update (YouTube animates the expansion)
        await new Promise(resolve => setTimeout(resolve, 300));
        
        console.log('✅ Description expanded');
        return true;
      } else {
        console.log('ℹ️ No "Show more" button found - description already expanded or short');
        return false;
      }
    } catch (error) {
      console.warn('⚠️ Could not expand description:', error.message);
      return false;
    }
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

// Make YouTubeExtractor globally available (for non-module contexts)
if (typeof window !== 'undefined') {
  window.YouTubeExtractor = YouTubeExtractor;
}

// Export for ES6 module contexts (for content.js dynamic import)
export { YouTubeExtractor };