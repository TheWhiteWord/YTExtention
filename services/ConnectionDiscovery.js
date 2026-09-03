// ConnectionDiscovery.js - Converted from TypeScript (541 lines preserved)
// AI-powered relationship discovery across user's video collection

import { SimilarityMatcher } from '../algorithms/SimilarityMatcher.js';
import { openDB } from './vendored/idb/index.js';
import { DB_NAME, DB_SCHEMA_VERSION } from '../lib/db-schema-version.js';

// DB identity must match background.js (YouTubeCollections, store videoEntries).
// Opening at a lower version than an existing DB throws VersionError, so we use the shared constant.
const DB_VERSION = DB_SCHEMA_VERSION;

// L1 similarity bands for strategy routing
const L1_HIGH_THRESHOLD = 0.70;      // Sequential/complementary target zone
const L1_MEDIUM_MIN = 0.50;          // Thematic lower bound
const L1_MEDIUM_MAX = 0.70;          // Thematic upper bound
const L2_CONCEPT_BRIDGE_THRESHOLD = 0.78;  // Section-level concept bridge

class ConnectionDiscovery {
  constructor(options = {}) {
    this.algorithmVersion = '1.0.0';
    this.defaultMaxSuggestions = 10;
    this.defaultMinConfidence = 0.6;
    this.embeddingSimilarityThreshold = options.embeddingSimilarityThreshold || 0.7;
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

      // Apply cascade discovery strategies
      const allConnections = [];
      const strategiesUsed = [];

      // Stage 1: L1 embedding similarity (cheap pre-filter) — all candidates
      // This produces both connections AND per-candidate similarity scores for banded routing
      const { connections: embeddingConnections, candidateScores } =
        await this.findEmbeddingSimilarityConnections(sourceVideo, candidates);
      allConnections.push(...embeddingConnections);
      if (embeddingConnections.length > 0) strategiesUsed.push('embedding-similarity');

      // Compute bands from L1 scores
      const embeddingCandidateIds = new Set(
        embeddingConnections.map(c => c.targetVideoId)
      );
      const highSimilarityCandidates = candidates.filter(c => embeddingCandidateIds.has(c.videoEntryId));

      const mediumSimilarityCandidates = candidates.filter(c => {
        const score = candidateScores.get(c.videoEntryId);
        return score !== undefined && score >= L1_MEDIUM_MIN && score < L1_MEDIUM_MAX;
      });

      const lowSimilarityCandidates = candidates.filter(c => {
        const score = candidateScores.get(c.videoEntryId);
        return score !== undefined && score < L1_MEDIUM_MIN;
      });

      // Stage 2: Expensive LLM strategies on high-similarity band (≥0.70)
      const sequentialConnections = await this.findSequentialConnections(sourceVideo, highSimilarityCandidates);
      allConnections.push(...sequentialConnections);
      if (sequentialConnections.length > 0) strategiesUsed.push('sequential');

      const complementaryConnections = await this.findComplementaryConnections(sourceVideo, highSimilarityCandidates);
      allConnections.push(...complementaryConnections);
      if (complementaryConnections.length > 0) strategiesUsed.push('complementary');

      // Stage 3: Thematic on medium-similarity band (0.50–0.70) — where thematic connections live
      const thematicConnections = await this.findThematicConnections(sourceVideo, mediumSimilarityCandidates);
      allConnections.push(...thematicConnections);
      if (thematicConnections.length > 0) strategiesUsed.push('thematic');

      // Author matching on ALL candidates (cheap, string-based)
      const authorConnections = await this.findAuthorConnections(sourceVideo, candidates);
      allConnections.push(...authorConnections);
      if (authorConnections.length > 0) strategiesUsed.push('author');

      // Stage 4: L2 section connections (concept bridges) on medium+low band
      // Uses existing section embeddings — zero LLM cost
      // Run on medium + low bands (L1 < 0.70) since high band already has embedding/thematic
      const bridgeCandidates = candidates.filter(c => {
        const score = candidateScores.get(c.videoEntryId);
        return score !== undefined && score < L1_HIGH_THRESHOLD;
      });

      if (sourceVideo.sections && sourceVideo.sections.length > 0 && bridgeCandidates.length > 0) {
        const conceptBridgeConnections = await this.findConceptBridgeConnections(
          sourceVideo,
          bridgeCandidates
        );
        allConnections.push(...conceptBridgeConnections);
        if (conceptBridgeConnections.length > 0) strategiesUsed.push('concept-bridge');
      }

      // Stage 5: Enrich connections with section evidence
      // For each non-bridge connection, find top section pairs that explain WHY
      const enrichedConnections = await this.enrichConnectionsWithSectionEvidence(
        sourceVideo,
        allConnections.filter(c => c.connectionType !== 'concept_bridge')
      );

      // Filter and rank connections (original algorithm)
      const filteredConnections = this.filterConnections(
        enrichedConnections, 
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
        const similarity = await this.similarityMatcher.calculateThematicSimilarity(
          sourceVideo,
          candidate
        );

        // Category bonus: small additive boost for same-category pairs
        const sameCategory = sourceVideo.aiInsights?.suggestedCategoryId &&
                             sourceVideo.aiInsights.suggestedCategoryId === candidate.aiInsights?.suggestedCategoryId;
        const categoryBonus = sameCategory ? 0.1 : 0;

        const finalScore = Math.min(1.0, similarity.score + categoryBonus);

        if (finalScore > 0.7) {
          connections.push({
            targetVideoId: candidate.videoEntryId,
            connectionType: 'thematic-similarity',
            strength: Math.round(finalScore * 10),
            confidence: similarity.confidence,
            rationale: sameCategory
              ? `Same category: ${sourceVideo.aiInsights.suggestedCategoryId}. Similar themes: ${similarity.commonThemes.join(', ')}`
              : `Similar themes: ${similarity.commonThemes.join(', ')}`,
            evidence: similarity.evidence,
            recommendedAction: 'view-next',
            metadata: {
              discoveryStrategy: 'thematic-similarity',
              discoveredAt: new Date().toISOString(),
              algorithmVersion: this.algorithmVersion,
              similarityScore: finalScore,
              commonThemes: similarity.commonThemes,
              sameCategory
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
   * Returns both connections AND a score map for banded strategy routing.
   *
   * @param {Object} sourceVideo - Source video with `embedding` field
   * @param {Array<Object>} candidates - Candidate videos with `embedding` field
   * @param {number} [threshold] - Minimum similarity score
   * @returns {Promise<{connections: Array<Connection>, candidateScores: Map<string, number>}>}
   */
  async findEmbeddingSimilarityConnections(sourceVideo, candidates, threshold = this.embeddingSimilarityThreshold) {
    const connections = [];
    const candidateScores = new Map();

    if (!sourceVideo.embedding || !(sourceVideo.embedding instanceof Float32Array)) {
      return { connections, candidateScores };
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

        // Always record the score for banded routing (even below threshold)
        candidateScores.set(candidate.videoEntryId, dotProduct);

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

    return { connections, candidateScores };
  }

  /**
   * Spot-check utility: returns embedding candidates above threshold for manual review.
   * Use this to eyeball false-positive rate before committing to a threshold.
   *
   * @param {Object} sourceVideo - Source video with embedding
   * @param {Array<Object>} candidates - All candidate videos
   * @param {number} [threshold] - Override default threshold
   * @returns {Promise<Array<{targetVideoId: string, score: number, title: string}>>}
   */
  async spotCheckEmbeddingCandidates(sourceVideo, candidates, threshold = this.embeddingSimilarityThreshold) {
    if (!sourceVideo.embedding || !(sourceVideo.embedding instanceof Float32Array)) {
      return [];
    }

    const results = [];
    for (const candidate of candidates) {
      if (!candidate.embedding || !(candidate.embedding instanceof Float32Array)) {
        continue;
      }

      let dotProduct = 0;
      const minLen = Math.min(sourceVideo.embedding.length, candidate.embedding.length);
      for (let i = 0; i < minLen; i++) {
        dotProduct += sourceVideo.embedding[i] * candidate.embedding[i];
      }

      if (dotProduct >= threshold) {
        results.push({
          targetVideoId: candidate.videoEntryId,
          score: dotProduct,
          title: candidate.title
        });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Find sequential relationships (prerequisites, follow-ups)
   * LIMITATION: Currently title-keyword based only. Detects explicit numbering
   * (Part 1→2) and keywords (intro/advanced). Does NOT understand semantic
   * progression — e.g., "Taoism Explained" → "Stoicism vs Taoism" won't trigger.
   * Future improvement: use tag/embedding progression analysis or LLM.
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
        const topicalSimilarity = await this.analyzeTopicalSimilarity(sourceVideo, video);
        
        connections.push({
          targetVideoId: video.videoEntryId,
          connectionType: 'same-author',
          strength: Math.min(10, Math.round((0.5 + topicalSimilarity * 0.5) * 10)),
          confidence: 0.7 + (topicalSimilarity > 0.5 ? 0.2 : 0),
          rationale: `Same creator: ${video.channelTitle}`,
          evidence: [`Same channel: ${video.channelTitle}`, `Topical overlap: ${Math.round(topicalSimilarity * 100)}%`],
          recommendedAction: 'view-next',
          metadata: {
            discoveryStrategy: 'same-author',
            discoveredAt: new Date().toISOString(),
            algorithmVersion: this.algorithmVersion,
            topicalSimilarity: topicalSimilarity
          }
        });
      } catch (error) {
        console.error(`Error analyzing author connection with ${video.videoEntryId}:`, error);
      }
    }

    return connections;
  }

  /**
   * Find complementary content (fills knowledge gaps)
   * LIMITATION: Currently title-keyword based only. Detects format differences
   * (theory vs practical) and skill levels (beginner vs advanced) from titles.
   * Two videos covering different aspects of the same topic won't be flagged
   * unless their titles contain the right keywords.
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
   * Derive repStart from segStart index using the video's transcript.
   * @private
   */
  _getSectionStart(section, transcript) {
    return transcript[section.segStart]?.start ?? 0;
  }

  /**
   * Find concept bridge connections via L2 section embedding comparison.
   * For videos that scored below L1 threshold, compare section embeddings to find
   * concept-level connections the L1 video-level comparison missed.
   *
   * Produces `concept_bridge` connection type with section titles + timestamps.
   * Uses existing L2 section embeddings — zero LLM cost.
   *
   * @param {Object} sourceVideo - Source video with `sections` array
   * @param {Array<Object>} candidates - Low-similarity candidates (L1 < 0.50)
   * @returns {Promise<Array<Connection>>}
   */
  async findConceptBridgeConnections(sourceVideo, candidates) {
    const connections = [];
    const sourceSections = sourceVideo.sections;

    if (!sourceSections || sourceSections.length === 0) return connections;

    for (const candidate of candidates) {
      if (!candidate.sections || candidate.sections.length === 0) continue;

      // Collect all section-pair scores for this candidate
      const sectionPairs = [];

      for (const srcSection of sourceVideo.sections) {
        if (!srcSection.embedding || !(srcSection.embedding instanceof Float32Array)) continue;

        for (const candSection of candidate.sections) {
          if (!candSection.embedding || !(candSection.embedding instanceof Float32Array)) continue;

          // Dot product (both normalized)
          let dotProduct = 0;
          const minLen = Math.min(srcSection.embedding.length, candSection.embedding.length);
          for (let i = 0; i < minLen; i++) {
            dotProduct += srcSection.embedding[i] * candSection.embedding[i];
          }

          if (dotProduct >= L2_CONCEPT_BRIDGE_THRESHOLD) {
            const srcTimestamp = this._deriveTimestamp(srcSection, sourceVideo.transcript);
            const candTimestamp = this._deriveTimestamp(candSection, candidate.transcript);
            sectionPairs.push({
              sourceSectionTitle: srcSection.title,
              targetSectionTitle: candSection.title,
              sourceSegStart: srcTimestamp,
              targetSegStart: candTimestamp,
              score: dotProduct
            });
          }
        }
      }

      if (sectionPairs.length === 0) continue;

      // Sort by score descending, take top pair
      sectionPairs.sort((a, b) => b.score - a.score);
      const topPair = sectionPairs[0];

      // Extract shared concepts from section titles (simple keyword overlap)
      const sourceWords = new Set(topPair.sourceSectionTitle.toLowerCase().split(/\s+/).filter(w => w.length > 3));
      const targetWords = new Set(topPair.targetSectionTitle.toLowerCase().split(/\s+/).filter(w => w.length > 3));
      const shared = [...sourceWords].filter(w => targetWords.has(w));

      connections.push({
        targetVideoId: candidate.videoEntryId,
        connectionType: 'concept_bridge',
        strength: Math.round(topPair.score * 10),
        confidence: Math.min(0.95, topPair.score),
        rationale: shared.length > 0 ? `Shared: ${shared.join(', ')}` : 'Concept overlap between sections',
        evidence: [`L2 section similarity: ${topPair.score.toFixed(3)}`],
        recommendedAction: 'view-section',
        sourceSectionTitle: topPair.sourceSectionTitle,
        targetSectionTitle: topPair.targetSectionTitle,
        sourceSegStart: topPair.sourceSegStart,
        targetSegStart: topPair.targetSegStart,
        metadata: {
          discoveryStrategy: 'concept-bridge',
          discoveredAt: new Date().toISOString(),
          algorithmVersion: this.algorithmVersion,
          similarityScore: topPair.score,
          sectionPairsCount: sectionPairs.length,
          sharedConcepts: shared
        }
      });
    }

    return connections;
  }

  /**
   * Enrich existing connections with section-level evidence.
   * For each connection, compare sections between the two videos to find
   * the top section pairs that explain WHY the connection exists.
   *
   * @param {Object} sourceVideo - Source video with `sections` array
   * @param {Array<Connection>} connections - Existing connections to enrich
   * @returns {Promise<Array<Connection>>} connections with sectionEvidence added
   */
  async enrichConnectionsWithSectionEvidence(sourceVideo, connections) {
    if (!sourceVideo.sections || sourceVideo.sections.length === 0) return connections;

    const enriched = [];

    for (const conn of connections) {
      // Skip author connections — they're purely lexical, no section evidence
      if (conn.connectionType === 'same-author') {
        enriched.push(conn);
        continue;
      }

      // Get the target video
      const targetVideo = await this.getVideoById(conn.targetVideoId);
      if (!targetVideo || !targetVideo.sections || targetVideo.sections.length === 0) {
        enriched.push(conn);
        continue;
      }

      // Find top section pairs
      const sectionPairs = [];

      for (const srcSection of sourceVideo.sections) {
        if (!srcSection.embedding || !(srcSection.embedding instanceof Float32Array)) continue;

        for (const candSection of targetVideo.sections) {
          if (!candSection.embedding || !(candSection.embedding instanceof Float32Array)) continue;

          // Dot product (both normalized)
          let dotProduct = 0;
          const minLen = Math.min(srcSection.embedding.length, candSection.embedding.length);
          for (let i = 0; i < minLen; i++) {
            dotProduct += srcSection.embedding[i] * candSection.embedding[i];
          }

          if (dotProduct >= L2_CONCEPT_BRIDGE_THRESHOLD) {
            const srcTimestamp = this._deriveTimestamp(srcSection, sourceVideo.transcript);
            const candTimestamp = this._deriveTimestamp(candSection, targetVideo.transcript);
            // Extract shared concepts from section titles
            const sourceWords = new Set(srcSection.title.toLowerCase().split(/\s+/).filter(w => w.length > 3));
            const targetWords = new Set(candSection.title.toLowerCase().split(/\s+/).filter(w => w.length > 3));
            const shared = [...sourceWords].filter(w => targetWords.has(w));

            sectionPairs.push({
              sourceSectionTitle: srcSection.title,
              targetSectionTitle: candSection.title,
              sourceSegStart: srcTimestamp,
              targetSegStart: candTimestamp,
              score: dotProduct,
              sharedConcepts: shared
            });
          }
        }
      }

      // Sort by score descending, take top 3 pairs
      sectionPairs.sort((a, b) => b.score - a.score);
      const topPairs = sectionPairs.slice(0, 3);

      if (topPairs.length > 0) {
        conn.sectionEvidence = topPairs.map(pair => ({
          sourceSectionTitle: pair.sourceSectionTitle,
          targetSectionTitle: pair.targetSectionTitle,
          sourceSegStart: pair.sourceSegStart,
          targetSegStart: pair.targetSegStart,
          similarityScore: pair.score,
          sharedConcepts: pair.sharedConcepts
        }));
      }

      enriched.push(conn);
    }

    return enriched;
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
    if (typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      return await globalThis.mockIDB.openDB(DB_NAME, DB_VERSION);
    }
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
        'thematic-embedding': 9,   // Backed by embedding similarity
        'thematic-similarity': 10,
        'follows-from': 9,
        'leads-to': 8,
        'same-author': 7,
        'complementary': 6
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

  /**
   * Derive a timestamp (in seconds) from a section's segStart/segEnd indices
   * using the video's transcript array. Falls back to 0 if transcript is missing.
   * @private
   */
  _deriveTimestamp(section, transcript) {
    if (!section || !transcript || !Array.isArray(transcript) || transcript.length === 0) {
      return 0;
    }
    const segStart = section.segStart ?? 0;
    const segEnd = section.segEnd ?? segStart;
    const startSeg = transcript[segStart];
    const endSeg = transcript[segEnd - 1];
    const start = startSeg?.start ?? 0;
    const end = endSeg?.end ?? (endSeg?.start ?? 0);
    return start;
  }
}

export { ConnectionDiscovery, ConnectionDiscovery as ConnectionDiscoverySystem };