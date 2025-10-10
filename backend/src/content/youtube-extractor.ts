/**
 * YouTube Content Extractor
 * Extracts comprehensive video metadata from YouTube pages
 * Task 9: AI-Enhanced Video Capture Workflow
 */

import { validateMessage } from '../lib/validation';
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages';

interface VideoMetadata {
  youtubeId: string;
  title: string;
  channelTitle: string;
  channelId?: string;
  description: string;
  publishedAt: string;
  durationSeconds: number;
  thumbnailUrl: string;
  viewCount?: number;
  likeCount?: number;
  tags?: string[];
  category?: string;
  language?: string;
}

interface TranscriptEntry {
  text: string;
  start: number;
  duration: number;
}

export class YouTubeExtractor {
  private currentVideoId: string | null = null;
  private lastExtractedData: VideoMetadata | null = null;

  /**
   * Check if current page is a YouTube video page
   */
  isYouTubeVideoPage(): boolean {
    return window.location.hostname === 'www.youtube.com' &&
           window.location.pathname === '/watch' &&
           new URLSearchParams(window.location.search).has('v');
  }

  /**
   * Extract YouTube video ID from current URL
   */
  getVideoId(): string | null {
    if (!this.isYouTubeVideoPage()) return null;
    
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('v');
  }

  /**
   * Extract comprehensive video metadata from the page
   */
  async extractVideoMetadata(): Promise<VideoMetadata | null> {
    const videoId = this.getVideoId();
    if (!videoId) return null;

    try {
      // Basic metadata from page elements
      const titleElement = document.querySelector('h1.ytd-video-primary-info-renderer yt-formatted-string, h1.style-scope.ytd-video-primary-info-renderer');
      const channelElement = document.querySelector('#owner-name a, #channel-name a');
      const descriptionElement = document.querySelector('#description-text, .content.style-scope.ytd-video-secondary-info-renderer');
      const viewCountElement = document.querySelector('#info span.view-count, .view-count');

      // Try to get data from YouTube's initial data
      const initialData = this.extractFromInitialData(videoId);
      
      // Try to get data from meta tags
      const metaData = this.extractFromMetaTags(videoId);

      // Combine all sources with priority: initialData > DOM > metaData
      const metadata: VideoMetadata = {
        youtubeId: videoId,
        title: initialData?.title || titleElement?.textContent?.trim() || metaData?.title || `Video ${videoId}`,
        channelTitle: initialData?.channelTitle || channelElement?.textContent?.trim() || metaData?.channelTitle || 'Unknown Channel',
        channelId: initialData?.channelId || metaData?.channelId,
        description: initialData?.description || descriptionElement?.textContent?.trim() || metaData?.description || '',
        publishedAt: initialData?.publishedAt || metaData?.publishedAt || new Date().toISOString(),
        durationSeconds: initialData?.durationSeconds || metaData?.durationSeconds || 0,
        thumbnailUrl: initialData?.thumbnailUrl || metaData?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
        viewCount: initialData?.viewCount || this.parseViewCount(viewCountElement?.textContent),
        likeCount: initialData?.likeCount,
        tags: initialData?.tags || metaData?.tags,
        category: initialData?.category || metaData?.category,
        language: initialData?.language || metaData?.language || 'en'
      };

      // Cache the extracted data for potential reuse
      this.lastExtractedData = metadata;
      this.currentVideoId = videoId;
      
      return metadata;
    } catch (error) {
      console.error('Error extracting YouTube metadata:', error);
      return null;
    }
  }

  /**
   * Extract data from YouTube's initial data (most reliable)
   */
  private extractFromInitialData(_videoId: string): Partial<VideoMetadata> | null {
    try {
      // Try to access ytInitialData or ytInitialPlayerResponse
      const ytInitialData = (window as any).ytInitialData;
      const ytInitialPlayerResponse = (window as any).ytInitialPlayerResponse;

      let videoData: any = null;

      // Try ytInitialPlayerResponse first (more detailed)
      if (ytInitialPlayerResponse?.videoDetails) {
        videoData = ytInitialPlayerResponse.videoDetails;
      }
      // Fallback to ytInitialData
      else if (ytInitialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents) {
        const contents = ytInitialData.contents.twoColumnWatchNextResults.results.results.contents;
        const primaryInfo = contents.find((c: any) => c.videoPrimaryInfoRenderer);
        const secondaryInfo = contents.find((c: any) => c.videoSecondaryInfoRenderer);
        
        if (primaryInfo || secondaryInfo) {
          videoData = {
            title: primaryInfo?.videoPrimaryInfoRenderer?.title?.runs?.[0]?.text,
            author: secondaryInfo?.videoSecondaryInfoRenderer?.owner?.videoOwnerRenderer?.title?.runs?.[0]?.text,
            shortDescription: primaryInfo?.videoPrimaryInfoRenderer?.videoActions?.menuRenderer?.topLevelButtons?.[0]?.buttonRenderer?.tooltip
          };
        }
      }

      if (!videoData) return null;

      return {
        title: videoData.title,
        channelTitle: videoData.author || videoData.channelTitle,
        channelId: videoData.channelId,
        description: videoData.shortDescription || '',
        publishedAt: videoData.publishDate ? new Date(videoData.publishDate).toISOString() : undefined,
        durationSeconds: parseInt(videoData.lengthSeconds) || 0,
        viewCount: parseInt(videoData.viewCount) || undefined,
        tags: videoData.keywords,
        category: videoData.category,
        thumbnailUrl: videoData.thumbnail?.thumbnails?.slice(-1)?.[0]?.url
      };
    } catch (error) {
      console.warn('Could not extract from ytInitialData:', error);
      return null;
    }
  }

  /**
   * Extract data from meta tags (fallback)
   */
  private extractFromMetaTags(_videoId: string): Partial<VideoMetadata> | null {
    try {
      const getMetaContent = (name: string): string | undefined => {
        const meta = document.querySelector(`meta[name="${name}"], meta[property="${name}"]`) as HTMLMetaElement;
        return meta?.content;
      };

      return {
        title: getMetaContent('title') || getMetaContent('og:title'),
        channelTitle: getMetaContent('author') || getMetaContent('channel'),
        description: getMetaContent('description') || getMetaContent('og:description'),
        publishedAt: getMetaContent('uploadDate') || getMetaContent('datePublished'),
        thumbnailUrl: getMetaContent('thumbnail') || getMetaContent('og:image'),
        tags: getMetaContent('keywords')?.split(',').map(t => t.trim()),
        durationSeconds: this.parseDuration(getMetaContent('duration'))
      };
    } catch (error) {
      console.warn('Could not extract from meta tags:', error);
      return null;
    }
  }

  /**
   * Get current playback position and duration
   */
  getCurrentPlaybackStatus(): { currentTime: number; duration: number; paused: boolean } | null {
    try {
      const video = document.querySelector('video') as HTMLVideoElement;
      if (!video) return null;

      return {
        currentTime: video.currentTime,
        duration: video.duration || 0,
        paused: video.paused
      };
    } catch (error) {
      console.warn('Could not get playback status:', error);
      return null;
    }
  }

  /**
   * Extract available transcript/captions if available
   * This is a simplified implementation - full transcript extraction would require more complex logic
   */
  async extractTranscript(): Promise<TranscriptEntry[] | null> {
    try {
      // This is a placeholder - transcript extraction from YouTube is complex
      // and would require accessing YouTube's internal APIs or parsing caption tracks
      // For MVP, we'll return null and rely on AI analysis of metadata instead
      console.log('Transcript extraction not yet implemented');
      return null;
    } catch (error) {
      console.warn('Could not extract transcript:', error);
      return null;
    }
  }

  /**
   * Send watch progress update to background script
   */
  async reportWatchProgress(): Promise<void> {
    const videoId = this.getVideoId();
    const playbackStatus = this.getCurrentPlaybackStatus();
    
    if (!videoId || !playbackStatus) return;

    const watchPercent = playbackStatus.duration > 0 
      ? Math.min(100, (playbackStatus.currentTime / playbackStatus.duration) * 100)
      : 0;

    // Determine watch status based on percentage
    let status: 'unwatched' | 'in-progress' | 'watched' = 'unwatched';
    if (watchPercent >= 90) {
      status = 'watched';
    } else if (watchPercent >= 20) {
      status = 'in-progress';
    }

    try {
      const message: ExtensionMessage = {
        kind: 'content.watch-status',
        payload: {
          youtubeId: videoId,
          watchPercent: Math.round(watchPercent),
          status,
          videoDurationSeconds: Math.round(playbackStatus.duration),
          lastUpdatedAt: new Date().toISOString()
        }
      };

      // Validate message before sending
      if (validateMessage(message)) {
        chrome.runtime.sendMessage(message);
      }
    } catch (error) {
      console.warn('Failed to report watch progress:', error);
    }
  }

  /**
   * Parse view count from text
   */
  private parseViewCount(text: string | null | undefined): number | undefined {
    if (!text) return undefined;
    
    const match = text.match(/([0-9,.]+)/);
    if (!match) return undefined;
    
    const numStr = match[1].replace(/,/g, '');
    return parseInt(numStr) || undefined;
  }

  /**
   * Parse duration from ISO 8601 format (PT4M13S) to seconds
   */
  private parseDuration(duration: string | undefined): number {
    if (!duration) return 0;
    
    const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return 0;
    
    const hours = parseInt(match[1] || '0');
    const minutes = parseInt(match[2] || '0');
    const seconds = parseInt(match[3] || '0');
    
    return hours * 3600 + minutes * 60 + seconds;
  }
}

// Initialize extractor and set up event listeners when script loads
const extractor = new YouTubeExtractor();
let progressReportInterval: number | null = null;

// Set up watch progress reporting
function startProgressReporting() {
  if (progressReportInterval) {
    clearInterval(progressReportInterval);
  }
  
  // Report progress every 10 seconds while video is playing
  progressReportInterval = window.setInterval(() => {
    const playbackStatus = extractor.getCurrentPlaybackStatus();
    if (playbackStatus && !playbackStatus.paused) {
      extractor.reportWatchProgress();
    }
  }, 10000);
}

// Listen for page navigation
function handlePageChange() {
  if (extractor.isYouTubeVideoPage()) {
    // Start monitoring this video
    startProgressReporting();
    
    // Extract metadata and notify background
    setTimeout(async () => {
      const metadata = await extractor.extractVideoMetadata();
      if (metadata) {
        // Send metadata to background for potential use
        chrome.runtime.sendMessage({
          kind: 'content.video-detected',
          payload: metadata
        });
      }
    }, 1000); // Small delay to ensure page is loaded
  } else {
    // Stop monitoring when leaving video page
    if (progressReportInterval) {
      clearInterval(progressReportInterval);
      progressReportInterval = null;
    }
  }
}

// Initial setup
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', handlePageChange);
} else {
  handlePageChange();
}

// Listen for YouTube's navigation (they use pushState)
let lastUrl = location.href;
new MutationObserver(() => {
  const currentUrl = location.href;
  if (currentUrl !== lastUrl) {
    lastUrl = currentUrl;
    handlePageChange();
  }
}).observe(document, { subtree: true, childList: true });

// Export for testing and external use
export { extractor };

console.log('YouTube Collections: Enhanced content script loaded');