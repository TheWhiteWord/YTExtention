/**
 * Similarity Matching Algorithms for Connection Discovery
 * 
 * Implements various algorithms for finding relationships between YouTube videos
 * based on content analysis, user behavior, and AI-powered insights.
 */

import type { VideoEntry, InsightBundle } from '../models/index.js';

export interface SimilarityScore {
  score: number; // 0-1 range
  factors: string[]; // What contributed to this score
  confidence: number; // 0-1 range
}

export interface ConnectionMatch {
  targetVideoId: string;
  similarity: SimilarityScore;
  connectionType: ConnectionType;
  rationale: string;
  evidence: string[];
}

export type ConnectionType = 'thematic' | 'sequential' | 'complementary' | 'author' | 'topical' | 'behavioral';

/**
 * Base class for similarity matching strategies
 */
export abstract class SimilarityStrategy {
  abstract readonly strategyName: string;
  abstract readonly connectionType: ConnectionType;
  
  abstract calculateSimilarity(
    sourceVideo: VideoEntry,
    targetVideo: VideoEntry,
    sourceInsights?: InsightBundle,
    targetInsights?: InsightBundle
  ): Promise<SimilarityScore>;
  
  /**
   * Determine if two videos are candidates for connection
   */
  protected shouldConsider(sourceVideo: VideoEntry, targetVideo: VideoEntry): boolean {
    // Don't connect video to itself
    if (sourceVideo.videoEntryId === targetVideo.videoEntryId) {
      return false;
    }
    
    // Consider all videos by default (strategies can override)
    return true;
  }
  
  /**
   * Normalize text for comparison
   */
  protected normalizeText(text: string): string {
    return text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  
  /**
   * Calculate text similarity using Jaccard index
   */
  protected calculateTextSimilarity(text1: string, text2: string): number {
    const words1 = new Set(this.normalizeText(text1).split(' '));
    const words2 = new Set(this.normalizeText(text2).split(' '));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return union.size === 0 ? 0 : intersection.size / union.size;
  }
  
  /**
   * Calculate tag overlap similarity
   */
  protected calculateTagSimilarity(tags1: string[], tags2: string[]): number {
    if (tags1.length === 0 && tags2.length === 0) return 0;
    if (tags1.length === 0 || tags2.length === 0) return 0;
    
    const set1 = new Set(tags1.map(tag => tag.toLowerCase()));
    const set2 = new Set(tags2.map(tag => tag.toLowerCase()));
    
    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);
    
    return intersection.size / union.size;
  }
  
  /**
   * Calculate duration similarity (prefer videos of similar length)
   */
  protected calculateDurationSimilarity(duration1: number, duration2: number): number {
    const maxDuration = Math.max(duration1, duration2);
    const minDuration = Math.min(duration1, duration2);
    
    if (maxDuration === 0) return 0;
    
    // Videos within 20% duration are considered similar length
    return minDuration / maxDuration;
  }
}

/**
 * Thematic Similarity Strategy
 * Finds videos covering similar topics or themes
 */
export class ThematicSimilarityStrategy extends SimilarityStrategy {
  readonly strategyName = 'Thematic Similarity';
  readonly connectionType: ConnectionType = 'thematic';
  
  async calculateSimilarity(
    sourceVideo: VideoEntry,
    targetVideo: VideoEntry,
    sourceInsights?: InsightBundle,
    targetInsights?: InsightBundle
  ): Promise<SimilarityScore> {
    const factors: string[] = [];
    let totalScore = 0;
    let weightSum = 0;
    
    // Title similarity (weight: 0.3)
    const titleSim = this.calculateTextSimilarity(sourceVideo.title, targetVideo.title);
    if (titleSim > 0.1) {
      factors.push(`Title similarity: ${(titleSim * 100).toFixed(1)}%`);
      totalScore += titleSim * 0.3;
    }
    weightSum += 0.3;
    
    // Description similarity (weight: 0.2)
    if (sourceVideo.description && targetVideo.description) {
      const descSim = this.calculateTextSimilarity(sourceVideo.description, targetVideo.description);
      if (descSim > 0.05) {
        factors.push(`Description similarity: ${(descSim * 100).toFixed(1)}%`);
        totalScore += descSim * 0.2;
      }
    }
    weightSum += 0.2;
    
    // Tag similarity (weight: 0.25)
    const tagSim = this.calculateTagSimilarity(sourceVideo.tags, targetVideo.tags);
    if (tagSim > 0) {
      factors.push(`Tag overlap: ${(tagSim * 100).toFixed(1)}%`);
      totalScore += tagSim * 0.25;
    }
    weightSum += 0.25;
    
    // Insights similarity (weight: 0.25)
    if (sourceInsights && targetInsights) {
      const insightsSim = this.calculateInsightsSimilarity(sourceInsights, targetInsights);
      if (insightsSim > 0) {
        factors.push(`AI insights alignment: ${(insightsSim * 100).toFixed(1)}%`);
        totalScore += insightsSim * 0.25;
      }
    }
    weightSum += 0.25;
    
    const normalizedScore = weightSum > 0 ? totalScore / weightSum : 0;
    const confidence = this.calculateConfidence(factors.length, sourceInsights, targetInsights);
    
    return {
      score: normalizedScore,
      factors,
      confidence
    };
  }
  
  private calculateInsightsSimilarity(insights1: InsightBundle, insights2: InsightBundle): number {
    let similarity = 0;
    let checks = 0;
    
    // Compare related topics
    if (insights1.relatedTopics.length > 0 && insights2.relatedTopics.length > 0) {
      const topicSim = this.calculateTagSimilarity(insights1.relatedTopics, insights2.relatedTopics);
      similarity += topicSim;
      checks++;
    }
    
    // Compare takeaways
    if (insights1.takeaways.length > 0 && insights2.takeaways.length > 0) {
      const takeawayText1 = insights1.takeaways.join(' ');
      const takeawayText2 = insights2.takeaways.join(' ');
      const takeawaySim = this.calculateTextSimilarity(takeawayText1, takeawayText2);
      similarity += takeawaySim;
      checks++;
    }
    
    return checks > 0 ? similarity / checks : 0;
  }
  
  private calculateConfidence(factorCount: number, insights1?: InsightBundle, insights2?: InsightBundle): number {
    let confidence = 0.5; // Base confidence
    
    // More factors = higher confidence
    confidence += Math.min(factorCount * 0.1, 0.3);
    
    // AI insights boost confidence
    if (insights1 && insights2) {
      confidence += 0.2;
    }
    
    return Math.min(confidence, 1.0);
  }
}

/**
 * Sequential Relationship Strategy
 * Finds prerequisite, follow-up, or series connections
 */
export class SequentialRelationshipStrategy extends SimilarityStrategy {
  readonly strategyName = 'Sequential Relationship';
  readonly connectionType: ConnectionType = 'sequential';
  
  private sequentialKeywords = {
    prerequisites: ['part 1', 'episode 1', 'intro', 'introduction', 'basics', 'fundamentals', 'beginner'],
    followups: ['part 2', 'part 3', 'episode 2', 'advanced', 'next', 'continuation', 'follow up', 'sequel'],
    series: ['part', 'episode', 'chapter', 'lesson', 'tutorial', 'series']
  };
  
  async calculateSimilarity(
    sourceVideo: VideoEntry,
    targetVideo: VideoEntry,
    sourceInsights?: InsightBundle,
    targetInsights?: InsightBundle
  ): Promise<SimilarityScore> {
    const factors: string[] = [];
    let score = 0;
    
    // Check for explicit series/part indicators
    const seriesScore = this.detectSeriesConnection(sourceVideo, targetVideo);
    if (seriesScore.score > 0) {
      score = Math.max(score, seriesScore.score);
      factors.push(...seriesScore.factors);
    }
    
    // Check for prerequisite relationships
    const prerequisiteScore = this.detectPrerequisiteConnection(sourceVideo, targetVideo);
    if (prerequisiteScore.score > 0) {
      score = Math.max(score, prerequisiteScore.score);
      factors.push(...prerequisiteScore.factors);
    }
    
    // Check for difficulty progression
    const progressionScore = this.detectDifficultyProgression(sourceVideo, targetVideo, sourceInsights, targetInsights);
    if (progressionScore.score > 0) {
      score = Math.max(score, progressionScore.score);
      factors.push(...progressionScore.factors);
    }
    
    // Same author increases sequential likelihood
    if (sourceVideo.channelTitle === targetVideo.channelTitle) {
      score *= 1.2; // 20% boost for same author
      factors.push('Same channel/author');
    }
    
    const confidence = factors.length > 0 ? 0.8 : 0.1;
    
    return {
      score: Math.min(score, 1.0),
      factors,
      confidence
    };
  }
  
  private detectSeriesConnection(source: VideoEntry, target: VideoEntry): { score: number; factors: string[] } {
    const sourceTitle = this.normalizeText(source.title);
    const targetTitle = this.normalizeText(target.title);
    const factors: string[] = [];
    
    // Look for part/episode numbers
    const partRegex = /(?:part|episode|ep|lesson|tutorial)\s*(\d+)/g;
    const sourceMatches = [...sourceTitle.matchAll(partRegex)];
    const targetMatches = [...targetTitle.matchAll(partRegex)];
    
    if (sourceMatches.length > 0 && targetMatches.length > 0) {
      const sourceNum = parseInt(sourceMatches[0][1]);
      const targetNum = parseInt(targetMatches[0][1]);
      
      if (Math.abs(sourceNum - targetNum) === 1) {
        factors.push(`Sequential parts: ${Math.min(sourceNum, targetNum)} → ${Math.max(sourceNum, targetNum)}`);
        return { score: 0.9, factors };
      } else if (Math.abs(sourceNum - targetNum) <= 3) {
        factors.push(`Related parts: ${sourceNum} and ${targetNum}`);
        return { score: 0.6, factors };
      }
    }
    
    // Look for common series title
    const commonWords = this.findCommonTitleWords(sourceTitle, targetTitle);
    if (commonWords.length >= 2) {
      const hasSeriesKeywords = commonWords.some(word => 
        this.sequentialKeywords.series.some(keyword => word.includes(keyword))
      );
      
      if (hasSeriesKeywords) {
        factors.push(`Series title pattern: "${commonWords.join(' ')}"`);
        return { score: 0.7, factors };
      }
    }
    
    return { score: 0, factors };
  }
  
  private detectPrerequisiteConnection(source: VideoEntry, target: VideoEntry): { score: number; factors: string[] } {
    const sourceTitle = this.normalizeText(source.title);
    const targetTitle = this.normalizeText(target.title);
    const factors: string[] = [];
    
    // Check if one video has beginner keywords and the other has advanced
    const sourceIsBasic = this.sequentialKeywords.prerequisites.some(keyword => sourceTitle.includes(keyword));
    const targetIsBasic = this.sequentialKeywords.prerequisites.some(keyword => targetTitle.includes(keyword));
    const sourceIsAdvanced = this.sequentialKeywords.followups.some(keyword => sourceTitle.includes(keyword));
    const targetIsAdvanced = this.sequentialKeywords.followups.some(keyword => targetTitle.includes(keyword));
    
    if ((sourceIsBasic && targetIsAdvanced) || (targetIsBasic && sourceIsAdvanced)) {
      factors.push('Beginner → Advanced progression detected');
      return { score: 0.8, factors };
    }
    
    // Check publication dates for temporal progression
    const sourceDate = new Date(source.publishedAt);
    const targetDate = new Date(target.publishedAt);
    const daysDiff = Math.abs(sourceDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24);
    
    if (daysDiff > 0 && daysDiff <= 30) { // Published within 30 days
      const isProgression = (sourceIsBasic || targetIsAdvanced) && sourceDate < targetDate;
      if (isProgression) {
        factors.push(`Temporal progression: ${daysDiff.toFixed(0)} days apart`);
        return { score: 0.6, factors };
      }
    }
    
    return { score: 0, factors };
  }
  
  private detectDifficultyProgression(
    source: VideoEntry, 
    target: VideoEntry,
    _sourceInsights?: InsightBundle,
    _targetInsights?: InsightBundle
  ): { score: number; factors: string[] } {
    const factors: string[] = [];
    
    // Use video duration as a proxy for complexity
    if (source.durationSeconds > 0 && target.durationSeconds > 0) {
      const ratio = Math.max(source.durationSeconds, target.durationSeconds) / 
                   Math.min(source.durationSeconds, target.durationSeconds);
      
      if (ratio > 1.5 && ratio < 3) { // One video is 1.5-3x longer
        factors.push('Duration suggests complexity progression');
        return { score: 0.4, factors };
      }
    }
    
    return { score: 0, factors };
  }
  
  private findCommonTitleWords(title1: string, title2: string): string[] {
    const words1 = title1.split(' ').filter(word => word.length > 2);
    const words2 = title2.split(' ').filter(word => word.length > 2);
    
    return words1.filter(word => words2.includes(word));
  }
}

/**
 * Author Connection Strategy
 * Finds related content from same creators
 */
export class AuthorConnectionStrategy extends SimilarityStrategy {
  readonly strategyName = 'Author Connection';
  readonly connectionType: ConnectionType = 'author';
  
  async calculateSimilarity(
    sourceVideo: VideoEntry,
    targetVideo: VideoEntry,
    _sourceInsights?: InsightBundle,
    _targetInsights?: InsightBundle
  ): Promise<SimilarityScore> {
    const factors: string[] = [];
    
    // Must be same author for this strategy
    if (sourceVideo.channelTitle !== targetVideo.channelTitle) {
      return { score: 0, factors: [], confidence: 0 };
    }
    
    let score = 0.6; // Base score for same author
    factors.push(`Same channel: ${sourceVideo.channelTitle}`);
    
    // Boost score based on content similarity
    const titleSim = this.calculateTextSimilarity(sourceVideo.title, targetVideo.title);
    const tagSim = this.calculateTagSimilarity(sourceVideo.tags, targetVideo.tags);
    
    if (titleSim > 0.3) {
      score += 0.2;
      factors.push(`High title similarity: ${(titleSim * 100).toFixed(1)}%`);
    }
    
    if (tagSim > 0.3) {
      score += 0.2;
      factors.push(`High tag similarity: ${(tagSim * 100).toFixed(1)}%`);
    }
    
    // Publication date proximity
    const sourceDate = new Date(sourceVideo.publishedAt);
    const targetDate = new Date(targetVideo.publishedAt);
    const daysDiff = Math.abs(sourceDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24);
    
    if (daysDiff <= 7) {
      score += 0.1;
      factors.push('Published within a week');
    } else if (daysDiff <= 30) {
      score += 0.05;
      factors.push('Published within a month');
    }
    
    return {
      score: Math.min(score, 1.0),
      factors,
      confidence: 0.9 // High confidence for same-author connections
    };
  }
}

/**
 * Topic Cluster Strategy
 * Uses AI insights for sophisticated topical grouping
 */
export class TopicClusterStrategy extends SimilarityStrategy {
  readonly strategyName = 'Topic Cluster';
  readonly connectionType: ConnectionType = 'topical';
  
  private topicWeights = {
    relatedTopics: 0.4,
    takeaways: 0.3,
    summary: 0.2,
    qaPairs: 0.1
  };
  
  async calculateSimilarity(
    _sourceVideo: VideoEntry,
    _targetVideo: VideoEntry,
    sourceInsights?: InsightBundle,
    targetInsights?: InsightBundle
  ): Promise<SimilarityScore> {
    const factors: string[] = [];
    
    // This strategy requires AI insights
    if (!sourceInsights || !targetInsights) {
      return { score: 0, factors: ['Requires AI insights'], confidence: 0 };
    }
    
    let totalScore = 0;
    
    // Related topics similarity
    const topicSim = this.calculateTagSimilarity(sourceInsights.relatedTopics, targetInsights.relatedTopics);
    if (topicSim > 0) {
      totalScore += topicSim * this.topicWeights.relatedTopics;
      factors.push(`Topic overlap: ${(topicSim * 100).toFixed(1)}%`);
    }
    
    // Takeaways similarity
    const takeawaysSim = this.calculateTakeawaysSimilarity(sourceInsights.takeaways, targetInsights.takeaways);
    if (takeawaysSim > 0) {
      totalScore += takeawaysSim * this.topicWeights.takeaways;
      factors.push(`Takeaways alignment: ${(takeawaysSim * 100).toFixed(1)}%`);
    }
    
    // Summary similarity
    const summarySim = this.calculateTextSimilarity(sourceInsights.summary, targetInsights.summary);
    if (summarySim > 0) {
      totalScore += summarySim * this.topicWeights.summary;
      factors.push(`Summary similarity: ${(summarySim * 100).toFixed(1)}%`);
    }
    
    // Q&A pairs similarity
    const qaSim = this.calculateQASimilarity(sourceInsights.qaPairs, targetInsights.qaPairs);
    if (qaSim > 0) {
      totalScore += qaSim * this.topicWeights.qaPairs;
      factors.push(`Q&A alignment: ${(qaSim * 100).toFixed(1)}%`);
    }
    
    const confidence = factors.length > 2 ? 0.9 : 0.6;
    
    return {
      score: totalScore,
      factors,
      confidence
    };
  }
  
  private calculateTakeawaysSimilarity(takeaways1: string[], takeaways2: string[]): number {
    if (takeaways1.length === 0 || takeaways2.length === 0) return 0;
    
    const combined1 = takeaways1.join(' ');
    const combined2 = takeaways2.join(' ');
    
    return this.calculateTextSimilarity(combined1, combined2);
  }
  
  private calculateQASimilarity(qa1: Array<{question: string; answer: string}>, qa2: Array<{question: string; answer: string}>): number {
    if (qa1.length === 0 || qa2.length === 0) return 0;
    
    const questions1 = qa1.map(qa => qa.question).join(' ');
    const questions2 = qa2.map(qa => qa.question).join(' ');
    
    return this.calculateTextSimilarity(questions1, questions2);
  }
}

/**
 * User Behavior Strategy
 * Learns from user patterns and preferences
 */
export class UserBehaviorStrategy extends SimilarityStrategy {
  readonly strategyName = 'User Behavior';
  readonly connectionType: ConnectionType = 'behavioral';
  
  constructor(private userPatterns?: UserConnectionPatterns) {
    super();
  }
  
  async calculateSimilarity(
    sourceVideo: VideoEntry,
    targetVideo: VideoEntry,
    _sourceInsights?: InsightBundle,
    _targetInsights?: InsightBundle
  ): Promise<SimilarityScore> {
    const factors: string[] = [];
    let score = 0;
    
    if (!this.userPatterns) {
      return { score: 0, factors: ['No user patterns available'], confidence: 0 };
    }
    
    // Check if user has previously connected similar videos
    const historicalScore = this.calculateHistoricalConnectionScore(sourceVideo, targetVideo);
    if (historicalScore > 0) {
      score += historicalScore * 0.4;
      factors.push('Similar to previous user connections');
    }
    
    // Check watch patterns
    const watchPatternScore = this.calculateWatchPatternScore(sourceVideo, targetVideo);
    if (watchPatternScore > 0) {
      score += watchPatternScore * 0.3;
      factors.push('Matches user watch patterns');
    }
    
    // Check collection patterns
    const collectionScore = this.calculateCollectionPatternScore(sourceVideo, targetVideo);
    if (collectionScore > 0) {
      score += collectionScore * 0.3;
      factors.push('Consistent with collection patterns');
    }
    
    return {
      score: Math.min(score, 1.0),
      factors,
      confidence: factors.length > 1 ? 0.8 : 0.4
    };
  }
  
  private calculateHistoricalConnectionScore(_source: VideoEntry, _target: VideoEntry): number {
    // This would analyze user's previous connection approvals/rejections
    // Implementation would require historical data
    return 0;
  }
  
  private calculateWatchPatternScore(_source: VideoEntry, _target: VideoEntry): number {
    // Analyze if videos match user's typical watch progression
    return 0;
  }
  
  private calculateCollectionPatternScore(_source: VideoEntry, _target: VideoEntry): number {
    // Check if videos fit user's collection organization patterns
    return 0;
  }
}

export interface UserConnectionPatterns {
  preferredConnectionTypes: ConnectionType[];
  historicalConnections: Array<{
    sourceId: string;
    targetId: string;
    connectionType: ConnectionType;
    userApproved: boolean;
  }>;
  watchPatterns: {
    preferredDuration: number;
    preferredChannels: string[];
    preferredTags: string[];
  };
}

/**
 * Similarity Matcher - Orchestrates all strategies
 */
export class SimilarityMatcher {
  private strategies: SimilarityStrategy[];
  
  constructor(userPatterns?: UserConnectionPatterns) {
    this.strategies = [
      new ThematicSimilarityStrategy(),
      new SequentialRelationshipStrategy(),
      new AuthorConnectionStrategy(),
      new TopicClusterStrategy(),
      new UserBehaviorStrategy(userPatterns)
    ];
  }
  
  /**
   * Find all potential connections for a video
   */
  async findConnections(
    sourceVideo: VideoEntry,
    candidateVideos: VideoEntry[],
    insights: Map<string, InsightBundle>
  ): Promise<ConnectionMatch[]> {
    const connections: ConnectionMatch[] = [];
    
    for (const targetVideo of candidateVideos) {
      const sourceInsights = insights.get(sourceVideo.videoEntryId);
      const targetInsights = insights.get(targetVideo.videoEntryId);
      
      for (const strategy of this.strategies) {
        const similarity = await strategy.calculateSimilarity(
          sourceVideo,
          targetVideo,
          sourceInsights,
          targetInsights
        );
        
        // Only suggest connections above threshold
        if (similarity.score > 0.3 && similarity.confidence > 0.5) {
          connections.push({
            targetVideoId: targetVideo.videoEntryId,
            similarity,
            connectionType: strategy.connectionType,
            rationale: `${strategy.strategyName}: ${similarity.factors.join(', ')}`,
            evidence: similarity.factors
          });
        }
      }
    }
    
    // Sort by score and remove duplicates
    return this.deduplicateConnections(connections);
  }
  
  private deduplicateConnections(connections: ConnectionMatch[]): ConnectionMatch[] {
    const uniqueConnections = new Map<string, ConnectionMatch>();
    
    for (const connection of connections) {
      const key = `${connection.targetVideoId}-${connection.connectionType}`;
      const existing = uniqueConnections.get(key);
      
      if (!existing || connection.similarity.score > existing.similarity.score) {
        uniqueConnections.set(key, connection);
      }
    }
    
    return Array.from(uniqueConnections.values())
      .sort((a, b) => b.similarity.score - a.similarity.score)
      .slice(0, 20); // Limit to top 20 connections
  }
}