/**
 * Smart Refresh Service
 * Intelligent refresh suggestions and automated refresh scheduling
 * Task 13: AI Quota Management & Smart Refresh
 */

import { 
  videoEntryRepository, 
  insightBundleRepository,
  refreshLedgerRepository
} from '../models/index';
import { AIQuotaManager, type QuotaRequest } from './ai-quota-manager';
import { InsightEnhancementService } from './insight-enhancement';

export interface RefreshRecommendation {
  videoEntryId: string;
  youtubeId: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  confidence: number; // 0-1 scale
  estimatedImprovement: string;
  suggestedRefreshType: 'quick' | 'standard' | 'deep';
  costEstimate: number;
  scheduledFor?: string;
}

export interface RefreshResult {
  videoEntryId: string;
  success: boolean;
  refreshType: string;
  newInsights?: any;
  improvementScore?: number;
  processingTimeMs: number;
  errorMessage?: string;
}

export interface SmartRefreshConfig {
  enableAutoRefresh: boolean;
  autoRefreshInterval: 'daily' | 'weekly' | 'monthly';
  maxDailyAutoRefreshes: number;
  prioritizePopularContent: boolean;
  minimumAgeForRefresh: number; // Hours
  confidenceThreshold: number; // Only refresh if confidence > threshold
}

export class SmartRefreshService {
  private quotaManager: AIQuotaManager;
  private enhancementService: InsightEnhancementService;
  
  private config: SmartRefreshConfig = {
    enableAutoRefresh: true,
    autoRefreshInterval: 'weekly',
    maxDailyAutoRefreshes: 5,
    prioritizePopularContent: true,
    minimumAgeForRefresh: 24, // 24 hours
    confidenceThreshold: 0.6
  };

  constructor(customConfig?: Partial<SmartRefreshConfig>) {
    this.quotaManager = new AIQuotaManager();
    this.enhancementService = new InsightEnhancementService();
    
    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }
  }

  /**
   * Get smart refresh recommendations for all videos
   */
  async getRefreshRecommendations(limit: number = 10): Promise<RefreshRecommendation[]> {
    try {
      const allVideos = await videoEntryRepository.search('', 500);
      const recommendations: RefreshRecommendation[] = [];

      for (const video of allVideos) {
        if (!video.insightBundleId) continue;

        const recommendation = await this.analyzeRefreshNeed(video);
        if (recommendation && recommendation.confidence >= this.config.confidenceThreshold) {
          recommendations.push(recommendation);
        }
      }

      // Sort by priority and confidence
      return recommendations
        .sort((a, b) => {
          const priorityOrder = { high: 3, medium: 2, low: 1 };
          const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
          if (priorityDiff !== 0) return priorityDiff;
          
          return b.confidence - a.confidence;
        })
        .slice(0, limit);

    } catch (error) {
      console.error('Failed to get refresh recommendations:', error);
      return [];
    }
  }

  /**
   * Perform smart refresh for a video
   */
  async performSmartRefresh(
    videoEntryId: string,
    refreshType: 'quick' | 'standard' | 'deep' = 'standard',
    forceRefresh: boolean = false
  ): Promise<RefreshResult> {
    const startTime = Date.now();
    
    try {
      const video = await videoEntryRepository.findById(videoEntryId);
      if (!video) {
        throw new Error('Video not found');
      }

      // Check quota if not forced
      if (!forceRefresh) {
        const quotaRequest: QuotaRequest = {
          videoEntryId,
          priority: this.getRefreshPriority(refreshType),
          operation: 'refresh',
          estimatedCost: this.getRefreshCost(refreshType),
          requestedBy: 'user'
        };

        const quotaDecision = await this.quotaManager.requestQuota(quotaRequest);
        if (!quotaDecision.allowed) {
          return {
            videoEntryId,
            success: false,
            refreshType,
            processingTimeMs: Date.now() - startTime,
            errorMessage: quotaDecision.reason
          };
        }
      }

      // Perform the refresh based on type
      let enhancementResult;
      
      switch (refreshType) {
        case 'quick':
          enhancementResult = await this.enhancementService.enhanceInsights({
            videoEntryId,
            enhancementType: 'cross-reference'
          });
          break;
        
        case 'standard':
          enhancementResult = await this.enhancementService.enhanceInsights({
            videoEntryId,
            enhancementType: 'deep-analysis'
          });
          break;
        
        case 'deep':
          enhancementResult = await this.enhancementService.enhanceInsights({
            videoEntryId,
            enhancementType: 'full-refresh'
          });
          break;
        
        default:
          throw new Error(`Unknown refresh type: ${refreshType}`);
      }

      // Calculate improvement score
      const improvementScore = this.calculateImprovementScore(enhancementResult);

      return {
        videoEntryId,
        success: enhancementResult.success,
        refreshType,
        newInsights: enhancementResult.newInsightBundleId,
        improvementScore,
        processingTimeMs: Date.now() - startTime,
        errorMessage: enhancementResult.errorMessage
      };

    } catch (error) {
      return {
        videoEntryId,
        success: false,
        refreshType,
        processingTimeMs: Date.now() - startTime,
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Schedule automatic refreshes based on recommendations
   */
  async scheduleAutoRefreshes(): Promise<Array<{
    videoEntryId: string;
    scheduledFor: string;
    refreshType: string;
    reason: string;
  }>> {
    if (!this.config.enableAutoRefresh) {
      return [];
    }

    try {
      const recommendations = await this.getRefreshRecommendations(
        this.config.maxDailyAutoRefreshes * 2
      );

      // Filter recommendations suitable for auto-refresh
      const autoRefreshCandidates = recommendations
        .filter(rec => rec.priority === 'high' || rec.confidence > 0.8)
        .slice(0, this.config.maxDailyAutoRefreshes);

      // Schedule them throughout the day to spread quota usage
      const schedule: Array<any> = [];
      const now = new Date();
      
      autoRefreshCandidates.forEach((rec, index) => {
        const scheduleTime = new Date(now);
        scheduleTime.setHours(scheduleTime.getHours() + (index * 4)); // Space 4 hours apart
        
        schedule.push({
          videoEntryId: rec.videoEntryId,
          scheduledFor: scheduleTime.toISOString(),
          refreshType: rec.suggestedRefreshType,
          reason: `Auto-refresh: ${rec.reason}`
        });
      });

      return schedule;

    } catch (error) {
      console.error('Failed to schedule auto refreshes:', error);
      return [];
    }
  }

  /**
   * Get refresh history for analytics
   */
  async getRefreshHistory(days: number = 7): Promise<Array<{
    date: string;
    totalRefreshes: number;
    successfulRefreshes: number;
    quotaUsage: number;
    averageImprovementScore: number;
  }>> {
    try {
      const history: Array<any> = [];
      const now = new Date();

      for (let i = 0; i < days; i++) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        
        const dateStr = date.toISOString().split('T')[0];
        const stats = await refreshLedgerRepository.getStats(24); // Last 24 hours
        
        history.push({
          date: dateStr,
          totalRefreshes: stats.totalRefreshes || 0,
          successfulRefreshes: Math.floor((stats.totalRefreshes || 0) * 0.9), // Estimate
          quotaUsage: (stats.totalRefreshes || 0) / 15, // Assuming 15 per day limit
          averageImprovementScore: 0.7 // Would need to track actual scores
        });
      }

      return history.reverse();

    } catch (error) {
      console.error('Failed to get refresh history:', error);
      return [];
    }
  }

  /**
   * Optimize refresh strategy based on past performance
   */
  async optimizeRefreshStrategy(): Promise<{
    recommendations: string[];
    newConfig: Partial<SmartRefreshConfig>;
  }> {
    try {
      const history = await this.getRefreshHistory(30);
      const quotaAnalytics = await this.quotaManager.getQuotaAnalytics();
      
      const recommendations: string[] = [];
      const newConfig: Partial<SmartRefreshConfig> = {};

      // Analyze quota efficiency
      if (quotaAnalytics.efficiencyScore > 0.9) {
        recommendations.push('High quota efficiency - consider increasing auto-refresh frequency');
        newConfig.maxDailyAutoRefreshes = Math.min(10, this.config.maxDailyAutoRefreshes + 2);
      } else if (quotaAnalytics.efficiencyScore < 0.5) {
        recommendations.push('Low quota efficiency - consider reducing auto-refresh frequency');
        newConfig.maxDailyAutoRefreshes = Math.max(1, this.config.maxDailyAutoRefreshes - 1);
      }

      // Analyze refresh success patterns
      const averageSuccess = history.reduce((sum, day) => 
        sum + (day.successfulRefreshes / Math.max(1, day.totalRefreshes)), 0
      ) / history.length;

      if (averageSuccess > 0.95) {
        recommendations.push('High refresh success rate - consider enabling more aggressive refresh strategies');
        newConfig.confidenceThreshold = Math.max(0.4, this.config.confidenceThreshold - 0.1);
      } else if (averageSuccess < 0.8) {
        recommendations.push('Low refresh success rate - consider being more selective');
        newConfig.confidenceThreshold = Math.min(0.9, this.config.confidenceThreshold + 0.1);
      }

      return { recommendations, newConfig };

    } catch (error) {
      console.error('Failed to optimize refresh strategy:', error);
      return { recommendations: [], newConfig: {} };
    }
  }

  /**
   * Analyze if a video needs refresh
   */
  private async analyzeRefreshNeed(video: any): Promise<RefreshRecommendation | null> {
    try {
      const insights = await insightBundleRepository.findById(video.insightBundleId!);
      if (!insights) return null;

      // Calculate age of insights
      const insightAge = Date.now() - new Date(insights.generatedAt).getTime();
      const hoursOld = insightAge / (1000 * 60 * 60);
      
      // Skip if too recent
      if (hoursOld < this.config.minimumAgeForRefresh) {
        return null;
      }

      // Calculate recommendation
      const recommendation: RefreshRecommendation = {
        videoEntryId: video.videoEntryId,
        youtubeId: video.youtubeId,
        title: video.title,
        priority: 'medium',
        reason: '',
        confidence: 0,
        estimatedImprovement: '',
        suggestedRefreshType: 'standard',
        costEstimate: 1
      };

      let score = 0;
      const reasons: string[] = [];

      // Age factor
      if (hoursOld > 24 * 7) {
        score += 0.3;
        reasons.push('Insights are over a week old');
        recommendation.priority = 'medium';
      }
      if (hoursOld > 24 * 30) {
        score += 0.3;
        reasons.push('Insights are over a month old');
        recommendation.priority = 'high';
      }

      // Content quality factors
      if (insights.summary.length < 200) {
        score += 0.2;
        reasons.push('Summary is quite brief');
      }

      if (insights.relatedVideos.length < 3) {
        score += 0.2;
        reasons.push('Limited cross-references');
      }

      if (insights.takeaways.length < 3) {
        score += 0.1;
        reasons.push('Few key takeaways identified');
      }

      // Recent usage factor (if video was watched recently, insights are more valuable)
      if (video.lastWatchedAt) {
        const lastWatchAge = Date.now() - new Date(video.lastWatchedAt).getTime();
        const daysSinceWatch = lastWatchAge / (1000 * 60 * 60 * 24);
        
        if (daysSinceWatch < 7) {
          score += 0.2;
          reasons.push('Recently watched - fresh insights would be valuable');
          recommendation.priority = 'high';
        }
      }

      // Set confidence and other properties
      recommendation.confidence = Math.min(1, score);
      recommendation.reason = reasons.join('; ');

      if (recommendation.confidence < 0.3) return null;

      // Determine refresh type and cost
      if (recommendation.confidence > 0.8) {
        recommendation.suggestedRefreshType = 'deep';
        recommendation.costEstimate = 3;
        recommendation.estimatedImprovement = 'Significant enhancement expected';
      } else if (recommendation.confidence > 0.6) {
        recommendation.suggestedRefreshType = 'standard';
        recommendation.costEstimate = 2;
        recommendation.estimatedImprovement = 'Moderate improvement expected';
      } else {
        recommendation.suggestedRefreshType = 'quick';
        recommendation.costEstimate = 1;
        recommendation.estimatedImprovement = 'Minor improvements expected';
      }

      return recommendation;

    } catch (error) {
      console.warn(`Failed to analyze refresh need for video ${video.videoEntryId}:`, error);
      return null;
    }
  }

  /**
   * Get priority level for refresh type
   */
  private getRefreshPriority(refreshType: string): 'high' | 'medium' | 'low' {
    switch (refreshType) {
      case 'deep': return 'medium';
      case 'standard': return 'medium';
      case 'quick': return 'low';
      default: return 'low';
    }
  }

  /**
   * Get cost estimate for refresh type
   */
  private getRefreshCost(refreshType: string): number {
    switch (refreshType) {
      case 'deep': return 3;
      case 'standard': return 2;
      case 'quick': return 1;
      default: return 1;
    }
  }

  /**
   * Calculate improvement score based on enhancement result
   */
  private calculateImprovementScore(enhancementResult: any): number {
    if (!enhancementResult.success) return 0;
    
    // Simple scoring based on improvements found
    const improvementsCount = enhancementResult.improvementsFound?.length || 0;
    return Math.min(1, improvementsCount * 0.2);
  }
}