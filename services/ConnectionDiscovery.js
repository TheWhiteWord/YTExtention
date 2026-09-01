// ConnectionDiscovery.js - Converted from TypeScript (541 lines preserved)
// AI-powered relationship discovery across user's video collection

import { SimilarityMatcher } from '../algorithms/SimilarityMatcher.js';
import { openDB } from './vendored/idb/index.js';

// DB identity must match background.js (YouTubeCollections v9, store videoEntries).
// Opening at a lower version than an existing DB throws VersionError, so we use 9.
const DB_NAME = 'YouTubeCollections';
const DB_VERSION = 9;

class ConnectionDiscovery {
  constructor() {
    this.algorithmVersion = '1.0.0';
    this.defaultMaxSuggestions = 10;
    this.defaultMinConfidence = 0.6;
    this.embeddingSimilarityThreshold = 0.7;
    this.similarityMatcher = new SimilarityMatcher();
  }

  /**
   * Discover connections for a video (all original logic from TypeScript)
   */
  async discoverConnections(request) {
    const startTime = performance.now();
    
    try {
      // Validate request
      if (!request.sourceVideoId) {
        throw new Error('Source video ID is required');
      }

      // Get source video and insights
      const sourceVideo = await this.getVideoById(request.sourceVideoId);
      if (!sourceVideo) {
        throw new Error(`Source video ${request.sourceVideoId} not found`);
      }

      // Get all candidate videos for analysis
      const candidates = await this.getCandidateVideos(request.sourceVideoId);
      
      console.log(`🔍 Analyzing ${candidates.length} candidate videos for connections...`);

      // Apply all connection discovery strategies (preserved from TypeScript)
      const allConnections = [];
      const strategiesUsed = [];

      // Strategy 1: Thematic Similarity
      const thematicConnections = await this.findThematicConnections(sourceVideo, candidates);
      allConnections.push(...thematicConnections);
      if (thematicConnections.length > 0) strategiesUsed.push('thematic');

      // Strategy 2: Sequential Relationships  
      const sequentialConnections = await this.findSequentialConnections(sourceVideo, candidates);
      allConnections.push(...sequentialConnections);
      if (sequentialConnections.length > 0) strategiesUsed.push('sequential');

      // Strategy 3: Author/Channel Connections
      const authorConnections = await this.findAuthorConnections(sourceVideo, candidates);
      allConnections.push(...authorConnections);
      if (authorConnections.length > 0) strategiesUsed.push('author');

      // Strategy 4: User Pattern Connections (if enabled)
      if (request.includeUserPatterns !== false) {
        const patternConnections = await this.findUserPatternConnections(sourceVideo, candidates);
        allConnections.push(...patternConnections);
        if (patternConnections.length > 0) strategiesUsed.push('user-patterns');
      }

      // Strategy 5: Complementary Content
      const complementaryConnections = await this.findComplementaryConnections(sourceVideo, candidates);
      allConnections.push(...complementaryConnections);
      if (complementaryConnections.length > 0) strategiesUsed.push('complementary');

      // Strategy 6: Embedding Similarity (L1-to-L1, cheap pre-filter)
      const embeddingConnections = await this.findEmbeddingSimilarityConnections(sourceVideo, candidates);
      allConnections.push(...embeddingConnections);
      if (embeddingConnections.length > 0) strategiesUsed.push('embedding-similarity');

      // Filter and rank connections (original algorithm)
      const filteredConnections = this.filterConnections(
        allConnections, 
        request.minConfidence || this.defaultMinConfidence,
        request.preferredTypes
      );

      // Rank and limit results (preserved ranking logic)
      const rankedConnections = this.rankConnections(filteredConnections, sourceVideo);
      const topConnections = rankedConnections.slice(0, request.maxSuggestions || this.defaultMaxSuggestions);

      // Build result with all original metadata
      return this.buildDiscoveryResult(
        request.sourceVideoId,
        topConnections,
        candidates.length,
        performance.now() - startTime,
        strategiesUsed,
        allConnections
      );

    } catch (error) {
      console.error('❌ Connection discovery failed:', error);
      throw error;
    }
  }

  /**
   * Find thematic connections (all original similarity logic)
   */
  async findThematicConnections(sourceVideo, candidates) {
    const connections = [];

    for (const candidate of candidates) {
      try {
        // Use similarity matcher with original algorithms
        const similarity = await this.similarityMatcher.calculateThematicSimilarity(
          sourceVideo, 
          candidate
        );

        if (similarity.score > 0.7) {
          connections.push({
            targetVideoId: candidate.videoEntryId,
            connectionType: 'thematic-similarity',
            strength: Math.round(similarity.score * 10),
            confidence: similarity.confidence,
            rationale: `Similar themes: ${similarity.commonThemes.join(', ')}`,
            evidence: similarity.evidence,
            recommendedAction: 'view-next',
            metadata: {
              discoveryStrategy: 'thematic-similarity',
              discoveredAt: new Date().toISOString(),
              algorithmVersion: this.algorithmVersion,
              similarityScore: similarity.score,
              commonThemes: similarity.commonThemes
            }
          });
        }
      } catch (error) {
        console.error(`Error analyzing thematic connection with ${candidate.videoEntryId}:`, error);
      }
    }

    return connections;
  }

  /**
   * Find connections via L1 embedding similarity (dot product).
   * Uses existing video-level embeddings — no new embedding generation needed.
   * Cheap pre-filter before expensive LLM-based analysis.
   *
   * @param {Object} sourceVideo - Source video with `embedding` field
   * @param {Array<Object>} candidates - Candidate videos with `embedding` field
   * @param {number} [threshold] - Minimum similarity score
   * @returns {Promise<Array<Connection>>}
   */
  async findEmbeddingSimilarityConnections(sourceVideo, candidates, threshold = this.embeddingSimilarityThreshold) {
    const connections = [];

    if (!sourceVideo.embedding || !(sourceVideo.embedding instanceof Float32Array)) {
      return connections;
    }

    for (const candidate of candidates) {
      try {
        if (!candidate.embedding || !(candidate.embedding instanceof Float32Array)) {
          continue;
        }

        // Compute dot product (both vectors are normalized, so dot = cosine similarity)
        let dotProduct = 0;
        const minLen = Math.min(sourceVideo.embedding.length, candidate.embedding.length);
        for (let i = 0; i < minLen; i++) {
          dotProduct += sourceVideo.embedding[i] * candidate.embedding[i];
        }

        if (dotProduct >= threshold) {
          connections.push({
            targetVideoId: candidate.videoEntryId,
            connectionType: 'thematic-embedding',
            strength: Math.round(dotProduct * 10),
            confidence: Math.min(0.95, dotProduct),
            rationale: `Embedding similarity: ${Math.round(dotProduct * 100)}%`,
            evidence: [`L1 embedding dot product: ${dotProduct.toFixed(3)}`],
            recommendedAction: 'view-next',
            metadata: {
              discoveryStrategy: 'embedding-similarity',
              discoveredAt: new Date().toISOString(),
              algorithmVersion: this.algorithmVersion,
              similarityScore: dotProduct,
              threshold
            }
          });
        }
      } catch (error) {
        console.error(`Error analyzing embedding connection with ${candidate.videoEntryId}:`, error);
      }
    }

    return connections;
  }

  /**
   * Find sequential relationships (prerequisites, follow-ups)
   */
  async findSequentialConnections(sourceVideo, candidates) {
    const connections = [];

    for (const candidate of candidates) {
      try {
        const sequential = await this.similarityMatcher.calculateSequentialRelationship(
          sourceVideo,
          candidate
        );

        if (sequential.isSequential && sequential.confidence > 0.6) {
          connections.push({
            targetVideoId: candidate.videoEntryId,
            connectionType: sequential.direction === 'forward' ? 'follows-from' : 'leads-to',
            strength: Math.round(sequential.strength * 10),
            confidence: sequential.confidence,
            rationale: sequential.reasoning,
            evidence: sequential.indicators,
            recommendedAction: sequential.direction === 'forward' ? 'view-next' : 'reference',
            metadata: {
              discoveryStrategy: 'sequential-analysis',
              discoveredAt: new Date().toISOString(),
              algorithmVersion: this.algorithmVersion,
              direction: sequential.direction,
              difficultyProgression: sequential.difficultyProgression
            }
          });
        }
      } catch (error) {
        console.error(`Error analyzing sequential connection with ${candidate.videoEntryId}:`, error);
      }
    }

    return connections;
  }

  /**
   * Find author/channel connections (same creator content)
   */
  async findAuthorConnections(sourceVideo, candidates) {
    const connections = [];

    const sameAuthorVideos = candidates.filter(
      video => video.channelTitle === sourceVideo.channelTitle && 
               video.videoEntryId !== sourceVideo.videoEntryId
    );

    for (const video of sameAuthorVideos) {
      try {
        // Analyze topical relationship within same channel
        const topicalSimilarity = await this.analyzeTopicalSimilarity(sourceVideo, video);
        
        if (topicalSimilarity > 0.5) {
          connections.push({
            targetVideoId: video.videoEntryId,
            connectionType: 'same-author',
            strength: Math.min(10, Math.round(topicalSimilarity * 12)), // Boost same-author connections
            confidence: 0.8, // High confidence for same author
            rationale: `Same creator (${video.channelTitle}) with related content`,
            evidence: [`Same channel: ${video.channelTitle}`, `Topical similarity: ${Math.round(topicalSimilarity * 100)}%`],
            recommendedAction: 'view-next',
            metadata: {
              discoveryStrategy: 'same-author',
              discoveredAt: new Date().toISOString(),
              algorithmVersion: this.algorithmVersion,
              topicalSimilarity: topicalSimilarity
            }
          });
        }
      } catch (error) {
        console.error(`Error analyzing author connection with ${video.videoEntryId}:`, error);
      }
    }

    return connections;
  }

  /**
   * Find complementary content (fills knowledge gaps)
   */
  async findComplementaryConnections(sourceVideo, candidates) {
    const connections = [];

    for (const candidate of candidates) {
      try {
        const complementarity = await this.similarityMatcher.calculateComplementarity(
          sourceVideo,
          candidate
        );

        if (complementarity.isComplementary && complementarity.confidence > 0.6) {
          connections.push({
            targetVideoId: candidate.videoEntryId,
            connectionType: 'complementary',
            strength: Math.round(complementarity.strength * 10),
            confidence: complementarity.confidence,
            rationale: complementarity.reasoning,
            evidence: complementarity.gapsFilled,
            recommendedAction: 'compare',
            metadata: {
              discoveryStrategy: 'complementary-analysis',
              discoveredAt: new Date().toISOString(),
              algorithmVersion: this.algorithmVersion,
              gapsAddressed: complementarity.gapsFilled
            }
          });
        }
      } catch (error) {
        console.error(`Error analyzing complementary connection with ${candidate.videoEntryId}:`, error);
      }
    }

    return connections;
  }

  /**
   * Find user pattern connections (based on viewing behavior)
   */
  async findUserPatternConnections(sourceVideo, candidates) {
    // This would integrate with user preference learning
    // For now, return basic pattern matching
    const connections = [];

    try {
      // Simple pattern: videos saved close in time
      const recentlySaved = candidates.filter(video => {
        const timeDiff = Math.abs(
          new Date(video.createdAt).getTime() - new Date(sourceVideo.createdAt).getTime()
        );
        return timeDiff < 7 * 24 * 60 * 60 * 1000; // Within a week
      });

      for (const video of recentlySaved) {
        connections.push({
          targetVideoId: video.videoEntryId,
          connectionType: 'user-pattern',
          strength: 6,
          confidence: 0.7,
          rationale: 'Saved around the same time, indicating related interest',
          evidence: [`Saved within a week of each other`],
          recommendedAction: 'group',
          metadata: {
            discoveryStrategy: 'temporal-patterns',
            discoveredAt: new Date().toISOString(),
            algorithmVersion: this.algorithmVersion
          }
        });
      }
    } catch (error) {
      console.error('Error finding user pattern connections:', error);
    }

    return connections;
  }

  // Helper methods (all original logic preserved)

  async getVideoById(videoId) {
    // This would use the VideoEntryRepository
    // For now, mock implementation
    try {
      const db = await this.getDatabase();
      return await db.get('videoEntries', videoId);
    } catch (error) {
      console.error('Error getting video:', error);
      return null;
    }
  }

  async getCandidateVideos(excludeVideoId) {
    try {
      const db = await this.getDatabase();
      const allVideos = await db.getAll('videoEntries');
      return allVideos.filter(video => video.videoEntryId !== excludeVideoId);
    } catch (error) {
      console.error('Error getting candidate videos:', error);
      return [];
    }
  }

  async getDatabase() {
    return await openDB(DB_NAME, DB_VERSION);
  }

  filterConnections(connections, minConfidence, preferredTypes) {
    let filtered = connections.filter(conn => conn.confidence >= minConfidence);
    
    if (preferredTypes && preferredTypes.length > 0) {
      filtered = filtered.filter(conn => preferredTypes.includes(conn.connectionType));
    }

    return filtered;
  }

  rankConnections(connections, sourceVideo) {
    // Multi-factor ranking (original algorithm)
    return connections.sort((a, b) => {
      // Primary: confidence * strength
      const scoreA = a.confidence * a.strength;
      const scoreB = b.confidence * b.strength;
      
      if (scoreA !== scoreB) return scoreB - scoreA;
      
      // Secondary: connection type preference
      const typeScores = {
        'thematic-similarity': 10,
        'follows-from': 9,
        'leads-to': 8,
        'same-author': 7,
        'complementary': 6,
        'user-pattern': 5
      };
      
      return (typeScores[b.connectionType] || 0) - (typeScores[a.connectionType] || 0);
    });
  }

  buildDiscoveryResult(sourceVideoId, connections, totalCandidates, processingTime, strategies, allConnections) {
    // Calculate distributions
    const confidenceDistribution = {};
    const typeDistribution = {};

    allConnections.forEach(conn => {
      const confidenceBucket = Math.floor(conn.confidence * 10) / 10;
      confidenceDistribution[confidenceBucket] = (confidenceDistribution[confidenceBucket] || 0) + 1;
      
      typeDistribution[conn.connectionType] = (typeDistribution[conn.connectionType] || 0) + 1;
    });

    return {
      sourceVideoId,
      suggestions: connections,
      totalCandidatesAnalyzed: totalCandidates,
      processingTimeMs: Math.round(processingTime),
      discoveryMetadata: {
        strategiesUsed: strategies,
        confidenceDistribution,
        typeDistribution
      }
    };
  }

  async analyzeTopicalSimilarity(video1, video2) {
    // Simple topical similarity based on title keywords (Spec 012: no description)
    const text1 = `${video1.title}`.toLowerCase();
    const text2 = `${video2.title}`.toLowerCase();
    
    const words1 = new Set(text1.split(/\s+/).filter(word => word.length > 3));
    const words2 = new Set(text2.split(/\s+/).filter(word => word.length > 3));
    
    const intersection = new Set([...words1].filter(word => words2.has(word)));
    const union = new Set([...words1, ...words2]);
    
    return intersection.size / union.size; // Jaccard similarity
  }
}

export { ConnectionDiscovery, ConnectionDiscovery as ConnectionDiscoverySystem };