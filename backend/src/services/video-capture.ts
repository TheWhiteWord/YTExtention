/**
 * Video Capture Service
 * Handles the complete video capture workflow with AI integration
 * Task 9: AI-Enhanced Video Capture Workflow
 */

import { 
  videoEntryRepository, 
  collectionRepository,
  videoCollectionLinkRepository,
  insightBundleRepository,
  refreshLedgerRepository,
  userPreferencesRepository,
  type CreateVideoEntryInput,
  type CreateInsightBundleInput
} from '../models/index';
import { OllamaClient } from './ollama-client';
import { DynamicSummarizer } from './dynamic-summarizer';
import { ConnectionDiscoveryService } from './connection-discovery';

import { DuplicateDetectionService } from './duplicate-detection';


export interface VideoCaptureRequest {
  youtubeId: string;
  canonicalUrl: string;
  collectedAt: string;
  collections: string[];
  notes?: string;
  tags?: string[];
}

export interface VideoMetadata {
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

export interface CaptureResult {
  videoEntryId: string;
  youtubeId: string;
  createdAt: string;
  alreadyExisted: boolean;
  insightBundleId?: string;
  aiProcessingStarted: boolean;
  suggestedConnections?: Array<{
    videoEntryId: string;
    title: string;
    confidence: number;
    reason: string;
  }>;
}

export interface AIProcessingProgress {
  stage: 'extracting' | 'analyzing' | 'generating-insights' | 'finding-connections' | 'complete';
  progress: number;
  message: string;
  estimatedTimeRemaining?: number;
}

export class VideoCaptureService {
  private ollamaClient: OllamaClient;
  private connectionService: ConnectionDiscoveryService;
  private duplicateDetectionService: DuplicateDetectionService;

  constructor() {
    this.ollamaClient = new OllamaClient();
    this.connectionService = new ConnectionDiscoveryService();
    this.duplicateDetectionService = new DuplicateDetectionService();
  }

  /**
   * Main video capture workflow
   */
  async captureVideo(
    request: VideoCaptureRequest,
    metadata?: VideoMetadata,
    progressCallback?: (progress: AIProcessingProgress) => void
  ): Promise<CaptureResult> {
    try {
      progressCallback?.({
        stage: 'extracting',
        progress: 10,
        message: 'Checking for existing video...'
      });

      // Check for duplicates using enhanced duplicate detection
      const duplicateCheck = await this.duplicateDetectionService.checkForDuplicate(request.youtubeId);
      if (duplicateCheck.isDuplicate && duplicateCheck.existingVideo) {
        // Use duplicate detection service to merge data
        await this.duplicateDetectionService.mergeVideoData({
          existingVideoId: duplicateCheck.existingVideo.videoEntryId,
          newNotes: request.notes,
          newTags: request.tags,
          newCollections: request.collections,
          mergeStrategy: 'append'
        });
        
        // Find connections for existing video
        const connections = await this.findSuggestedConnections(duplicateCheck.existingVideo.videoEntryId);
        
        return {
          videoEntryId: duplicateCheck.existingVideo.videoEntryId,
          youtubeId: duplicateCheck.existingVideo.youtubeId,
          createdAt: duplicateCheck.existingVideo.createdAt,
          alreadyExisted: true,
          insightBundleId: duplicateCheck.existingVideo.insightBundleId || undefined,
          aiProcessingStarted: false,
          suggestedConnections: connections
        };
      }

      progressCallback?.({
        stage: 'extracting',
        progress: 30,
        message: 'Creating video entry...'
      });

      // Create new video entry
      const videoInput: CreateVideoEntryInput = {
        youtubeId: request.youtubeId,
        canonicalUrl: request.canonicalUrl,
        title: metadata?.title || `YouTube Video ${request.youtubeId}`,
        channelTitle: metadata?.channelTitle || 'Unknown Channel',
        description: metadata?.description || '',
        publishedAt: metadata?.publishedAt || new Date().toISOString(),
        durationSeconds: metadata?.durationSeconds || 0,
        thumbnailUrl: metadata?.thumbnailUrl || `https://i.ytimg.com/vi/${request.youtubeId}/maxresdefault.jpg`,
        tags: [...(metadata?.tags || []), ...(request.tags || [])],
        notes: request.notes || ''
      };

      const videoEntry = await videoEntryRepository.create(videoInput);

      progressCallback?.({
        stage: 'extracting',
        progress: 50,
        message: 'Adding to collections...'
      });

      // Add to collections
      await this.addToCollections(videoEntry.videoEntryId, request.collections);

      progressCallback?.({
        stage: 'analyzing',
        progress: 60,
        message: 'Starting AI analysis...'
      });

      // Start background AI processing
      const aiProcessingPromise = this.processWithAI(
        videoEntry.videoEntryId,
        videoInput,
        metadata,
        progressCallback
      );

      // Don't wait for AI processing - return immediately for better UX
      const result: CaptureResult = {
        videoEntryId: videoEntry.videoEntryId,
        youtubeId: videoEntry.youtubeId,
        createdAt: videoEntry.createdAt,
        alreadyExisted: false,
        aiProcessingStarted: true
      };

      // Continue AI processing in background
      aiProcessingPromise.then(async (insightBundleId) => {
        if (insightBundleId) {
          // Update video entry with insight bundle
          await videoEntryRepository.update(videoEntry.videoEntryId, {
            insightBundleId
          });

          // Find suggested connections after AI analysis
          const connections = await this.findSuggestedConnections(videoEntry.videoEntryId);
          
          // Notify about completion (could send message to popup if still open)
          this.notifyAIProcessingComplete(videoEntry.videoEntryId, insightBundleId, connections);
        }
      }).catch(error => {
        console.error('Background AI processing failed:', error);
        this.notifyAIProcessingError(videoEntry.videoEntryId, error);
      });

      return result;

    } catch (error) {
      console.error('Video capture failed:', error);
      throw new Error(`Failed to capture video: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Process video with AI to generate insights
   */
  private async processWithAI(
    videoEntryId: string,
    videoData: CreateVideoEntryInput,
    _metadata?: VideoMetadata, // Additional metadata for future use
    progressCallback?: (progress: AIProcessingProgress) => void
  ): Promise<string | null> {
    try {
      progressCallback?.({
        stage: 'analyzing',
        progress: 70,
        message: 'Analyzing video content...'
      });

      // Get user preferences for personalized analysis
      const preferences = await userPreferencesRepository.get();
      
      progressCallback?.({
        stage: 'generating-insights',
        progress: 80,
        message: 'Generating AI insights...'
      });

      // Generate insights using dynamic summarizer
      const insightDepth = preferences?.aiInsightDepth || 'standard';
      const summaryResult = await DynamicSummarizer.generateSummary({
        videoData: {
          title: videoData.title,
          channelTitle: videoData.channelTitle,
          description: videoData.description,
          duration: videoData.durationSeconds,
          tags: videoData.tags || [],
          publishedAt: videoData.publishedAt
        },
        context: {
          direction: 'educational' as const,
          insightDepth: insightDepth as 'concise' | 'standard' | 'extended',
          userPreferences: {
            favoriteTopics: [],
            learningStyle: 'reading' as const,
            experienceLevel: 'intermediate' as const
          }
        }
      }, this.ollamaClient);

      if (!summaryResult.summary) {
        throw new Error('Failed to generate AI insights');
      }

      // Create insight bundle
      const insightInput: CreateInsightBundleInput = {
        videoEntryId,
        summary: summaryResult.summary,
        takeaways: this.extractTakeaways([{ direction: 'educational', content: summaryResult.summary }]),
        relatedTopics: this.extractTopics([{ direction: 'educational', content: summaryResult.summary }]),
        relatedVideos: [], // Will be populated by connection discovery
        qaPairs: this.generateQAPairs([{ direction: 'educational', content: summaryResult.summary }]),
        model: summaryResult.model,
        promptVersion: summaryResult.promptVersion,
        latencyMs: summaryResult.processingTimeMs,
        streaming: false
      };

      const insightBundle = await insightBundleRepository.create(insightInput);

      progressCallback?.({
        stage: 'finding-connections',
        progress: 90,
        message: 'Finding connections to existing videos...'
      });

      // Record this processing for learning (placeholder - will implement when API is available)
      // await this.learningEngine.recordAIInteraction(videoEntryId, {
      //   interactionType: 'insight_generation',
      //   aiResponse: insightInput.summary,
      //   userSatisfaction: null,
      //   context: contentForAnalysis,
      //   timestamp: new Date().toISOString()
      // });

      progressCallback?.({
        stage: 'complete',
        progress: 100,
        message: 'AI analysis complete!'
      });

      return insightBundle.insightBundleId;

    } catch (error) {
      console.error('AI processing failed:', error);
      progressCallback?.({
        stage: 'complete',
        progress: 100,
        message: 'AI analysis failed, but video was saved successfully.'
      });
      return null;
    }
  }

  /**
   * Find suggested connections to existing videos
   */
  private async findSuggestedConnections(videoEntryId: string): Promise<Array<{
    videoEntryId: string;
    title: string;
    confidence: number;
    reason: string;
  }>> {
    try {
      const connections = await this.connectionService.findConnections(videoEntryId, 5);

      return connections.map(conn => ({
        videoEntryId: conn.targetVideoId,
        title: 'Video Title', // Will be populated from video metadata
        confidence: conn.confidence,
        reason: conn.rationale
      }));
    } catch (error) {
      console.warn('Connection discovery failed:', error);
      return [];
    }
  }



  /**
   * Add video to specified collections
   */
  private async addToCollections(videoEntryId: string, collectionNames: string[]): Promise<void> {
    for (const collectionName of collectionNames) {
      try {
        // Find or create collection
        let collection = await collectionRepository.findByName(collectionName);
        if (!collection) {
          collection = await collectionRepository.create({
            name: collectionName,
            description: `Auto-created collection for ${collectionName}`,
            color: this.generateCollectionColor(collectionName)
          });
        }

        // Add video to collection (repository handles duplicates)
        await videoCollectionLinkRepository.addVideoToCollection({
          videoEntryId,
          collectionId: collection.collectionId
        });
      } catch (error) {
        console.warn(`Failed to add video to collection ${collectionName}:`, error);
      }
    }
  }

  /**
   * Extract key takeaways from AI summaries
   */
  private extractTakeaways(summaries: Array<{ direction: string; content: string }>): string[] {
    const takeaways: string[] = [];
    
    summaries.forEach(summary => {
      // Simple extraction - look for bullet points or numbered items
      const lines = summary.content.split('\n');
      lines.forEach(line => {
        const cleaned = line.trim();
        if (cleaned.match(/^[-•*]\s+/) || cleaned.match(/^\d+\.\s+/)) {
          takeaways.push(cleaned.replace(/^[-•*\d\.]\s+/, ''));
        }
      });
    });

    return takeaways.slice(0, 10); // Limit to top 10 takeaways
  }

  /**
   * Extract topics from AI summaries
   */
  private extractTopics(summaries: Array<{ direction: string; content: string }>): string[] {
    const topics: Set<string> = new Set();
    
    summaries.forEach(summary => {
      // Simple topic extraction - look for capitalized terms and common patterns
      const words = summary.content.split(/\s+/);
      words.forEach(word => {
        const cleaned = word.replace(/[^\w\s]/g, '');
        if (cleaned.length > 2 && /^[A-Z]/.test(cleaned)) {
          topics.add(cleaned.toLowerCase());
        }
      });
    });

    return Array.from(topics).slice(0, 20); // Limit to 20 topics
  }

  /**
   * Generate Q&A pairs from summaries
   */
  private generateQAPairs(summaries: Array<{ direction: string; content: string }>): Array<{
    question: string;
    answer: string;
  }> {
    const pairs: Array<{ question: string; answer: string }> = [];
    
    // Simple Q&A generation based on summary content
    summaries.forEach(summary => {
      if (summary.direction === 'educational') {
        pairs.push({
          question: `What is the main topic of this video?`,
          answer: summary.content.split('\n')[0] || 'Educational content'
        });
      }
    });

    return pairs.slice(0, 5); // Limit to 5 Q&A pairs
  }

  /**
   * Generate a consistent color for collection names
   */
  private generateCollectionColor(name: string): string {
    const colors = [
      '#3B82F6', // blue
      '#10B981', // green  
      '#F59E0B', // yellow
      '#EF4444', // red
      '#8B5CF6', // purple
      '#06B6D4', // cyan
      '#F97316', // orange
      '#84CC16', // lime
    ];
    
    // Simple hash to pick consistent color
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    return colors[Math.abs(hash) % colors.length];
  }

  /**
   * Notify about AI processing completion
   */
  private notifyAIProcessingComplete(
    videoEntryId: string,
    insightBundleId: string,
    connections: Array<{ videoEntryId: string; title: string; confidence: number; reason: string }>
  ): void {
    // Could send message to popup if it's still open
    try {
      chrome.runtime.sendMessage({
        kind: 'background.insight.progress',
        payload: {
          videoEntryId,
          stage: 'complete',
          updatedAt: new Date().toISOString(),
          insightBundleId,
          suggestedConnections: connections
        }
      });
    } catch (error) {
      // Popup might be closed - that's okay
      console.log('AI processing complete for video:', videoEntryId);
    }
  }

  /**
   * Notify about AI processing errors
   */
  private notifyAIProcessingError(videoEntryId: string, error: any): void {
    try {
      chrome.runtime.sendMessage({
        kind: 'background.insight.error',
        payload: {
          videoEntryId,
          error: error.message || 'AI processing failed',
          timestamp: new Date().toISOString()
        }
      });
    } catch (e) {
      console.error('AI processing failed for video:', videoEntryId, error);
    }
  }

  /**
   * Refresh insights for an existing video
   */
  async refreshInsights(
    videoEntryId: string,
    progressCallback?: (progress: AIProcessingProgress) => void
  ): Promise<string | null> {
    try {
      // Check refresh quota
      const canRefresh = await refreshLedgerRepository.canRefresh(videoEntryId, 3);
      if (!canRefresh.allowed) {
        throw new Error(`Refresh quota exceeded. Next refresh available at: ${canRefresh.nextAllowedAt}`);
      }

      // Record refresh attempt
      await refreshLedgerRepository.recordRefresh(videoEntryId);

      // Get existing video data
      const videoEntry = await videoEntryRepository.findById(videoEntryId);
      if (!videoEntry) {
        throw new Error('Video not found');
      }

      // Regenerate insights
      const insightBundleId = await this.processWithAI(
        videoEntryId,
        videoEntry as CreateVideoEntryInput,
        undefined,
        progressCallback
      );

      if (insightBundleId) {
        // Update video entry
        await videoEntryRepository.update(videoEntryId, {
          insightBundleId
        });

        // Note: Regeneration count tracking would be added to repository later
        console.log('Insights refreshed for video:', videoEntryId);
      }

      return insightBundleId;

    } catch (error) {
      console.error('Insight refresh failed:', error);
      throw error;
    }
  }
}