// content.js - Content script for YouTube pages
// Simplified vanilla JavaScript without ES6 imports

// Decode the few HTML entities YouTube uses in timedtext XML.
function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

class YouTubeWatcher {
  constructor() {
    this.videoId = null;
    this.watchStartTime = null;
    this.lastProgressUpdate = 0;
    this.extractor = null; // Will hold YouTubeExtractor instance
    this.navigationDebounceTimer = null; // T025: Debounce timer for rapid navigation
    this.NAVIGATION_DEBOUNCE_MS = 500; // T025: 500ms debounce delay
    this.init();
  }

  async init() {
    console.log('🎬 YouTube Watcher initialized!');
    
    // Load YouTubeExtractor module
    try {
      const moduleUrl = chrome.runtime.getURL('content-scripts/YouTubeExtractor.js');
      const module = await import(moduleUrl);
      this.extractor = new module.YouTubeExtractor();
      console.log('✅ YouTubeExtractor loaded successfully');
    } catch (error) {
      console.error('❌ Failed to load YouTubeExtractor:', error);
      console.error('   Error details:', error.message);
      // Continue without it - will fall back to basic extraction
    }
    
    // Watch for URL changes (YouTube is a SPA)
    this.watchForVideoChanges();
    
    // Check current page
    this.checkForVideo();
    
    // Set up video progress tracking
    this.setupProgressTracking();
  }

  /**
   * Fetch transcript from the canonical caption source, IN-PAGE (Phase 1 / spec 011).
   *
   * Why in-page: the background service worker cannot call YouTube's InnerTube /
   * timedtext endpoints — they return 403 because the SW fetch lacks the page's
   * session context. The content script runs on the YouTube page, where `fetch` to
   * `*.youtube.com` is permitted. We request the player response directly from the
   * InnerTube endpoint (same data `ytInitialPlayerResponse` carries) and read the
   * caption track URLs, then fetch the timedtext XML — NO DOM scraping of the
   * transcript panel, so the old "youtube youtube youtube" junk bug cannot occur.
   *
   * Note: `window.ytInitialPlayerResponse` is NOT reliably visible to the content
   * script (YouTube may set it in a sandbox/isolated scope), so we fetch it directly
   * via InnerTube instead of relying on the global.
   *
   * @param {string} [lang] - optional ISO language code; defaults to first track
   * @returns {Promise<{segments: Array<{start:number,end:number,text:string}>, language: string}|null>}
   */
  async fetchTranscriptInPage(lang) {
    try {
      const tracks = await this._fetchCaptionTracks(lang);
      if (!tracks || tracks.length === 0) {
        console.warn('[transcript] no caption tracks (InnerTube returned none)');
        return null;
      }

      const track = lang
        ? tracks.find(t => t.languageCode === lang) || tracks[0]
        : tracks[0];
      if (!track?.baseUrl) return null;

      // In-page fetch — permitted by YouTube (page context, not SW).
      const resp = await fetch(track.baseUrl);
      if (!resp.ok) {
        console.warn('[transcript] timedtext fetch failed:', resp.status);
        return null;
      }
      const xml = await resp.text();

      const RE = /<text start="([^"]*)" dur="([^"]*)">([^<]*)<\/text>/g; // legacy XML
      const RE_SRV3 = /<p t="(\d+)" d="(\d+)"[^>]*>([\s\S]*?)<\/p>/g;           // srv3/TTML format=3 (default)
      const segments = [];
      let m;
      while ((m = RE.exec(xml)) !== null) {
        const start = parseFloat(m[1]) || 0;
        const dur = parseFloat(m[2]) || 0;
        const text = decodeHtmlEntities(m[3] || '');
        if (text.trim().length === 0 || /^youtube$/i.test(text.trim())) continue;
        segments.push({ start, end: start + dur, text });
      }
      // srv3/TTML format=3: <p t="ms" d="ms"><s>word</s>...</p> — convert ms→s,
      // strip inner <s>/<w> tags, then decode entities.
      while ((m = RE_SRV3.exec(xml)) !== null) {
        const start = (parseFloat(m[1]) || 0) / 1000;
        const dur = (parseFloat(m[2]) || 0) / 1000;
        const inner = (m[3] || '').replace(/<[^>]+>/g, ''); // remove <s ...>, </s>, <w/>
        const text = decodeHtmlEntities(inner);
        if (text.trim().length === 0 || /^youtube$/i.test(text.trim())) continue;
        segments.push({ start, end: start + dur, text });
      }
      if (segments.length === 0) {
        console.warn('[transcript] parsed 0 segments from', xml.length, 'bytes');
        return null;
      }

      console.log('[transcript] fetched', segments.length, 'segments (lang', track.languageCode || lang || 'en', ')');
      return { segments, language: track.languageCode || lang || 'en' };
    } catch (e) {
      console.warn('[transcript] fetchTranscriptInPage failed:', e.message);
      return null;
    }
  }

  /**
   * Get the caption track list for a video, by fetching the player response in-page.
   * Falls back to `window.ytInitialPlayerResponse` only if it happens to be visible.
   * @private
   */
  async _fetchCaptionTracks(lang) {
    // Fast path: if the global is visible in this context, use it.
    const pr = window.ytInitialPlayerResponse;
    const fromGlobal = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    if (Array.isArray(fromGlobal) && fromGlobal.length > 0) return fromGlobal;

    // Primary path: fetch player response via InnerTube (page context → no 403).
    // Use the ANDROID client context — the WEB client strips captionTracks from the
    // response, while ANDROID returns them (this is what the `youtube-transcript`
    // library relies on). UA header is not set (forbidden in fetch); the client
    // context in the body is what matters server-side.
    try {
      const resp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: {
            client: { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 30 }
          },
          videoId: this.videoId
        })
      });
      if (!resp.ok) {
        return null;
      }
      const data = await resp.json();
      let tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (!Array.isArray(tracks) || tracks.length === 0) {
        // Fallback: tv_html5 client sometimes exposes captions when ANDROID doesn't.
        const resp2 = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            context: {
              client: { clientName: 'TVHTML5', clientVersion: '7.20240826.00.00' }
            },
            videoId: this.videoId
          })
        });
        if (!resp2.ok) {
          return null;
        }
        const data2 = await resp2.json();
        tracks = data2?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      }
      if (!Array.isArray(tracks) || tracks.length === 0) {
        return null;
      }
      return tracks;
    } catch (e) {
      return null;
    }
  }

  watchForVideoChanges() {
    let currentUrl = location.href;
    
    new MutationObserver(() => {
      if (location.href !== currentUrl) {
        currentUrl = location.href;
        // T025: Use debounced check to handle rapid SPA navigation
        this.checkForVideoDebounced();
      }
    }).observe(document, { subtree: true, childList: true });
  }

  checkForVideoDebounced() {
    const urlParams = new URLSearchParams(location.search);
    const newVideoId = urlParams.get('v');
    
    // T025: Abort pending navigation timer if rapid navigation detected
    if (this.navigationDebounceTimer) {
      clearTimeout(this.navigationDebounceTimer);
      console.log(`[NavigationHandler] ⏱️ Debouncing navigation (${this.NAVIGATION_DEBOUNCE_MS}ms) - previous extraction cancelled`);
    }
    
    // T025: Set up debounced navigation handler
    this.navigationDebounceTimer = setTimeout(() => {
      console.log(`[NavigationHandler] ✅ Debounce complete, processing video: ${newVideoId}`);
      this.processVideoChange(newVideoId);
      this.navigationDebounceTimer = null;
    }, this.NAVIGATION_DEBOUNCE_MS);
    
    console.log(`[NavigationHandler] 🔄 Navigation detected to video: ${newVideoId}, starting debounce`);
  }

  processVideoChange(videoId) {
    if (videoId && videoId !== this.videoId) {
      const oldVideoId = this.videoId;
      this.videoId = videoId;
      console.log('📺 YouTube video detected:', videoId);
      
      // Clear extractor cache when video changes
      if (this.extractor && oldVideoId) {
        console.log(`🔄 Video changed from ${oldVideoId} to ${videoId}, clearing cache`);
        this.extractor.clearCache();
      }
      
      // T025/F1: Notify the side panel on SPA navigation so it re-extracts the
      // NEW video. YouTube switches watch pages via history.pushState, which does
      // NOT fire chrome.tabs.onUpdated — so without this, the panel keeps showing
      // the previous video's title/thumbnail until a full reload.
      this.notifyVideoDetected({ youtubeId: videoId, extractionMethod: 'spa-navigation' });
    }
  }

  checkForVideo() {
    // Direct check without debounce (for initial page load)
    const urlParams = new URLSearchParams(location.search);
    const videoId = urlParams.get('v');
    this.processVideoChange(videoId);
  }

  async extractVideoData(options = {}) {
    try {
      // Use YouTubeExtractor if available, otherwise fall back to basic extraction
      let videoData;
      
      if (this.extractor) {
        videoData = await this.extractor.extractVideoMetadata(options);
        
        if (videoData) {
          const mode = options.minimal ? 'minimal' : 'full';
          console.log(`✅ Extracted (${mode}):`, videoData.title?.substring(0, 50));
        }
      } else {
        console.warn('⚠️ YouTubeExtractor not available, using basic extraction');
        videoData = await this.getVideoMetadata();
      }
      
      return videoData || null;
    } catch (error) {
      console.error('❌ Extraction error:', error.message);
      throw error;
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

  async getVideoMetadata() {
    try {
      // Verify we have a current video ID
      if (!this.videoId) {
        console.warn('⚠️ No video ID available for metadata extraction');
        return null;
      }
      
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
      
      // Try multiple selectors for description
      // CRITICAL: YouTube collapses descriptions, so we need to either:
      // 1. Click the "Show more" button to expand it
      // 2. Find the container that has the full text in its attributes
      const descSelectors = [
        // Try to get the expandable container first (has full text)
        'ytd-expandable-video-description-body-renderer',
        'ytd-text-inline-expander#description-inline-expander',
        '#description-inline-expander',
        
        // Try the attributed string containers
        '#description-inline-expander yt-attributed-string',
        'ytd-text-inline-expander yt-attributed-string',
        'yt-attributed-string.ytd-text-inline-expander',
        
        // Fallback to older selectors
        '#description-inline-expander yt-attributed-string span',
        'ytd-text-inline-expander yt-attributed-string span',
        '#description-text',
        '#meta-contents #description',
        '.content.ytd-video-secondary-info-renderer',
        'yt-formatted-string.ytd-text-inline-expander',
        '#description.ytd-watch-metadata'
      ];
      
      let descElement = null;
      let foundSelector = '';
      
      // NOTE: Full description comes from metadata (microformat), so no need to expand
      // This is just a fallback extraction - DON'T use DOM, it's polluted with UI elements
      // Return empty description and let YouTubeExtractor handle it properly
      
      const description = ''; // Disabled - DOM extraction includes UI junk
      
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
            description: description || '',
            canonicalUrl: window.location.href,
            thumbnailUrl: this.getThumbnailUrl(),
            durationSeconds: this.getVideoDuration(),
            publishedAt: this.getPublishedDate(),
            extractedAt: new Date().toISOString()
          };
        }
        
        return null;
      }

      // Final video ID verification - ensure we're still on the same video
      const urlParams = new URLSearchParams(window.location.search);
      const currentVideoId = urlParams.get('v');
      if (currentVideoId !== this.videoId) {
        console.warn(`⚠️ Video changed during extraction (expected: ${this.videoId}, current: ${currentVideoId})`);
        // Update to current video and return null to trigger re-extraction
        this.videoId = currentVideoId;
        return null;
      }
      
      const metadata = {
        youtubeId: this.videoId,
        title: titleElement.textContent?.trim() || document.title.replace(' - YouTube', ''),
        channelTitle: channelElement?.textContent?.trim() || 'Unknown Channel',
        description: description || '',
        canonicalUrl: window.location.href,
        thumbnailUrl: this.getThumbnailUrl(),
        durationSeconds: this.getVideoDuration(),
        publishedAt: this.getPublishedDate(),
        extractedAt: new Date().toISOString()
      };
      
      console.log('✅ Metadata extracted:', {
        title: metadata.title.substring(0, 50) + '...',
        channel: metadata.channelTitle,
        duration: metadata.durationSeconds + 's',
        hasDescription: !!metadata.description,
        descriptionLength: metadata.description.length,
        descriptionPreview: metadata.description.substring(0, 100),
        descElementFound: !!descElement,
        descElementTag: descElement?.tagName || 'none',
        descElementSelector: descElement?.className || descElement?.id || 'no-id-or-class'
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
  async getCurrentVideoData() {
    if (!this.videoId) return null;
    return await this.getVideoMetadata();
  }
}

// Initialize YouTube watcher
const youtubeWatcher = new YouTubeWatcher();

// Make available to injected scripts
window.youtubeWatcher = youtubeWatcher;

// Set up message listener for metadata extraction requests
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Phase 1 (spec 011): transcript from canonical caption source, fetched IN-PAGE
  // (the SW cannot reach YouTube's endpoints — 403). Returns {segments, language} or null.
  if (message.kind === 'fetch-transcript-inpage') {
    (async () => {
      try {
        const result = await youtubeWatcher.fetchTranscriptInPage(message.payload?.lang);
        if (result && result.segments && result.segments.length > 0) {
          sendResponse({ success: true, data: result });
        } else {
          sendResponse({ success: false, error: 'No transcript available for this video' });
        }
      } catch (e) {
        sendResponse({ success: false, error: e.message || 'Transcript fetch failed' });
      }
    })();
    return true; // keep channel open for async response
  }

  if (message.kind === 'extract-video-metadata') {
    const mode = message.payload?.minimal ? 'minimal' : 'full';
    console.log(`📩 Metadata request (${mode})`);
    
    // T026: Handle async with IIFE + progressive callbacks
    (async () => {
      try {
        // Extract options from message payload
        const options = {
          minimal: message.payload?.minimal !== undefined ? message.payload.minimal : false,
          includeTranscript: message.payload?.includeTranscript || false,
          includeChapters: message.payload?.includeChapters || false,
          
          // T023/T026: Add priority callback handlers that send messages back to sidepanel
          onPriority1Complete: (priority1Data) => {
            console.log('✅ Priority 1 complete, notifying sidepanel');
            chrome.runtime.sendMessage({
              kind: 'extraction-priority-1-complete',
              payload: {
                data: {
                  ...priority1Data,
                  extractionMethod: priority1Data.extractionMethod || 'ytInitialPlayerResponse'
                },
                timestamp: new Date().toISOString()
              }
            }).catch(err => console.warn('Failed to send priority 1 message:', err));
          },
          
          onPriority2Complete: (priority2Data) => {
            console.log('✅ Priority 2 complete, notifying sidepanel');
            chrome.runtime.sendMessage({
              kind: 'extraction-priority-2-complete',
              payload: {
                data: {
                  ...priority2Data,
                  extractionMethod: priority2Data.extractionMethod || 'ytInitialPlayerResponse'
                },
                timestamp: new Date().toISOString()
              }
            }).catch(err => console.warn('Failed to send priority 2 message:', err));
          },
          
          onPriority3Complete: (priority3Data) => {
            console.log('✅ Priority 3 complete, notifying sidepanel');
            chrome.runtime.sendMessage({
              kind: 'extraction-priority-3-complete',
              payload: {
                data: {
                  ...priority3Data,
                  extractionMethod: priority3Data.extractionMethod || 'ytInitialPlayerResponse'
                },
                timestamp: new Date().toISOString()
              }
            }).catch(err => console.warn('Failed to send priority 3 message:', err));
          }
        };
        
        const metadata = await youtubeWatcher.extractVideoData(options);
        
        if (metadata && metadata.title) {
          sendResponse({ success: true, data: metadata });
        } else {
          sendResponse({ success: false, error: 'No video data available', data: null });
        }
      } catch (error) {
        console.error('❌ Extraction failed:', error.message);
        sendResponse({ success: false, error: error.message, data: null });
      }
    })();
    
    return true; // Keep channel open for async response
  }
});