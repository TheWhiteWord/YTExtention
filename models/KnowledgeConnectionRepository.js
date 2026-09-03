/**
 * KnowledgeConnectionRepository.js - YouTube Knowledge Shelf Relationship Mapping
 * =============================================================================
 * 
 * Manages discovered relationships between videos with enhanced metadata for
 * cross-video learning paths and content recommendations. Builds on existing
 * ConnectionDiscovery and SimilarityMatcher services.
 * 
 * NEW FILE - No conflicts with existing functionality
 * 
 * Version: 1.0.0 - Architecture Realignment
 * Target: Chrome Extension MV3, IndexedDB, Vanilla JavaScript
 */

import { BaseRepository } from './BaseRepository.js';

class KnowledgeConnectionRepository extends BaseRepository {
  constructor() {
    super(); // Phase 8: Added optimization indexes (v9) → v10 (studies migration)
  }

  /**
   * Setup database schema (extracted for reuse)
   */
  _setupStores(db, oldVersion, newVersion) {
    console.log(`📊 Setting up KnowledgeConnection database v${newVersion}`);
    
    // The main VideoEntryRepository handles the complete schema setup
    // This is just a safety check in case KnowledgeConnection is accessed first
    if (!db.objectStoreNames.contains('knowledgeConnections')) {
      const connectionStore = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
      connectionStore.createIndex('bySource', 'sourceVideoId');
      connectionStore.createIndex('byTarget', 'targetVideoId');
      connectionStore.createIndex('byStrength', 'relationship.strength');
      connectionStore.createIndex('byType', 'connectionType');
    }
  }

  /**
   * Create new knowledge connection
   */
  async create(input) {
    return this._executeWithRetry('create', async () => {
      const db = await this.getDatabase();
      
      // Validate required fields
      if (!input.sourceVideoId || !input.targetVideoId) {
        throw new Error('Source and target video IDs are required');
      }
      
      if (input.sourceVideoId === input.targetVideoId) {
        throw new Error('Source and target video IDs cannot be the same (no self-references)');
      }
      
      if (!input.connectionType || !['thematic-similarity', 'thematic-embedding', 'follows-from', 'leads-to', 'same-author', 'complementary', 'concept_bridge'].includes(input.connectionType)) {
        throw new Error('Valid connection type is required (thematic-similarity, thematic-embedding, follows-from, leads-to, same-author, complementary, concept_bridge)');
      }
      
      if (typeof input.similarityScore !== 'number' || input.similarityScore < 0 || input.similarityScore > 1) {
        throw new Error('Similarity score must be a number between 0 and 1');
      }

      // Check for existing connection (same pair + same type)
      const existing = await this.findByVideoPair(input.sourceVideoId, input.targetVideoId, input.connectionType);
      if (existing) {
        throw new Error(`Connection already exists between ${input.sourceVideoId} and ${input.targetVideoId} (type: ${input.connectionType})`);
      }

      const now = new Date().toISOString();
      const connection = {
        connectionId: this.generateId(),
        sourceVideoId: input.sourceVideoId,
        targetVideoId: input.targetVideoId,
        
        // Connection Analysis (from existing SimilarityMatcher)
        connectionType: input.connectionType,
        similarityScore: input.similarityScore,
        matchingStrategy: input.matchingStrategy || 'content',
        
        // Enhanced Relationship Metadata
        relationship: {
          strength: this.calculateStrength(input.similarityScore),
          direction: input.direction || 'bidirectional',
          learningSequence: input.learningSequence || 'parallel',
          topicOverlap: input.topicOverlap || [],
          conceptProgression: {
            sharedConcepts: input.conceptProgression?.sharedConcepts || [],
            advancedConcepts: input.conceptProgression?.advancedConcepts || [],
            prerequisiteConcepts: input.conceptProgression?.prerequisiteConcepts || []
          }
        },
        
        // User Validation (initially empty)
        userFeedback: {
          validated: false,
          rating: null,
          notes: null,
          lastReviewed: null
        },
        
        // AI Analysis Metadata
        analysis: {
          confidence: input.confidence || input.similarityScore,
          reasoning: input.reasoning || null,
          ollamaModel: input.ollamaModel || null,
          promptVersion: input.promptVersion || null,
          alternativeConnections: input.alternativeConnections || []
        },

        // Concept bridge fields (only populated for connectionType === 'concept_bridge')
        sourceSectionTitle: input.sourceSectionTitle || null,
        targetSectionTitle: input.targetSectionTitle || null,
        sourceRepStart: input.sourceRepStart || null,
        targetRepStart: input.targetRepStart || null,

        // Extended metadata (discovery strategy, scores, section pairs)
        metadata: input.metadata || null,

        // Section evidence (enriched connections)
        sectionEvidence: input.sectionEvidence || null,

        // Timestamps
        discoveredAt: now,
        lastAnalyzed: now
      };

      await db.add('knowledgeConnections', connection);
      console.log('Knowledge connection created:', 
                  `${input.sourceVideoId} → ${input.targetVideoId} (${input.connectionType})`);
      
      return connection;
    }, input);
  }

  /**
   * Update existing connection
   */
  async update(connectionId, updates) {
    return this._executeWithRetry('update', async () => {
      const db = await this.getDatabase();
      
      const existing = await this.findById(connectionId);
      if (!existing) {
        throw new Error(`Knowledge connection ${connectionId} not found`);
      }

      // Don't allow changing source/target video IDs
      if (updates.sourceVideoId || updates.targetVideoId) {
        throw new Error('Cannot change source or target video IDs of existing connection');
      }

      const updatedConnection = {
        ...existing,
        ...updates,
        lastAnalyzed: new Date().toISOString()
      };

      await db.put('knowledgeConnections', updatedConnection);
      console.log('Knowledge connection updated:', connectionId);
      
      return updatedConnection;
    }, { connectionId, updates });
  }

  /**
   * Update user feedback for connection
   */
  async updateUserFeedback(connectionId, feedback) {
    return this._executeWithRetry('updateUserFeedback', async () => {
      const existing = await this.findById(connectionId);
      if (!existing) {
        throw new Error(`Knowledge connection ${connectionId} not found`);
      }

      const updatedFeedback = {
        ...existing.userFeedback,
        ...feedback,
        lastReviewed: new Date().toISOString()
      };

      return await this.update(connectionId, {
        userFeedback: updatedFeedback
      });
    }, { connectionId, feedback });
  }

  /**
   * Get connection by ID
   */
  async findById(connectionId) {
    const db = await this.getDatabase();
    return await db.get('knowledgeConnections', connectionId);
  }

  /**
   * Find connection between two specific videos
   * @param {string} [connectionType] - Optional: match only this connection type
   */
  async findByVideoPair(sourceVideoId, targetVideoId, connectionType = null) {
    const db = await this.getDatabase();
    const allConnections = await db.getAll('knowledgeConnections');
    
    return allConnections.find(conn => {
      if (connectionType && conn.connectionType !== connectionType) return false;
      return (conn.sourceVideoId === sourceVideoId && conn.targetVideoId === targetVideoId) ||
        (conn.sourceVideoId === targetVideoId && conn.targetVideoId === sourceVideoId && 
         conn.relationship?.direction === 'bidirectional');
    });
  }

  /**
   * Get all connections for a specific video (as source or target)
   */
  async getConnectionsForVideo(videoId) {
    const db = await this.getDatabase();
    
    try {
      // Get connections where video is source
      const asSource = await db.getAllFromIndex('knowledgeConnections', 'bySource', videoId);
      
      // Get connections where video is target
      const asTarget = await db.getAllFromIndex('knowledgeConnections', 'byTarget', videoId);
      
      return {
        asSource,
        asTarget,
        all: [...asSource, ...asTarget]
      };
    } catch (error) {
      console.error('Error getting connections for video:', error);
      return { asSource: [], asTarget: [], all: [] };
    }
  }

  /**
   * Get connections by strength level
   */
  async getConnectionsByStrength(strength) {
    const db = await this.getDatabase();
    
    try {
      return await db.getAllFromIndex('knowledgeConnections', 'byStrength', strength);
    } catch (error) {
      // Fallback if index doesn't exist
      const allConnections = await db.getAll('knowledgeConnections');
      return allConnections.filter(conn => conn.relationship?.strength === strength);
    }
  }

  /**
   * Get connections by type
   */
  async getConnectionsByType(connectionType) {
    const db = await this.getDatabase();
    
    try {
      return await db.getAllFromIndex('knowledgeConnections', 'byType', connectionType);
    } catch (error) {
      // Fallback if index doesn't exist
      const allConnections = await db.getAll('knowledgeConnections');
      return allConnections.filter(conn => conn.connectionType === connectionType);
    }
  }

  /**
   * Search connections with filters
   */
  async search(filters = {}) {
    const db = await this.getDatabase();
    let connections = await db.getAll('knowledgeConnections');

    // Filter by video ID (either source or target)
    if (filters.videoId) {
      connections = connections.filter(conn => 
        conn.sourceVideoId === filters.videoId || conn.targetVideoId === filters.videoId
      );
    }

    // Filter by connection type
    if (filters.connectionType) {
      connections = connections.filter(conn => conn.connectionType === filters.connectionType);
    }

    // Filter by strength
    if (filters.strength) {
      connections = connections.filter(conn => conn.relationship?.strength === filters.strength);
    }

    // Filter by minimum similarity score
    if (filters.minSimilarityScore !== undefined) {
      connections = connections.filter(conn => conn.similarityScore >= filters.minSimilarityScore);
    }

    // Filter by user validation status
    if (filters.validated !== undefined) {
      connections = connections.filter(conn => conn.userFeedback?.validated === filters.validated);
    }

    // Filter by minimum user rating
    if (filters.minRating !== undefined) {
      connections = connections.filter(conn => 
        conn.userFeedback?.rating !== null && conn.userFeedback.rating >= filters.minRating
      );
    }

    // Sort by similarity score (highest first) by default
    connections.sort((a, b) => b.similarityScore - a.similarityScore);

    if (filters.sortBy === 'strength') {
      const strengthOrder = { strong: 3, moderate: 2, weak: 1 };
      connections.sort((a, b) => 
        (strengthOrder[b.relationship?.strength] || 0) - (strengthOrder[a.relationship?.strength] || 0)
      );
    } else if (filters.sortBy === 'discovered') {
      connections.sort((a, b) => new Date(b.discoveredAt) - new Date(a.discoveredAt));
    } else if (filters.sortBy === 'userRating') {
      connections.sort((a, b) => (b.userFeedback?.rating || 0) - (a.userFeedback?.rating || 0));
    }

    return connections;
  }

  /**
   * Get learning path from a source video (prerequisite → follow-up chain)
   */
  async getLearningPath(startVideoId, maxDepth = 5) {
    const path = {
      prerequisites: [],
      followUps: [],
      totalDepth: 0
    };

    // Get prerequisite chain (backward path)
    const prerequisites = await this.getPrerequisiteChain(startVideoId, maxDepth);
    path.prerequisites = prerequisites.reverse(); // Earliest to latest

    // Get follow-up chain (forward path)  
    const followUps = await this.getFollowUpChain(startVideoId, maxDepth);
    path.followUps = followUps;

    path.totalDepth = prerequisites.length + followUps.length;

    return path;
  }

  /**
   * Get prerequisite chain (videos that should be watched first)
   */
  async getPrerequisiteChain(videoId, maxDepth = 5, visited = new Set()) {
    if (maxDepth <= 0 || visited.has(videoId)) {
      return [];
    }

    visited.add(videoId);
    const connections = await this.getConnectionsForVideo(videoId);
    
    // Find connections where current video is the target and relationship is sequential
    const prerequisites = connections.asTarget.filter(conn => 
      conn.relationship?.learningSequence === 'prerequisite' ||
      (conn.connectionType === 'sequential' && conn.relationship?.direction === 'source_to_target')
    );

    const chain = [];
    for (const conn of prerequisites) {
      const prereqVideo = conn.sourceVideoId;
      if (!visited.has(prereqVideo)) {
        // Recursively get prerequisites of prerequisites
        const deeperChain = await this.getPrerequisiteChain(prereqVideo, maxDepth - 1, visited);
        chain.push(...deeperChain, prereqVideo);
      }
    }

    return chain;
  }

  /**
   * Get follow-up chain (videos that should be watched next)
   */
  async getFollowUpChain(videoId, maxDepth = 5, visited = new Set()) {
    if (maxDepth <= 0 || visited.has(videoId)) {
      return [];
    }

    visited.add(videoId);
    const connections = await this.getConnectionsForVideo(videoId);
    
    // Find connections where current video is the source and relationship is sequential
    const followUps = connections.asSource.filter(conn => 
      conn.relationship?.learningSequence === 'follow_up' ||
      (conn.connectionType === 'sequential' && conn.relationship?.direction === 'source_to_target')
    );

    const chain = [];
    for (const conn of followUps) {
      const followUpVideo = conn.targetVideoId;
      if (!visited.has(followUpVideo)) {
        chain.push(followUpVideo);
        // Recursively get follow-ups of follow-ups
        const deeperChain = await this.getFollowUpChain(followUpVideo, maxDepth - 1, visited);
        chain.push(...deeperChain);
      }
    }

    return chain;
  }

  /**
   * Get related videos (topical connections)
   */
  async getRelatedVideos(videoId, limit = 10) {
    const connections = await this.getConnectionsForVideo(videoId);
    
    // Focus on topical and complementary connections
    const relatedConnections = connections.all.filter(conn => 
      conn.connectionType === 'topical' || conn.connectionType === 'complementary'
    );

    // Sort by similarity score
    relatedConnections.sort((a, b) => b.similarityScore - a.similarityScore);

    // Extract the related video IDs
    const relatedVideoIds = relatedConnections
      .slice(0, limit)
      .map(conn => conn.sourceVideoId === videoId ? conn.targetVideoId : conn.sourceVideoId);

    return relatedVideoIds;
  }

  /**
   * Find connections by source video ID
   */
  async findBySourceVideo(sourceVideoId) {
    const db = await this.getDatabase();
    const tx = db.transaction(['knowledgeConnections'], 'readonly');
    const store = tx.objectStore('knowledgeConnections');
    const index = store.index('bySource');
    return await index.getAll(sourceVideoId);
  }

  /**
   * Find connections by video ID (both source and target)
   */
  async findByVideo(videoId) {
    const db = await this.getDatabase();
    const tx = db.transaction(['knowledgeConnections'], 'readonly');
    const store = tx.objectStore('knowledgeConnections');
    
    // Get connections where this video is either source or target
    const sourceIndex = store.index('bySource');
    const targetIndex = store.index('byTarget');
    
    const [asSource, asTarget] = await Promise.all([
      sourceIndex.getAll(videoId),
      targetIndex.getAll(videoId)
    ]);
    
    // Combine and deduplicate
    const allConnections = [...asSource, ...asTarget];
    const unique = allConnections.filter((conn, index, arr) => 
      arr.findIndex(c => c.connectionId === conn.connectionId) === index
    );
    
    return unique;
  }

  /**
   * Delete connection
   */
  async delete(connectionId) {
    return this._executeWithRetry('delete', async () => {
      const db = await this.getDatabase();
      
      const connection = await this.findById(connectionId);
      if (!connection) {
        throw new Error(`Knowledge connection ${connectionId} not found`);
      }

      await db.delete('knowledgeConnections', connectionId);
      console.log('Knowledge connection deleted:', connectionId);
      return true;
    });
  }

  /**
   * Delete all connections for a video (when video is deleted)
   */
  async deleteConnectionsForVideo(videoId) {
    return this._executeWithRetry('deleteConnectionsForVideo', async () => {
      const db = await this.getDatabase();
      const connections = await this.getConnectionsForVideo(videoId);
      
      let deletedCount = 0;
      for (const connection of connections.all) {
        await db.delete('knowledgeConnections', connection.connectionId);
        deletedCount++;
      }
      
      console.log(`Deleted ${deletedCount} connections for video ${videoId}`);
      return deletedCount;
    });
  }

  /**
   * Get connection statistics
   */
  async getStats() {
    const db = await this.getDatabase();
    const allConnections = await db.getAll('knowledgeConnections');
    
    const stats = {
      total: allConnections.length,
      
      byType: {
        topical: allConnections.filter(c => c.connectionType === 'topical').length,
        sequential: allConnections.filter(c => c.connectionType === 'sequential').length,
        complementary: allConnections.filter(c => c.connectionType === 'complementary').length,
        contrasting: allConnections.filter(c => c.connectionType === 'contrasting').length
      },
      
      byStrength: {
        strong: allConnections.filter(c => c.relationship?.strength === 'strong').length,
        moderate: allConnections.filter(c => c.relationship?.strength === 'moderate').length,
        weak: allConnections.filter(c => c.relationship?.strength === 'weak').length
      },
      
      userValidation: {
        validated: allConnections.filter(c => c.userFeedback?.validated).length,
        unvalidated: allConnections.filter(c => !c.userFeedback?.validated).length,
        withRating: allConnections.filter(c => c.userFeedback?.rating !== null).length
      },
      
      averageSimilarityScore: allConnections.length > 0 ?
        allConnections.reduce((sum, c) => sum + c.similarityScore, 0) / allConnections.length : 0,
      
      averageUserRating: (() => {
        const rated = allConnections.filter(c => c.userFeedback?.rating !== null);
        return rated.length > 0 ?
          rated.reduce((sum, c) => sum + c.userFeedback.rating, 0) / rated.length : 0;
      })(),
      
      connectedVideos: new Set([
        ...allConnections.map(c => c.sourceVideoId),
        ...allConnections.map(c => c.targetVideoId)
      ]).size
    };
    
    return stats;
  }

  /**
   * Bulk create connections (for batch processing)
   */
  async createBulk(connections) {
    const results = [];
    
    for (const connectionData of connections) {
      try {
        const connection = await this.create(connectionData);
        results.push({ success: true, connection });
      } catch (error) {
        results.push({ success: false, error: error.message, data: connectionData });
      }
    }
    
    return results;
  }

  // Helper methods

  generateId() {
    return 'conn_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * Calculate connection strength based on similarity score
   */
  calculateStrength(similarityScore) {
    if (similarityScore >= 0.8) return 'strong';
    if (similarityScore >= 0.5) return 'moderate';
    return 'weak';
  }

  /**
   * Validate connection input
   */
  validateConnectionInput(input) {
    const errors = [];
    
    if (!input.sourceVideoId) {
      errors.push('sourceVideoId is required');
    }
    
    if (!input.targetVideoId) {
      errors.push('targetVideoId is required');
    }
    
    if (input.sourceVideoId === input.targetVideoId) {
      errors.push('sourceVideoId and targetVideoId cannot be the same');
    }
    
    const validTypes = ['topical', 'sequential', 'complementary', 'contrasting'];
    if (!input.connectionType || !validTypes.includes(input.connectionType)) {
      errors.push(`connectionType must be one of: ${validTypes.join(', ')}`);
    }
    
    if (typeof input.similarityScore !== 'number' || input.similarityScore < 0 || input.similarityScore > 1) {
      errors.push('similarityScore must be a number between 0 and 1');
    }
    
    return errors;
  }

  /**
   * Get network graph data for visualization
   */
  async getNetworkGraph(centerVideoId, depth = 2) {
    const nodes = new Map();
    const edges = [];
    const visited = new Set();
    
    // Build network starting from center video
    await this.buildNetworkRecursive(centerVideoId, depth, nodes, edges, visited);
    
    return {
      nodes: Array.from(nodes.values()),
      edges: edges,
      centerNode: centerVideoId
    };
  }

  /**
   * Recursively build network graph
   */
  async buildNetworkRecursive(videoId, remainingDepth, nodes, edges, visited) {
    if (remainingDepth <= 0 || visited.has(videoId)) {
      return;
    }
    
    visited.add(videoId);
    
    // Add node if not already added
    if (!nodes.has(videoId)) {
      nodes.set(videoId, {
        id: videoId,
        type: 'video'
      });
    }
    
    // Get connections for this video
    const connections = await this.getConnectionsForVideo(videoId);
    
    for (const connection of connections.all) {
      const otherVideoId = connection.sourceVideoId === videoId ? 
        connection.targetVideoId : connection.sourceVideoId;
      
      // Add edge
      edges.push({
        source: connection.sourceVideoId,
        target: connection.targetVideoId,
        type: connection.connectionType,
        strength: connection.relationship?.strength,
        similarityScore: connection.similarityScore
      });
      
      // Recursively process connected video
      await this.buildNetworkRecursive(otherVideoId, remainingDepth - 1, nodes, edges, visited);
    }
  }
}

export { KnowledgeConnectionRepository };