/**
 * Connection Discovery System
 * 
 * AI-powered relationship discovery across user's video collection.
 * Implements the comprehensive connection strategies outlined in the AI workflow design.
 */

import type { VideoEntry, InsightBundle } from '../models/index.js';
import { VideoEntryRepository } from '../models/VideoEntryRepository.js';
import { InsightBundleRepository } from '../models/InsightBundleRepository.js';
import { UserPreferencesRepository } from '../models/UserPreferencesRepository.js';
import { 
  SimilarityMatcher, 
  ConnectionMatch, 
  ConnectionType,
  UserConnectionPatterns
} from '../algorithms/similarity-matching.js';
import { userPreferenceLearningEngine } from './user-preference-learning.js';
import { DynamicSummarizer } from './dynamic-summarizer.js';

export interface ConnectionSuggestion {
  targetVideoId: string;
  connectionType: ConnectionType;
  strength: number; // 1-10 scale
  confidence: number; // 0-1 scale  
  rationale: string;
  evidence: string[];
  recommendedAction?: 'view-next' | 'compare' | 'group' | 'reference';
  metadata: {
    discoveryStrategy: string;
    discoveredAt: string;
    algorithmVersion: string;
  };
}

export interface ConnectionDiscoveryRequest {
  sourceVideoId: string;
  maxSuggestions?: number;
  minConfidence?: number;
  preferredTypes?: ConnectionType[];
  includeUserPatterns?: boolean;
}

export interface ConnectionDiscoveryResult {
  sourceVideoId: string;
  suggestions: ConnectionSuggestion[];
  totalCandidatesAnalyzed: number;
  processingTimeMs: number;
  discoveryMetadata: {
    strategiesUsed: string[];
    confidenceDistribution: Record<string, number>;
    typeDistribution: Record<ConnectionType, number>;
  };
}

export interface ConnectionApprovalFeedback {
  suggestionId: string;
  approved: boolean;
  userReason?: string;
  alternativeConnection?: {
    targetVideoId: string;
    userRationale: string;
  };
}

export interface ConnectionPattern {
  sourcePattern: string;
  targetPattern: string;
  connectionType: ConnectionType;
  successRate: number;
  userApprovals: number;
  totalSuggestions: number;
}

/**
 * Main Connection Discovery Engine
 */
export class ConnectionDiscoverySystem {
  private static readonly ALGORITHM_VERSION = '1.0.0';
  private static readonly DEFAULT_MAX_SUGGESTIONS = 10;
  private static readonly DEFAULT_MIN_CONFIDENCE = 0.6;
  
  private videoRepo: VideoEntryRepository;
  private insightRepo: InsightBundleRepository;
  private userPrefRepo: UserPreferencesRepository;
  private similarityMatcher: SimilarityMatcher;
  
  constructor() {
    this.videoRepo = new VideoEntryRepository();
    this.insightRepo = new InsightBundleRepository();
    this.userPrefRepo = new UserPreferencesRepository();
    this.similarityMatcher = new SimilarityMatcher();
  }
  
  /**
   * Discover connections for a specific video
   */
  async discoverConnections(request: ConnectionDiscoveryRequest): Promise<ConnectionDiscoveryResult> {
    const startTime = Date.now();
    
    try {
      // Get the source video
      const sourceVideo = await this.videoRepo.findById(request.sourceVideoId);
      if (!sourceVideo) {
        throw new Error(`Source video not found: ${request.sourceVideoId}`);
      }
      
      // Get all candidate videos (excluding the source)
      const allVideos = await this.videoRepo.findAll();
      const candidateVideos = allVideos.filter(video => 
        video.videoEntryId !== request.sourceVideoId
      );
      
      // Get insights for all videos
      const insightMap = new Map<string, InsightBundle>();
      const allInsights = await this.insightRepo.findAll();
      for (const insight of allInsights) {
        insightMap.set(insight.videoEntryId, insight);
      }
      
      // Get user patterns if requested
      let userPatterns: UserConnectionPatterns | undefined;
      if (request.includeUserPatterns) {
        userPatterns = await this.buildUserPatterns();
        this.similarityMatcher = new SimilarityMatcher(userPatterns);
      }
      
      // Find connections using similarity matcher
      const connectionMatches = await this.similarityMatcher.findConnections(
        sourceVideo,
        candidateVideos,
        insightMap
      );
      
      // Filter and rank suggestions
      const suggestions = await this.processConnectionMatches(
        connectionMatches,
        request,
        sourceVideo
      );
      
      const processingTime = Date.now() - startTime;
      
      return {
        sourceVideoId: request.sourceVideoId,
        suggestions,
        totalCandidatesAnalyzed: candidateVideos.length,
        processingTimeMs: processingTime,
        discoveryMetadata: {
          strategiesUsed: ['thematic', 'sequential', 'author', 'topical', 'behavioral'],
          confidenceDistribution: this.calculateConfidenceDistribution(suggestions),
          typeDistribution: this.calculateTypeDistribution(suggestions)
        }
      };
      
    } catch (error) {
      throw new Error(`Connection discovery failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  /**
   * Discover connections using AI analysis
   */
  async discoverConnectionsWithAI(
    sourceVideoId: string, 
    ollamaClient: any,
    maxSuggestions: number = 5
  ): Promise<ConnectionSuggestion[]> {
    const sourceVideo = await this.videoRepo.findById(sourceVideoId);
    if (!sourceVideo) {
      throw new Error(`Source video not found: ${sourceVideoId}`);
    }
    
    // Get candidate videos
    const allVideos = await this.videoRepo.findAll();
    const candidateVideos = allVideos
      .filter(video => video.videoEntryId !== sourceVideoId)
      .slice(0, 20); // Limit for AI analysis
    
    // Convert to VideoData format for AI analysis
    const candidateVideoData = candidateVideos.map(video => ({
      title: video.title,
      channelTitle: video.channelTitle,
      description: video.description,
      transcript: '', // Would be populated from rich data
      duration: video.durationSeconds,
      tags: video.tags,
      publishedAt: video.publishedAt
    }));
    
    // Use dynamic summarizer for AI-powered connection discovery
    const aiConnections = await DynamicSummarizer.suggestConnections(
      {
        title: sourceVideo.title,
        channelTitle: sourceVideo.channelTitle,
        description: sourceVideo.description,
        transcript: '',
        duration: sourceVideo.durationSeconds,
        tags: sourceVideo.tags,
        publishedAt: sourceVideo.publishedAt
      },
      candidateVideoData,
      'thematic', // Start with thematic connections
      ollamaClient
    );
    
    // Convert AI connections to our format
    const suggestions: ConnectionSuggestion[] = aiConnections.map((conn, index) => ({
      targetVideoId: candidateVideos[index]?.videoEntryId || '',
      connectionType: conn.connectionType,
      strength: conn.strength,
      confidence: 0.8, // AI suggestions get high confidence
      rationale: conn.rationale,
      evidence: [conn.rationale],
      recommendedAction: this.getRecommendedAction(conn.connectionType),
      metadata: {
        discoveryStrategy: 'AI-Powered Analysis',
        discoveredAt: new Date().toISOString(),
        algorithmVersion: ConnectionDiscoverySystem.ALGORITHM_VERSION
      }
    })).filter(suggestion => 
      suggestion.targetVideoId && suggestion.strength >= 6
    ).slice(0, maxSuggestions);
    
    return suggestions;
  }
  
  /**
   * Learn from user feedback on connection suggestions with comprehensive learning
   */
  async recordConnectionFeedback(feedback: ConnectionApprovalFeedback): Promise<void> {
    console.log('Recording connection feedback:', feedback);
    
    try {
      // For now, we'll work with the feedback directly without looking up the video
      // In a full implementation, we'd get video details for better context
      if (feedback.suggestionId) {
        // Record AI feedback for connection suggestions
        await userPreferenceLearningEngine.learnFromAIFeedback({
          videoEntryId: feedback.suggestionId, // Using suggestion ID as placeholder
          suggestionType: 'connections',
          originalSuggestion: {
            suggestionId: feedback.suggestionId,
            connectionType: this.inferConnectionType(feedback),
            targetVideo: feedback.alternativeConnection?.targetVideoId
          },
          userFeedback: {
            accepted: feedback.approved,
            modifications: feedback.alternativeConnection ? {
              suggestedTarget: feedback.alternativeConnection.targetVideoId,
              rationale: feedback.alternativeConnection.userRationale
            } : {},
            reasons: feedback.userReason ? [feedback.userReason] : []
          },
          contextFactors: {
            videoComplexity: 'intermediate',
            userExperience: 'intermediate',
            sessionContext: 'connection_review'
          }
        });
        
        // Record user interaction for connection feedback
        await userPreferenceLearningEngine.learnFromInteraction({
          interactionType: 'connection_feedback',
          videoEntryId: feedback.suggestionId,
          context: {
            videoTitle: 'Connection Feedback Context',
            videoChannel: 'Unknown',
            videoDuration: 0,
            videoTopics: []
          },
          userActions: {
            approvedConnections: feedback.approved ? [feedback.suggestionId] : [],
            rejectedConnections: !feedback.approved ? [feedback.suggestionId] : [],
            connectionReasons: feedback.userReason ? { [feedback.suggestionId]: feedback.userReason } : {}
          },
          outcome: {
            finalEntryAccepted: true,
            iterationCount: 1,
            timeToCompletion: 5000,
            userSatisfaction: feedback.approved ? 0.8 : 0.3
          }
        });
      }
    } catch (error) {
      console.error('Error recording connection feedback:', error);
      // Fall back to basic preference update
      const userPrefs = await this.userPrefRepo.get();
      if (userPrefs) {
        await this.userPrefRepo.update({
          notificationsEnabled: userPrefs.notificationsEnabled
        });
      }
    }
  }
  
  /**
   * Infer connection type from feedback (helper method)
   */
  private inferConnectionType(_feedback: ConnectionApprovalFeedback): ConnectionType {
    // This could be enhanced to actually determine the connection type
    // For now, return a default
    return 'thematic';
  }
  
  /**
   * Get connection patterns for a user
   */
  async getConnectionPatterns(): Promise<ConnectionPattern[]> {
    // This would analyze historical user connections
    // Placeholder implementation for now
    return [
      {
        sourcePattern: 'tutorial',
        targetPattern: 'advanced',
        connectionType: 'sequential',
        successRate: 0.85,
        userApprovals: 17,
        totalSuggestions: 20
      },
      {
        sourcePattern: 'react',
        targetPattern: 'javascript',
        connectionType: 'thematic',
        successRate: 0.92,
        userApprovals: 23,
        totalSuggestions: 25
      }
    ];
  }
  
  /**
   * Bulk discover connections for multiple videos
   */
  async bulkDiscoverConnections(
    videoIds: string[],
    options: Partial<ConnectionDiscoveryRequest> = {}
  ): Promise<Map<string, ConnectionDiscoveryResult>> {
    const results = new Map<string, ConnectionDiscoveryResult>();
    
    // Process videos in batches to avoid overwhelming the system
    const batchSize = 5;
    for (let i = 0; i < videoIds.length; i += batchSize) {
      const batch = videoIds.slice(i, i + batchSize);
      
      const batchPromises = batch.map(videoId => 
        this.discoverConnections({
          sourceVideoId: videoId,
          ...options
        })
      );
      
      const batchResults = await Promise.all(batchPromises);
      batchResults.forEach(result => {
        results.set(result.sourceVideoId, result);
      });
      
      // Small delay between batches to prevent overwhelming
      if (i + batchSize < videoIds.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    
    return results;
  }
  
  /**
   * Get connection statistics for analytics
   */
  async getConnectionStatistics(): Promise<{
    totalVideos: number;
    averageConnectionsPerVideo: number;
    mostCommonConnectionType: ConnectionType;
    connectionTypeBreakdown: Record<ConnectionType, number>;
  }> {
    const allVideos = await this.videoRepo.findAll();
    
    // This would be implemented with actual connection data
    return {
      totalVideos: allVideos.length,
      averageConnectionsPerVideo: 3.2,
      mostCommonConnectionType: 'thematic',
      connectionTypeBreakdown: {
        thematic: 45,
        sequential: 20,
        complementary: 10,
        author: 15,
        topical: 12,
        behavioral: 8
      }
    };
  }
  
  private async processConnectionMatches(
    matches: ConnectionMatch[],
    request: ConnectionDiscoveryRequest,
    _sourceVideo: VideoEntry
  ): Promise<ConnectionSuggestion[]> {
    const minConfidence = request.minConfidence || ConnectionDiscoverySystem.DEFAULT_MIN_CONFIDENCE;
    const maxSuggestions = request.maxSuggestions || ConnectionDiscoverySystem.DEFAULT_MAX_SUGGESTIONS;
    
    // Filter by confidence and preferred types
    let filteredMatches = matches.filter(match => 
      match.similarity.confidence >= minConfidence
    );
    
    if (request.preferredTypes && request.preferredTypes.length > 0) {
      filteredMatches = filteredMatches.filter(match =>
        request.preferredTypes!.includes(match.connectionType)
      );
    }
    
    // Convert to suggestions and sort by strength
    const suggestions = filteredMatches.map(match => ({
      targetVideoId: match.targetVideoId,
      connectionType: match.connectionType,
      strength: Math.round(match.similarity.score * 10), // Convert to 1-10 scale
      confidence: match.similarity.confidence,
      rationale: match.rationale,
      evidence: match.evidence,
      recommendedAction: this.getRecommendedAction(match.connectionType),
      metadata: {
        discoveryStrategy: match.similarity.factors.join(', '),
        discoveredAt: new Date().toISOString(),
        algorithmVersion: ConnectionDiscoverySystem.ALGORITHM_VERSION
      }
    })).sort((a, b) => b.strength - a.strength);
    
    return suggestions.slice(0, maxSuggestions);
  }
  
  private async buildUserPatterns(): Promise<UserConnectionPatterns> {
    // This would build patterns from historical user behavior
    // Placeholder implementation for now
    return {
      preferredConnectionTypes: ['thematic', 'sequential'],
      historicalConnections: [],
      watchPatterns: {
        preferredDuration: 600, // 10 minutes
        preferredChannels: [],
        preferredTags: ['javascript', 'react', 'tutorial']
      }
    };
  }
  
  private getRecommendedAction(connectionType: ConnectionType): ConnectionSuggestion['recommendedAction'] {
    switch (connectionType) {
      case 'sequential':
        return 'view-next';
      case 'thematic':
      case 'complementary':
        return 'compare';
      case 'author':
        return 'group';
      case 'topical':
        return 'reference';
      default:
        return 'compare';
    }
  }
  
  private calculateConfidenceDistribution(suggestions: ConnectionSuggestion[]): Record<string, number> {
    const distribution: Record<string, number> = {
      'high': 0,
      'medium': 0,
      'low': 0
    };
    
    suggestions.forEach(suggestion => {
      if (suggestion.confidence > 0.8) {
        distribution.high++;
      } else if (suggestion.confidence > 0.6) {
        distribution.medium++;
      } else {
        distribution.low++;
      }
    });
    
    return distribution;
  }
  
  private calculateTypeDistribution(suggestions: ConnectionSuggestion[]): Record<ConnectionType, number> {
    const distribution: Record<ConnectionType, number> = {
      thematic: 0,
      sequential: 0,
      complementary: 0,
      author: 0,
      topical: 0,
      behavioral: 0
    };
    
    suggestions.forEach(suggestion => {
      distribution[suggestion.connectionType]++;
    });
    
    return distribution;
  }
}

/**
 * Connection Discovery Service - Simplified API
 */
export class ConnectionDiscoveryService {
  private discoverySystem: ConnectionDiscoverySystem;
  
  constructor() {
    this.discoverySystem = new ConnectionDiscoverySystem();
  }
  
  /**
   * Find connections for a video (simple API)
   */
  async findConnections(videoId: string, limit: number = 5): Promise<ConnectionSuggestion[]> {
    const result = await this.discoverySystem.discoverConnections({
      sourceVideoId: videoId,
      maxSuggestions: limit,
      minConfidence: 0.6,
      includeUserPatterns: true
    });
    
    return result.suggestions;
  }
  
  /**
   * Find connections with AI assistance
   */
  async findConnectionsWithAI(
    videoId: string, 
    ollamaClient: any, 
    limit: number = 5
  ): Promise<ConnectionSuggestion[]> {
    return this.discoverySystem.discoverConnectionsWithAI(videoId, ollamaClient, limit);
  }
  
  /**
   * Learn from user feedback
   */
  async recordFeedback(feedback: ConnectionApprovalFeedback): Promise<void> {
    return this.discoverySystem.recordConnectionFeedback(feedback);
  }
}