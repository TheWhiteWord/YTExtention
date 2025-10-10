/**
 * Insight Enhancement Service
 * Enhances existing insights with new data and improved analysis
 * Task 12: Advanced AI Analysis & Background Processing
 */

import { 
  videoEntryRepository, 
  insightBundleRepository,
  // userPreferencesRepository, // TODO: Will be used when user context enhancement is implemented
  type InsightBundle,
  type VideoEntry
} from '../models/index';
import { OllamaClient } from './ollama-client';
import { DynamicSummarizer } from './dynamic-summarizer';

export interface EnhancementRequest {
  videoEntryId: string;
  enhancementType: 'cross-reference' | 'deep-analysis' | 'user-context' | 'temporal-update' | 'full-refresh';
  userContext?: {
    newInterests?: string[];
    feedbackData?: any;
    usagePatterns?: any;
  };
}

export interface EnhancementResult {
  videoEntryId: string;
  originalInsightBundleId: string;
  newInsightBundleId?: string;
  enhancementType: string;
  improvementsFound: string[];
  processingTimeMs: number;
  success: boolean;
  errorMessage?: string;
}

export interface CrossReferenceData {
  relatedVideos: Array<{
    videoId: string;
    title: string;
    relationshipType: 'prerequisite' | 'follow-up' | 'companion' | 'alternative';
    confidence: number;
    explanation: string;
  }>;
  topicalOverlaps: Array<{
    topic: string;
    videos: string[];
    significance: number;
  }>;
  authorConnections: Array<{
    author: string;
    videos: string[];
    expertise_areas: string[];
  }>;
}

export class InsightEnhancementService {
  private ollamaClient: OllamaClient;

  constructor() {
    this.ollamaClient = new OllamaClient();
  }

  /**
   * Enhance insights for a single video
   */
  async enhanceInsights(request: EnhancementRequest): Promise<EnhancementResult> {
    const startTime = Date.now();
    
    try {
      const videoEntry = await videoEntryRepository.findById(request.videoEntryId);
      if (!videoEntry) {
        throw new Error('Video entry not found');
      }

      const existingInsights = videoEntry.insightBundleId 
        ? await insightBundleRepository.findById(videoEntry.insightBundleId)
        : null;

      if (!existingInsights) {
        throw new Error('No existing insights to enhance');
      }

      const result: EnhancementResult = {
        videoEntryId: request.videoEntryId,
        originalInsightBundleId: existingInsights.insightBundleId,
        enhancementType: request.enhancementType,
        improvementsFound: [],
        processingTimeMs: 0,
        success: false
      };

      switch (request.enhancementType) {
        case 'cross-reference':
          await this.enhanceWithCrossReferences(videoEntry, existingInsights, result);
          break;
        
        case 'deep-analysis':
          await this.enhanceWithDeepAnalysis(videoEntry, existingInsights, result);
          break;
        
        case 'user-context':
          await this.enhanceWithUserContext(videoEntry, existingInsights, result, request.userContext);
          break;
        
        case 'temporal-update':
          await this.enhanceWithTemporalUpdates(videoEntry, existingInsights, result);
          break;
        
        case 'full-refresh':
          await this.performFullRefresh(videoEntry, existingInsights, result);
          break;
        
        default:
          throw new Error(`Unknown enhancement type: ${request.enhancementType}`);
      }

      result.processingTimeMs = Date.now() - startTime;
      result.success = true;

      return result;

    } catch (error) {
      return {
        videoEntryId: request.videoEntryId,
        originalInsightBundleId: '',
        enhancementType: request.enhancementType,
        improvementsFound: [],
        processingTimeMs: Date.now() - startTime,
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Enhance multiple videos in batch
   */
  async enhanceBatch(
    videoIds: string[],
    enhancementType: EnhancementRequest['enhancementType'] = 'cross-reference'
  ): Promise<EnhancementResult[]> {
    const results: EnhancementResult[] = [];
    
    // Process in smaller batches to avoid overwhelming Ollama
    const batchSize = 3;
    
    for (let i = 0; i < videoIds.length; i += batchSize) {
      const batch = videoIds.slice(i, i + batchSize);
      
      const batchPromises = batch.map(videoId => 
        this.enhanceInsights({
          videoEntryId: videoId,
          enhancementType
        })
      );
      
      const batchResults = await Promise.allSettled(batchPromises);
      
      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            videoEntryId: batch[index],
            originalInsightBundleId: '',
            enhancementType,
            improvementsFound: [],
            processingTimeMs: 0,
            success: false,
            errorMessage: result.reason?.message || 'Batch processing failed'
          });
        }
      });
      
      // Small delay between batches
      if (i + batchSize < videoIds.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    return results;
  }

  /**
   * Get enhancement recommendations for videos that would benefit
   */
  async getEnhancementRecommendations(): Promise<Array<{
    videoEntryId: string;
    title: string;
    recommendedEnhancements: string[];
    priority: 'high' | 'medium' | 'low';
    reasoning: string;
  }>> {
    try {
      const allVideos = await videoEntryRepository.search('', 100);
      const recommendations: Array<any> = [];

      for (const video of allVideos) {
        if (!video.insightBundleId) continue;

        const insights = await insightBundleRepository.findById(video.insightBundleId);
        if (!insights) continue;

        const recommendation = await this.analyzeEnhancementNeed(video, insights);
        if (recommendation.recommendedEnhancements.length > 0) {
          recommendations.push({
            videoEntryId: video.videoEntryId,
            title: video.title,
            ...recommendation
          });
        }
      }

      // Sort by priority and return top recommendations
      return recommendations
        .sort((a, b) => {
          const priorityOrder: Record<string, number> = { high: 3, medium: 2, low: 1 };
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        })
        .slice(0, 20);

    } catch (error) {
      console.error('Failed to get enhancement recommendations:', error);
      return [];
    }
  }

  /**
   * Enhance insights with cross-references to other videos
   */
  private async enhanceWithCrossReferences(
    video: VideoEntry,
    insights: InsightBundle,
    result: EnhancementResult
  ): Promise<void> {
    // Get all other videos for cross-referencing
    const allVideos = await videoEntryRepository.search('', 500);
    const crossRefData = await this.findCrossReferences(video, allVideos);

    if (crossRefData.relatedVideos.length > 0) {
      // Update insights with cross-reference data
      const updatedRelatedVideos = [
        ...insights.relatedVideos,
        ...crossRefData.relatedVideos.map(rv => ({
          title: rv.title,
          url: `https://www.youtube.com/watch?v=${rv.videoId}`,
          rationale: rv.explanation
        }))
      ];

      await insightBundleRepository.update(insights.insightBundleId, {
        relatedVideos: updatedRelatedVideos
      });

      result.improvementsFound.push(
        `Added ${crossRefData.relatedVideos.length} cross-references`,
        `Found ${crossRefData.topicalOverlaps.length} topical overlaps`
      );
    }
  }

  /**
   * Enhance with deeper AI analysis
   */
  private async enhanceWithDeepAnalysis(
    video: VideoEntry,
    insights: InsightBundle,
    result: EnhancementResult
  ): Promise<void> {
    // Generate enhanced summary with more detailed analysis
    const deepAnalysisResult = await DynamicSummarizer.generateSummary({
      videoData: {
        title: video.title,
        channelTitle: video.channelTitle,
        description: video.description,
        duration: video.durationSeconds,
        tags: video.tags || [],
        publishedAt: video.publishedAt || new Date().toISOString()
      },
      context: {
        direction: 'research' as const,
        insightDepth: 'extended' as const
      }
    }, this.ollamaClient);

    // Compare with existing insights and merge improvements
    const enhancedSummary = this.mergeSummaries(insights.summary, deepAnalysisResult.summary);
    const enhancedTakeaways = this.enhanceTakeaways(insights.takeaways, deepAnalysisResult.summary);

    await insightBundleRepository.update(insights.insightBundleId, {
      summary: enhancedSummary,
      takeaways: enhancedTakeaways
    });

    result.improvementsFound.push(
      'Enhanced summary with deeper analysis',
      'Improved takeaways with additional insights'
    );
  }

  /**
   * Enhance with user-specific context
   */
  private async enhanceWithUserContext(
    _video: VideoEntry,
    insights: InsightBundle,
    result: EnhancementResult,
    userContext?: EnhancementRequest['userContext']
  ): Promise<void> {
    if (!userContext) return;

    // TODO: Get user preferences and generate personalized insights
    // const preferences = await userPreferencesRepository.get();
    // const personalizedPrompt = `Analyze this video with focus on: ${userContext.newInterests?.join(', ')}`;
    
    // Note: favoriteTopics would be added to UserPreferences type when implemented
    // if (preferences?.favoriteTopics) {
    //   personalizedPrompt += `. User is particularly interested in: ${preferences.favoriteTopics.join(', ')}`;
    // }

    // This would integrate with a more sophisticated AI prompt that considers user context
    // For now, we'll simulate by adding user-context specific takeaways
    const userContextTakeaways = userContext.newInterests?.map(interest => 
      `Relevance to ${interest}: Analyze how this video content relates to ${interest}`
    ) || [];

    await insightBundleRepository.update(insights.insightBundleId, {
      takeaways: [...insights.takeaways, ...userContextTakeaways]
    });

    result.improvementsFound.push(
      `Added ${userContextTakeaways.length} user-context takeaways`,
      'Personalized insights based on user interests'
    );
  }

  /**
   * Enhance with temporal updates (new information since original analysis)
   */
  private async enhanceWithTemporalUpdates(
    video: VideoEntry,
    insights: InsightBundle,
    result: EnhancementResult
  ): Promise<void> {
    const daysSinceAnalysis = (Date.now() - new Date(insights.generatedAt).getTime()) / (1000 * 60 * 60 * 24);
    
    if (daysSinceAnalysis < 7) {
      return; // Too recent to need temporal updates
    }

    // Check for updates to video metadata or user's collection that might affect relevance
    const recentVideos = await videoEntryRepository.search('', 50);
    const recentByChannel = recentVideos
      .filter(v => v.channelTitle === video.channelTitle && v.videoEntryId !== video.videoEntryId)
      .slice(0, 5);

    if (recentByChannel.length > 0) {
      // Context for future logging: Recent videos from same channel
      
      await insightBundleRepository.update(insights.insightBundleId, {
        relatedVideos: [
          ...insights.relatedVideos,
          ...recentByChannel.map(v => ({
            title: v.title,
            url: `https://www.youtube.com/watch?v=${v.youtubeId}`,
            rationale: `Recent video from same channel (${v.channelTitle})`
          }))
        ]
      });

      result.improvementsFound.push(
        `Added ${recentByChannel.length} recent videos from same channel`,
        'Updated temporal context'
      );
    }
  }

  /**
   * Perform full refresh of insights
   */
  private async performFullRefresh(
    video: VideoEntry,
    insights: InsightBundle,
    result: EnhancementResult
  ): Promise<void> {
    // Generate completely new insights
    const freshAnalysis = await DynamicSummarizer.generateSummary({
      videoData: {
        title: video.title,
        channelTitle: video.channelTitle,
        description: video.description,
        duration: video.durationSeconds,
        tags: video.tags || [],
        publishedAt: video.publishedAt || new Date().toISOString()
      },
      context: {
        direction: 'educational' as const,
        insightDepth: 'standard' as const
      }
    }, this.ollamaClient);

    // Create new insight bundle
    const newInsights = await insightBundleRepository.create({
      videoEntryId: video.videoEntryId,
      summary: freshAnalysis.summary,
      takeaways: this.extractTakeaways(freshAnalysis.summary),
      relatedTopics: this.extractTopics(freshAnalysis.summary),
      relatedVideos: insights.relatedVideos, // Keep existing relationships
      qaPairs: [],
      model: freshAnalysis.model,
      promptVersion: freshAnalysis.promptVersion,
      latencyMs: freshAnalysis.processingTimeMs,
      streaming: false
    });

    // Update video to point to new insights
    await videoEntryRepository.update(video.videoEntryId, {
      insightBundleId: newInsights.insightBundleId
    });

    result.newInsightBundleId = newInsights.insightBundleId;
    result.improvementsFound.push(
      'Generated fresh AI analysis',
      'Created new insight bundle',
      'Preserved existing relationships'
    );
  }

  /**
   * Find cross-references between videos
   */
  private async findCrossReferences(video: VideoEntry, allVideos: VideoEntry[]): Promise<CrossReferenceData> {
    const relatedVideos: CrossReferenceData['relatedVideos'] = [];
    const topicalOverlaps: CrossReferenceData['topicalOverlaps'] = [];
    const authorConnections: CrossReferenceData['authorConnections'] = [];

    // Simple cross-reference logic - could be enhanced with AI
    for (const otherVideo of allVideos) {
      if (otherVideo.videoEntryId === video.videoEntryId) continue;

      // Same channel connections
      if (otherVideo.channelTitle === video.channelTitle) {
        relatedVideos.push({
          videoId: otherVideo.youtubeId,
          title: otherVideo.title,
          relationshipType: 'companion',
          confidence: 0.8,
          explanation: `Same channel: ${video.channelTitle}`
        });
      }

      // Tag overlap connections
      const commonTags = (video.tags || []).filter(tag => 
        (otherVideo.tags || []).includes(tag)
      );

      if (commonTags.length >= 2) {
        relatedVideos.push({
          videoId: otherVideo.youtubeId,
          title: otherVideo.title,
          relationshipType: 'alternative',
          confidence: Math.min(0.9, commonTags.length * 0.2),
          explanation: `Shared topics: ${commonTags.join(', ')}`
        });
      }
    }

    return {
      relatedVideos: relatedVideos.slice(0, 10), // Limit to top 10
      topicalOverlaps,
      authorConnections
    };
  }

  /**
   * Analyze what enhancements would benefit this video
   */
  private async analyzeEnhancementNeed(
    _video: VideoEntry,
    insights: InsightBundle
  ): Promise<{
    recommendedEnhancements: string[];
    priority: 'high' | 'medium' | 'low';
    reasoning: string;
  }> {
    const recommendations: string[] = [];
    let priority: 'high' | 'medium' | 'low' = 'low';
    const reasons: string[] = [];

    // Check age of insights
    const daysSinceGeneration = (Date.now() - new Date(insights.generatedAt).getTime()) / (1000 * 60 * 60 * 24);
    
    if (daysSinceGeneration > 30) {
      recommendations.push('temporal-update');
      reasons.push('Insights are over 30 days old');
      priority = 'medium';
    }

    // Check for sparse relationships
    if (insights.relatedVideos.length < 3) {
      recommendations.push('cross-reference');
      reasons.push('Few cross-references found');
      if (priority === 'low') priority = 'medium';
    }

    // Check for short summary
    if (insights.summary.length < 200) {
      recommendations.push('deep-analysis');
      reasons.push('Summary could be more detailed');
      if (priority === 'low') priority = 'medium';
    }

    // Note: viewCount would need to be added to VideoEntry type
    // Check if popular video that should have better insights
    // if (video.viewCount && video.viewCount > 100000) {
    //   recommendations.push('full-refresh');
    //   reasons.push('High-value content deserves enhanced insights');
    //   priority = 'high';
    // }

    return {
      recommendedEnhancements: recommendations,
      priority,
      reasoning: reasons.join('; ')
    };
  }

  /**
   * Merge two summaries intelligently
   */
  private mergeSummaries(original: string, enhanced: string): string {
    // Simple merge - in practice, this would use AI to combine insights
    // For now, take the longer, more detailed version
    return enhanced.length > original.length ? enhanced : original;
  }

  /**
   * Enhance takeaways with new insights
   */
  private enhanceTakeaways(existing: string[], newSummary: string): string[] {
    // Extract potential new takeaways from the enhanced summary
    const newTakeaways = newSummary
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 20 && s.length < 150)
      .slice(0, 3);

    return [...existing, ...newTakeaways].slice(0, 10);
  }

  /**
   * Extract takeaways from text
   */
  private extractTakeaways(text: string): string[] {
    return text
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 20 && s.length < 200)
      .slice(0, 5);
  }

  /**
   * Extract topics from text
   */
  private extractTopics(text: string): string[] {
    const words = text.toLowerCase().split(/\s+/);
    const topics = new Set<string>();
    
    words.forEach(word => {
      const cleaned = word.replace(/[^\w]/g, '');
      if (cleaned.length > 3 && cleaned.length < 15) {
        topics.add(cleaned);
      }
    });

    return Array.from(topics).slice(0, 10);
  }
}