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

      // Extract transcript and chapters asynchronously
      console.log('🔄 Extracting transcript and chapters...');
      const [transcriptData, chapters] = await Promise.all([
        this.extractTranscript(videoId),
        Promise.resolve(this.extractChapters())
      ]);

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

      // Cache the extracted data
      this.extractionCache.set(videoId, metadata);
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

      // Step 1: Expand description if collapsed (transcript button may be hidden)
      try {
        const expandButton = document.querySelector('#expand-sizer, tp-yt-paper-button[id="expand-sizer"]');
        if (expandButton && expandButton.offsetParent !== null) {
          console.log('📂 Expanding description...');
          expandButton.click();
          await wait(1000);
        }
      } catch (e) {
        console.log('⚠️ Description expand not needed:', e.message);
      }

      // Step 2: Find and click transcript button
      console.log('🔎 Looking for transcript button...');
      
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
            console.log(`✅ Found transcript button: ${selector}`);
            break;
          }
        } catch (e) {
          console.log(`⚠️ Selector failed: ${selector}`);
        }
      }

      // Fallback: Search by text content
      if (!transcriptButton) {
        console.log('🔍 Searching for transcript button by text content...');
        const allButtons = document.querySelectorAll('button');
        for (const button of allButtons) {
          const text = button.textContent || button.innerText || '';
          const ariaLabel = button.getAttribute('aria-label') || '';
          if (text.toLowerCase().includes('transcript') || 
              text.includes('轉錄稿') || 
              ariaLabel.toLowerCase().includes('transcript') || 
              ariaLabel.includes('轉錄稿')) {
            transcriptButton = button;
            console.log(`✅ Found transcript button by text: ${text || ariaLabel}`);
            break;
          }
        }
      }

      if (!transcriptButton) {
        console.log('❌ Transcript button not found. Video may not have captions.');
        return null;
      }

      // Click the transcript button
      console.log('🖱️ Clicking transcript button...');
      transcriptButton.click();
      await wait(2000); // Wait for panel animation

      // Step 3: Wait for transcript panel to load
      console.log('⏳ Waiting for transcript panel...');
      const transcriptContainer = await waitForElement(
        'ytd-transcript-segment-list-renderer, ytd-transcript-segment-renderer',
        15000
      );
      console.log('✅ Transcript panel loaded');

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
          console.log(`✅ Found ${segmentElements.length} segments: ${selector}`);
          break;
        }
      }

      if (segmentElements.length === 0) {
        console.log('❌ No transcript segments found in panel');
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
                timeSeconds = parts[0] * 60 + parts[1]; // MM:SS
              } else if (parts.length === 3) {
                timeSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2]; // HH:MM:SS
              }
              
              // Check for duplicates
              const segmentKey = `${timestamp}-${text}`;
              if (!seenSegments.has(segmentKey)) {
                segments.push({
                  start: timeSeconds,
                  end: timeSeconds + 5, // Estimate 5s duration (YouTube doesn't provide)
                  text: text
                });
                seenSegments.add(segmentKey);

                // Log first 3 for debugging
                if (segments.length <= 3) {
                  console.log(`📝 Segment ${segments.length}: [${timestamp}] "${text.slice(0, 50)}..."`);
                }
              }
            }
          }
        } catch (e) {
          console.log(`⚠️ Error processing segment ${i}:`, e.message);
        }
      }

      if (segments.length === 0) {
        console.log('❌ No valid transcript segments extracted');
        return null;
      }

      console.log(`✅ Successfully extracted ${segments.length} transcript segments via DOM`);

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
        console.log('⚠️ Language detection failed, using default (en)');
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

      // Method 1: Extract from YouTube's chapter UI
      const chapterElements = document.querySelectorAll('ytd-macro-markers-list-item-renderer');
      if (chapterElements.length >= 3) {
        console.log(`✅ Found ${chapterElements.length} chapter elements in UI`);
        
        for (const element of chapterElements) {
          // Try multiple selectors for time element (YouTube's UI structure varies)
          let timeElement = element.querySelector('[data-macro-markers-list-item-renderer-time]');
          if (!timeElement) timeElement = element.querySelector('#time');
          if (!timeElement) timeElement = element.querySelector('.macro-markers-time');
          if (!timeElement) timeElement = element.querySelector('span[id*="time"]');
          
          const titleElement = element.querySelector('h4');
          
          if (timeElement && titleElement) {
            // Try to get timestamp from attribute, fallback to textContent
            let start = 0;
            const timeAttr = timeElement.getAttribute('data-macro-markers-list-item-renderer-time');
            if (timeAttr) {
              start = parseInt(timeAttr) || 0;
            } else {
              // Parse from text content (format: "MM:SS" or "HH:MM:SS")
              const timeText = timeElement.textContent.trim();
              const parts = timeText.split(':').map(p => parseInt(p) || 0);
              if (parts.length === 2) {
                start = parts[0] * 60 + parts[1]; // MM:SS
              } else if (parts.length === 3) {
                start = parts[0] * 3600 + parts[1] * 60 + parts[2]; // HH:MM:SS
              }
            }
            
            const title = titleElement.textContent.trim();
            chapters.push({ start, title });
          }
        }
        
        console.log(`📊 Successfully extracted ${chapters.length} chapters from ${chapterElements.length} UI elements`);
      }

      // Method 2: Parse timestamps from description
      if (chapters.length < 3) {
        console.log('🔍 Searching for chapters in description...');
        
        const descriptionElement = document.querySelector(
          '#description-inline-expander yt-attributed-string span, ' +
          'ytd-text-inline-expander yt-attributed-string span, ' +
          '#description-text, ' +
          '.content.style-scope.ytd-video-secondary-info-renderer'
        );
        
        if (descriptionElement) {
          const description = descriptionElement.textContent || '';
          
          // Regex pattern: (HH:)MM:SS Title
          // Matches: "0:00 Intro", "1:23:45 Chapter Title", "5:30 Setup"
          const timestampPattern = /(?:^|\n)\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.+?)(?=\n|$)/gm;
          const matches = [...description.matchAll(timestampPattern)];
          
          if (matches.length >= 3) {
            console.log(`✅ Found ${matches.length} timestamp matches in description`);
            
            const parsedChapters = matches.map(match => {
              const hours = parseInt(match[1]) || 0;
              const minutes = parseInt(match[2]) || 0;
              const seconds = parseInt(match[3]) || 0;
              const start = hours * 3600 + minutes * 60 + seconds;
              const title = match[4].trim();
              
              return { start, title };
            });
            
            // Only use if starts at 0:00 and has reasonable timestamps
            if (parsedChapters[0].start === 0) {
              chapters = parsedChapters;
            }
          }
        }
      }

      if (chapters.length < 3) {
        console.log('⚠️ No valid chapters found (require at least 3)');
        return null;
      }

      // Calculate end times and validate chapter quality
      const videoElement = document.querySelector('video');
      const videoDuration = videoElement ? Math.floor(videoElement.duration) : 0;
      
      console.log(`📊 Video duration for chapter end times: ${videoDuration}s`);
      
      for (let i = 0; i < chapters.length; i++) {
        // End time is the start of next chapter, or video duration
        const end = (i < chapters.length - 1) ? chapters[i + 1].start : (videoDuration || 9999);
        chapters[i].end = end;
      }

      // Validate chapter quality: average length < 30 minutes
      // Only validate if we have video duration, otherwise skip validation
      if (videoDuration > 0) {
        const totalDuration = chapters[chapters.length - 1].end - chapters[0].start;
        const avgChapterLength = totalDuration / chapters.length;
        const avgChapterMinutes = avgChapterLength / 60;
        
        console.log(`📊 Chapter stats: ${chapters.length} chapters, avg ${avgChapterMinutes.toFixed(1)} minutes`);
        
        if (avgChapterMinutes > 30) {
          console.log('⚠️ Chapters too long (avg > 30 min), treating as poor quality');
          return null;
        }
      } else {
        console.log('⚠️ Video duration not available, skipping quality validation');
      }

      console.log(`✅ Extracted ${chapters.length} valid chapters`);
      return chapters;

    } catch (error) {
      console.error('❌ Error extracting chapters:', error);
      return null;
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

// Make YouTubeExtractor globally available (for non-module contexts)
if (typeof window !== 'undefined') {
  window.YouTubeExtractor = YouTubeExtractor;
}

// Export for ES6 module contexts (for content.js dynamic import)
export { YouTubeExtractor };