/**
 * Background AI Processor
 * Handles background AI analysis, batch processing, and insight enhancement
 * Task 12: Advanced AI Analysis & Background Processing
 */

import { 
  videoEntryRepository, 
  insightBundleRepository,
  userPreferencesRepository
} from '../models/index';
import { OllamaClient } from './ollama-client';
import { DynamicSummarizer } from './dynamic-summarizer';
import { ConnectionDiscoveryService } from './connection-discovery';

export interface BackgroundProcessingQueue {
  videoEntryId: string;
  youtubeId: string;
  priority: 'low' | 'medium' | 'high';
  processingType: 'initial-analysis' | 'enhancement' | 'reanalysis' | 'connection-discovery';
  queuedAt: string;
  attempts: number;
  maxAttempts: number;
  lastAttemptAt?: string;
  errorMessage?: string;
}

export interface ProcessingResult {
  videoEntryId: string;
  success: boolean;
  processingType: string;
  processingTimeMs: number;
  insightBundleId?: string;
  connectionsFound?: number;
  errorMessage?: string;
  completedAt: string;
}

export interface BatchProcessingConfig {
  maxConcurrentJobs: number;
  processingTimeoutMs: number;
  retryDelayMs: number;
  priorityWeights: {
    high: number;
    medium: number;
    low: number;
  };
}

export class BackgroundAIProcessor {
  private ollamaClient: OllamaClient;
  private connectionService: ConnectionDiscoveryService;
  private processingQueue: BackgroundProcessingQueue[] = [];
  private activeJobs: Map<string, Promise<ProcessingResult>> = new Map();
  private isProcessing: boolean = false;
  
  private config: BatchProcessingConfig = {
    maxConcurrentJobs: 2, // Conservative to avoid overwhelming Ollama
    processingTimeoutMs: 300000, // 5 minutes
    retryDelayMs: 30000, // 30 seconds
    priorityWeights: {
      high: 3,
      medium: 2,
      low: 1
    }
  };

  constructor() {
    this.ollamaClient = new OllamaClient();
    this.connectionService = new ConnectionDiscoveryService();
  }

  /**
   * Add video to background processing queue
   */
  async queueForProcessing(
    videoEntryId: string,
    youtubeId: string,
    processingType: BackgroundProcessingQueue['processingType'],
    priority: BackgroundProcessingQueue['priority'] = 'medium'
  ): Promise<void> {
    // Check if already in queue
    const existingIndex = this.processingQueue.findIndex(
      item => item.videoEntryId === videoEntryId && item.processingType === processingType
    );

    if (existingIndex >= 0) {
      // Update priority if higher
      if (this.getPriorityWeight(priority) > this.getPriorityWeight(this.processingQueue[existingIndex].priority)) {
        this.processingQueue[existingIndex].priority = priority;
      }
      return;
    }

    // Add to queue
    const queueItem: BackgroundProcessingQueue = {
      videoEntryId,
      youtubeId,
      priority,
      processingType,
      queuedAt: new Date().toISOString(),
      attempts: 0,
      maxAttempts: processingType === 'initial-analysis' ? 3 : 2
    };

    this.processingQueue.push(queueItem);
    this.sortQueue();

    // Start processing if not already running
    if (!this.isProcessing) {
      this.startProcessing();
    }

    console.log(`Queued ${processingType} for video ${youtubeId} with priority ${priority}`);
  }

  /**
   * Process videos in background in batches
   */
  async processBatch(
    videos: Array<{ videoEntryId: string; youtubeId: string }>,
    processingType: BackgroundProcessingQueue['processingType'] = 'enhancement'
  ): Promise<ProcessingResult[]> {
    const results: ProcessingResult[] = [];
    
    // Queue all videos
    for (const video of videos) {
      await this.queueForProcessing(
        video.videoEntryId,
        video.youtubeId,
        processingType,
        'low' // Batch processing gets low priority
      );
    }

    // Wait for processing to complete (with timeout)
    const maxWaitTime = videos.length * 60000; // 1 minute per video
    const startTime = Date.now();

    while (this.processingQueue.some(item => videos.some(v => v.videoEntryId === item.videoEntryId))) {
      if (Date.now() - startTime > maxWaitTime) {
        console.warn('Batch processing timeout reached');
        break;
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000)); // Check every second
    }

    return results;
  }

  /**
   * Enhance existing insights for all videos
   */
  async enhanceAllInsights(): Promise<ProcessingResult[]> {
    try {
      console.log('Starting bulk insight enhancement...');
      
      // Get all videos that have insights
      const allVideos = await videoEntryRepository.search('', 1000);
      const videosWithInsights = allVideos.filter(video => video.insightBundleId);

      // Process in smaller batches to avoid overwhelming the system
      const batchSize = 10;
      const results: ProcessingResult[] = [];

      for (let i = 0; i < videosWithInsights.length; i += batchSize) {
        const batch = videosWithInsights.slice(i, i + batchSize);
        const batchResults = await this.processBatch(
          batch.map(v => ({ videoEntryId: v.videoEntryId, youtubeId: v.youtubeId })),
          'enhancement'
        );
        results.push(...batchResults);

        // Small delay between batches
        if (i + batchSize < videosWithInsights.length) {
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }

      console.log(`Enhanced insights for ${results.length} videos`);
      return results;

    } catch (error) {
      console.error('Bulk insight enhancement failed:', error);
      return [];
    }
  }

  /**
   * Discover connections for all videos
   */
  async discoverAllConnections(): Promise<ProcessingResult[]> {
    try {
      console.log('Starting bulk connection discovery...');
      
      const allVideos = await videoEntryRepository.search('', 1000);
      
      // Process all videos for connection discovery
      const results: ProcessingResult[] = [];
      for (const video of allVideos) {
        await this.queueForProcessing(
          video.videoEntryId,
          video.youtubeId,
          'connection-discovery',
          'low'
        );
      }

      return results;

    } catch (error) {
      console.error('Bulk connection discovery failed:', error);
      return [];
    }
  }

  /**
   * Process videos that failed previously
   */
  async reprocessFailures(): Promise<ProcessingResult[]> {
    try {
      // Find videos without insights (potential failures)
      const allVideos = await videoEntryRepository.search('', 1000);
      const videosWithoutInsights = allVideos.filter(video => 
        !video.insightBundleId && 
        // Only reprocess if video is older than 1 hour (avoid processing new captures)
        (Date.now() - new Date(video.createdAt).getTime()) > 3600000
      );

      console.log(`Reprocessing ${videosWithoutInsights.length} videos without insights`);

      const results: ProcessingResult[] = [];
      for (const video of videosWithoutInsights) {
        await this.queueForProcessing(
          video.videoEntryId,
          video.youtubeId,
          'reanalysis',
          'medium'
        );
      }

      return results;

    } catch (error) {
      console.error('Reprocessing failures failed:', error);
      return [];
    }
  }

  /**
   * Get processing queue status
   */
  getQueueStatus(): {
    queueLength: number;
    activeJobs: number;
    byPriority: Record<string, number>;
    byType: Record<string, number>;
  } {
    const byPriority: Record<string, number> = { high: 0, medium: 0, low: 0 };
    const byType: Record<string, number> = {};

    this.processingQueue.forEach(item => {
      byPriority[item.priority]++;
      byType[item.processingType] = (byType[item.processingType] || 0) + 1;
    });

    return {
      queueLength: this.processingQueue.length,
      activeJobs: this.activeJobs.size,
      byPriority,
      byType
    };
  }

  /**
   * Clear processing queue (for debugging/maintenance)
   */
  clearQueue(): void {
    this.processingQueue.length = 0;
    console.log('Processing queue cleared');
  }

  /**
   * Start the main processing loop
   */
  private async startProcessing(): Promise<void> {
    if (this.isProcessing) {
      return;
    }

    this.isProcessing = true;
    console.log('Background AI processing started');

    while (this.processingQueue.length > 0 || this.activeJobs.size > 0) {
      try {
        // Start new jobs if we have capacity
        while (this.activeJobs.size < this.config.maxConcurrentJobs && this.processingQueue.length > 0) {
          const nextItem = this.processingQueue.shift()!;
          
          // Check if we should retry failed attempts
          if (nextItem.attempts > 0 && nextItem.lastAttemptAt) {
            const timeSinceLastAttempt = Date.now() - new Date(nextItem.lastAttemptAt).getTime();
            if (timeSinceLastAttempt < this.config.retryDelayMs) {
              // Put back in queue for later
              this.processingQueue.push(nextItem);
              continue;
            }
          }

          // Start processing this item
          const jobKey = `${nextItem.videoEntryId}-${nextItem.processingType}`;
          const jobPromise = this.processItem(nextItem);
          this.activeJobs.set(jobKey, jobPromise);

          // Clean up when job completes
          jobPromise.finally(() => {
            this.activeJobs.delete(jobKey);
          });
        }

        // Wait for at least one job to complete
        if (this.activeJobs.size > 0) {
          await Promise.race(Array.from(this.activeJobs.values()));
        }

        // Small delay to prevent busy loop
        await new Promise(resolve => setTimeout(resolve, 100));

      } catch (error) {
        console.error('Error in processing loop:', error);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    this.isProcessing = false;
    console.log('Background AI processing stopped');
  }

  /**
   * Process a single queue item
   */
  private async processItem(item: BackgroundProcessingQueue): Promise<ProcessingResult> {
    const startTime = Date.now();
    
    try {
      item.attempts++;
      item.lastAttemptAt = new Date().toISOString();

      let result: ProcessingResult;

      switch (item.processingType) {
        case 'initial-analysis':
        case 'reanalysis':
          result = await this.performAIAnalysis(item);
          break;
        case 'enhancement':
          result = await this.enhanceExistingInsights(item);
          break;
        case 'connection-discovery':
          result = await this.discoverConnections(item);
          break;
        default:
          throw new Error(`Unknown processing type: ${item.processingType}`);
      }

      result.processingTimeMs = Date.now() - startTime;
      console.log(`Completed ${item.processingType} for ${item.youtubeId} in ${result.processingTimeMs}ms`);
      
      return result;

    } catch (error) {
      const processingTimeMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      console.error(`Failed ${item.processingType} for ${item.youtubeId}:`, error);

      // Retry if we haven't exceeded max attempts
      if (item.attempts < item.maxAttempts) {
        item.errorMessage = errorMessage;
        this.processingQueue.push(item);
        this.sortQueue();
      }

      return {
        videoEntryId: item.videoEntryId,
        success: false,
        processingType: item.processingType,
        processingTimeMs,
        errorMessage,
        completedAt: new Date().toISOString()
      };
    }
  }

  /**
   * Perform AI analysis for a video
   */
  private async performAIAnalysis(item: BackgroundProcessingQueue): Promise<ProcessingResult> {
    const videoEntry = await videoEntryRepository.findById(item.videoEntryId);
    if (!videoEntry) {
      throw new Error('Video not found');
    }

    // Get user preferences
    const preferences = await userPreferencesRepository.get();
    const insightDepth = preferences?.aiInsightDepth || 'standard';

    // Generate summary using DynamicSummarizer
    const summaryResult = await DynamicSummarizer.generateSummary({
      videoData: {
        title: videoEntry.title,
        channelTitle: videoEntry.channelTitle,
        description: videoEntry.description,
        duration: videoEntry.durationSeconds,
        tags: videoEntry.tags || [],
        publishedAt: videoEntry.publishedAt || new Date().toISOString()
      },
      context: {
        direction: 'educational' as const,
        insightDepth: insightDepth as 'concise' | 'standard' | 'extended'
      }
    }, this.ollamaClient);

    // Create or update insight bundle
    const insightInput = {
      videoEntryId: item.videoEntryId,
      summary: summaryResult.summary,
      takeaways: this.extractTakeaways(summaryResult.summary),
      relatedTopics: this.extractTopics(summaryResult.summary),
      relatedVideos: [],
      qaPairs: [],
      model: summaryResult.model,
      promptVersion: summaryResult.promptVersion,
      latencyMs: summaryResult.processingTimeMs,
      streaming: false
    };

    const insightBundle = await insightBundleRepository.create(insightInput);

    // Link to video
    await videoEntryRepository.update(item.videoEntryId, {
      insightBundleId: insightBundle.insightBundleId
    });

    return {
      videoEntryId: item.videoEntryId,
      success: true,
      processingType: item.processingType,
      processingTimeMs: 0, // Will be set by caller
      insightBundleId: insightBundle.insightBundleId,
      completedAt: new Date().toISOString()
    };
  }

  /**
   * Enhance existing insights
   */
  private async enhanceExistingInsights(item: BackgroundProcessingQueue): Promise<ProcessingResult> {
    // For now, just regenerate insights
    return this.performAIAnalysis(item);
  }

  /**
   * Discover connections for a video
   */
  private async discoverConnections(item: BackgroundProcessingQueue): Promise<ProcessingResult> {
    const connections = await this.connectionService.findConnections(item.videoEntryId, 10);
    
    return {
      videoEntryId: item.videoEntryId,
      success: true,
      processingType: item.processingType,
      processingTimeMs: 0, // Will be set by caller
      connectionsFound: connections.length,
      completedAt: new Date().toISOString()
    };
  }

  /**
   * Sort queue by priority
   */
  private sortQueue(): void {
    this.processingQueue.sort((a, b) => {
      const priorityDiff = this.getPriorityWeight(b.priority) - this.getPriorityWeight(a.priority);
      if (priorityDiff !== 0) return priorityDiff;
      
      // Secondary sort by queue time (FIFO within same priority)
      return new Date(a.queuedAt).getTime() - new Date(b.queuedAt).getTime();
    });
  }

  /**
   * Get numeric weight for priority
   */
  private getPriorityWeight(priority: BackgroundProcessingQueue['priority']): number {
    return this.config.priorityWeights[priority];
  }

  /**
   * Extract takeaways from summary text
   */
  private extractTakeaways(summary: string): string[] {
    const sentences = summary.split(/[.!?]+/);
    return sentences
      .map(s => s.trim())
      .filter(s => s.length > 20 && s.length < 200)
      .slice(0, 5);
  }

  /**
   * Extract topics from summary text
   */
  private extractTopics(summary: string): string[] {
    const words = summary.toLowerCase().split(/\s+/);
    const topics = new Set<string>();
    
    words.forEach(word => {
      const cleaned = word.replace(/[^\w]/g, '');
      if (cleaned.length > 3 && cleaned.length < 20) {
        topics.add(cleaned);
      }
    });

    return Array.from(topics).slice(0, 10);
  }
}