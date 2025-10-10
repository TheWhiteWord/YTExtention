/**
 * Watch Status Service
 * Manages watch progress updates and status calculations
 * Task 11: Watch Progress Tracking
 */

import { videoEntryRepository } from '../models/index';

export interface WatchStatusUpdate {
  youtubeId: string;
  watchPercent: number;
  status: 'unwatched' | 'in-progress' | 'watched';
  videoDurationSeconds: number;
  lastUpdatedAt: string;
}

export interface WatchAnalytics {
  totalVideos: number;
  watchedVideos: number;
  inProgressVideos: number;
  unwatchedVideos: number;
  averageWatchTime: number;
  totalWatchTime: number;
  watchedPercentage: number;
}

export interface WatchingPattern {
  favoriteChannels: Array<{ channel: string; watchCount: number }>;
  preferredDurations: Array<{ range: string; count: number }>;
  watchingTimes: Array<{ hour: number; count: number }>;
  completionRate: number;
}

export class WatchStatusService {
  
  /**
   * Update watch status for a video
   */
  async updateWatchStatus(update: WatchStatusUpdate): Promise<boolean> {
    try {
      // Find video by YouTube ID
      const videoEntry = await videoEntryRepository.findByYoutubeId(update.youtubeId);
      if (!videoEntry) {
        console.warn(`Video not found for YouTube ID: ${update.youtubeId}`);
        return false;
      }

      // Only update if there's meaningful progress
      const currentPercent = videoEntry.watchPercent || 0;
      const percentChange = Math.abs(update.watchPercent - currentPercent);
      
      if (percentChange < 1 && videoEntry.watchStatus === update.status) {
        return true; // No meaningful change, skip update
      }

      // Update video entry with new progress
      await videoEntryRepository.updateWatchProgress(
        videoEntry.videoEntryId,
        update.watchPercent
      );

      // Note: Duration would be updated during initial video creation
      // UpdateVideoEntryInput doesn't include durationSeconds field

      console.log(`Updated watch progress for ${update.youtubeId}: ${update.watchPercent}% (${update.status})`);
      return true;

    } catch (error) {
      console.error('Failed to update watch status:', error);
      return false;
    }
  }

  /**
   * Get watch analytics for all videos
   */
  async getWatchAnalytics(): Promise<WatchAnalytics> {
    try {
      // Get all videos with watch status
      const allVideos = await videoEntryRepository.search('', 10000); // Get all videos
      
      if (allVideos.length === 0) {
        return this.getEmptyAnalytics();
      }

      const totalVideos = allVideos.length;
      let watchedVideos = 0;
      let inProgressVideos = 0;
      let unwatchedVideos = 0;
      let totalWatchTime = 0;
      let totalDuration = 0;

      for (const video of allVideos) {
        const status = video.watchStatus || 'unwatched';
        const percent = video.watchPercent || 0;
        const duration = video.durationSeconds || 0;

        switch (status) {
          case 'watched':
            watchedVideos++;
            totalWatchTime += duration;
            break;
          case 'in-progress':
            inProgressVideos++;
            totalWatchTime += (duration * percent / 100);
            break;
          case 'unwatched':
          default:
            unwatchedVideos++;
            break;
        }

        totalDuration += duration;
      }

      const averageWatchTime = totalVideos > 0 ? totalWatchTime / totalVideos : 0;
      const watchedPercentage = totalVideos > 0 ? (watchedVideos / totalVideos) * 100 : 0;

      return {
        totalVideos,
        watchedVideos,
        inProgressVideos,
        unwatchedVideos,
        averageWatchTime,
        totalWatchTime,
        watchedPercentage
      };

    } catch (error) {
      console.error('Failed to get watch analytics:', error);
      return this.getEmptyAnalytics();
    }
  }

  /**
   * Get watching patterns and preferences
   */
  async getWatchingPatterns(): Promise<WatchingPattern> {
    try {
      const allVideos = await videoEntryRepository.search('', 10000);
      
      if (allVideos.length === 0) {
        return this.getEmptyPatterns();
      }

      // Analyze favorite channels
      const channelCounts = new Map<string, number>();
      const durationRanges = new Map<string, number>();
      let completedVideos = 0;
      let totalVideos = allVideos.length;

      for (const video of allVideos) {
        // Channel analysis
        const channel = video.channelTitle || 'Unknown';
        channelCounts.set(channel, (channelCounts.get(channel) || 0) + 1);

        // Duration analysis
        const duration = video.durationSeconds || 0;
        const range = this.getDurationRange(duration);
        durationRanges.set(range, (durationRanges.get(range) || 0) + 1);

        // Completion analysis
        if (video.watchStatus === 'watched') {
          completedVideos++;
        }
      }

      // Convert to sorted arrays
      const favoriteChannels = Array.from(channelCounts.entries())
        .map(([channel, watchCount]) => ({ channel, watchCount }))
        .sort((a, b) => b.watchCount - a.watchCount)
        .slice(0, 10);

      const preferredDurations = Array.from(durationRanges.entries())
        .map(([range, count]) => ({ range, count }))
        .sort((a, b) => b.count - a.count);

      const completionRate = totalVideos > 0 ? (completedVideos / totalVideos) * 100 : 0;

      return {
        favoriteChannels,
        preferredDurations,
        watchingTimes: [], // Would need watch session tracking to implement properly
        completionRate
      };

    } catch (error) {
      console.error('Failed to get watching patterns:', error);
      return this.getEmptyPatterns();
    }
  }

  /**
   * Get videos filtered by watch status
   */
  async getVideosByWatchStatus(
    status: 'unwatched' | 'in-progress' | 'watched',
    limit: number = 50
  ) {
    try {
      const allVideos = await videoEntryRepository.search('', limit * 3); // Get more to filter
      
      return allVideos
        .filter(video => (video.watchStatus || 'unwatched') === status)
        .slice(0, limit);

    } catch (error) {
      console.error('Failed to get videos by watch status:', error);
      return [];
    }
  }

  /**
   * Get recently watched videos
   */
  async getRecentlyWatched(limit: number = 10) {
    try {
      const allVideos = await videoEntryRepository.search('', limit * 2);
      
      return allVideos
        .filter(video => video.lastWatchedAt && video.watchStatus !== 'unwatched')
        .sort((a, b) => {
          const aTime = new Date(a.lastWatchedAt!).getTime();
          const bTime = new Date(b.lastWatchedAt!).getTime();
          return bTime - aTime;
        })
        .slice(0, limit);

    } catch (error) {
      console.error('Failed to get recently watched videos:', error);
      return [];
    }
  }

  /**
   * Mark video as watched manually
   */
  async markAsWatched(youtubeId: string): Promise<boolean> {
    return this.updateWatchStatus({
      youtubeId,
      watchPercent: 100,
      status: 'watched',
      videoDurationSeconds: 0,
      lastUpdatedAt: new Date().toISOString()
    });
  }

  /**
   * Mark video as unwatched (reset progress)
   */
  async markAsUnwatched(youtubeId: string): Promise<boolean> {
    return this.updateWatchStatus({
      youtubeId,
      watchPercent: 0,
      status: 'unwatched',
      videoDurationSeconds: 0,
      lastUpdatedAt: new Date().toISOString()
    });
  }

  /**
   * Calculate watch time recommendations based on patterns
   */
  async getWatchRecommendations(limit: number = 5) {
    try {
      const patterns = await this.getWatchingPatterns();
      const unwatchedVideos = await this.getVideosByWatchStatus('unwatched', limit * 2);
      
      // Simple recommendation: prioritize favorite channels and preferred durations
      const favoriteChannelNames = patterns.favoriteChannels.slice(0, 3).map(c => c.channel);
      
      return unwatchedVideos
        .map(video => ({
          ...video,
          score: this.calculateRecommendationScore(video, favoriteChannelNames, patterns)
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

    } catch (error) {
      console.error('Failed to get watch recommendations:', error);
      return [];
    }
  }

  /**
   * Get empty analytics object
   */
  private getEmptyAnalytics(): WatchAnalytics {
    return {
      totalVideos: 0,
      watchedVideos: 0,
      inProgressVideos: 0,
      unwatchedVideos: 0,
      averageWatchTime: 0,
      totalWatchTime: 0,
      watchedPercentage: 0
    };
  }

  /**
   * Get empty patterns object
   */
  private getEmptyPatterns(): WatchingPattern {
    return {
      favoriteChannels: [],
      preferredDurations: [],
      watchingTimes: [],
      completionRate: 0
    };
  }

  /**
   * Get duration range category for video
   */
  private getDurationRange(durationSeconds: number): string {
    const minutes = Math.floor(durationSeconds / 60);
    
    if (minutes < 5) return 'Very Short (< 5min)';
    if (minutes < 15) return 'Short (5-15min)';
    if (minutes < 30) return 'Medium (15-30min)';
    if (minutes < 60) return 'Long (30-60min)';
    return 'Very Long (60+ min)';
  }

  /**
   * Calculate recommendation score for a video
   */
  private calculateRecommendationScore(
    video: any,
    favoriteChannels: string[],
    patterns: WatchingPattern
  ): number {
    let score = 0;
    
    // Boost for favorite channels
    if (favoriteChannels.includes(video.channelTitle)) {
      score += 10;
    }
    
    // Boost for preferred duration ranges
    const duration = video.durationSeconds || 0;
    const range = this.getDurationRange(duration);
    const durationPref = patterns.preferredDurations.find(d => d.range === range);
    if (durationPref) {
      score += Math.min(5, durationPref.count / 10);
    }
    
    // Boost for newer videos
    const daysOld = (Date.now() - new Date(video.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysOld < 7) score += 3;
    else if (daysOld < 30) score += 1;
    
    return score;
  }
}