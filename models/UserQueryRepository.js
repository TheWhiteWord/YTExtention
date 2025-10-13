/**
 * UserQueryRepository.js - YouTube Knowledge Shelf Conversational Queries
 * =====================================================================
 * 
 * Manages natural language queries and AI conversation history for Tier 3
 * conversational features. Stores user queries, AI responses, and learning
 * analytics for the YouTube Knowledge Shelf.
 * 
 * NEW FILE - No conflicts with existing functionality
 * 
 * Version: 1.0.0 - Architecture Realignment
 * Target: Chrome Extension MV3, IndexedDB, Vanilla JavaScript
 */

class UserQueryRepository {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.version = 2;
  }

  /**
   * Initialize repository (compatibility method for tests)
   */
  async initialize() {
    await this.getDatabase();
  }

  /**
   * Get database connection
   */
  async getDatabase() {
    let openDB;
    
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      openDB = globalThis.mockIDB.openDB;
    } else {
      const idb = await import('https://cdn.skypack.dev/idb');
      openDB = idb.openDB;
    }
    
    return await openDB(this.dbName, this.version, {
      upgrade(db, oldVersion, newVersion) {
        console.log(`📊 Setting up UserQuery database v${newVersion}`);
        
        // The main VideoEntryRepository handles the complete schema setup
        // This is just a safety check in case UserQuery is accessed first
        if (!db.objectStoreNames.contains('userQueries')) {
          const queryStore = db.createObjectStore('userQueries', { keyPath: 'queryId' });
          queryStore.createIndex('bySession', 'sessionId');
          queryStore.createIndex('byIntent', 'intent');
          queryStore.createIndex('byCreatedAt', 'createdAt');
        }
      }
    });
  }

  /**
   * Create new user query record
   */
  async create(input) {
    const db = await this.getDatabase();
    
    // Validate required fields
    if (!input.userInput || typeof input.userInput !== 'string' || input.userInput.trim().length === 0) {
      throw new Error('User input is required and must be non-empty string');
    }
    
    if (!input.intent || !['search', 'learn', 'explore', 'analyze', 'connect'].includes(input.intent)) {
      throw new Error('Valid intent is required (search, learn, explore, analyze, connect)');
    }

    const now = new Date().toISOString();
    const userQuery = {
      queryId: this.generateId(),
      sessionId: input.sessionId || this.generateSessionId(),
      
      // Query Details
      userInput: input.userInput.trim(),
      intent: input.intent,
      context: {
        currentVideo: input.context?.currentVideo || null,
        activeCollection: input.context?.activeCollection || null,
        recentVideos: input.context?.recentVideos || [],
        searchHistory: input.context?.searchHistory || []
      },
      
      // AI Response (initially null, updated later)
      response: {
        answer: null,
        relevantVideos: [],
        suggestedQueries: [],
        confidence: 0,
        processingTime: 0
      },
      
      // Learning Analytics (initially empty)
      outcome: {
        userSatisfaction: null,
        followupAction: null,
        learningGoal: null,
        knowledgeGap: []
      },
      
      // Timestamps
      createdAt: now,
      respondedAt: null
    };

    await db.add('userQueries', userQuery);
    console.log('User query created:', userQuery.userInput.substring(0, 50) + '...');
    
    return userQuery;
  }

  /**
   * Update query with AI response
   */
  async updateResponse(queryId, response) {
    const db = await this.getDatabase();
    
    const existing = await this.findById(queryId);
    if (!existing) {
      throw new Error(`User query ${queryId} not found`);
    }

    const updatedQuery = {
      ...existing,
      response: {
        ...existing.response,
        ...response,
        processingTime: response.processingTime || 0
      },
      respondedAt: new Date().toISOString()
    };

    await db.put('userQueries', updatedQuery);
    console.log('Query response updated:', queryId);
    
    return updatedQuery;
  }

  /**
   * Update query outcome with user feedback and learning analytics
   */
  async updateOutcome(queryId, outcome) {
    const db = await this.getDatabase();
    
    const existing = await this.findById(queryId);
    if (!existing) {
      throw new Error(`User query ${queryId} not found`);
    }

    const updatedQuery = {
      ...existing,
      outcome: {
        ...existing.outcome,
        ...outcome
      }
    };

    await db.put('userQueries', updatedQuery);
    console.log('Query outcome updated:', queryId);
    
    return updatedQuery;
  }

  /**
   * Get query by ID
   */
  async findById(queryId) {
    const db = await this.getDatabase();
    return await db.get('userQueries', queryId);
  }

  /**
   * Get queries by session ID (conversation history)
   */
  async getBySession(sessionId) {
    const db = await this.getDatabase();
    
    try {
      const queries = await db.getAllFromIndex('userQueries', 'bySession', sessionId);
      return queries.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } catch (error) {
      console.error('Error getting queries by session:', error);
      return [];
    }
  }

  /**
   * Get queries by intent type
   */
  async getByIntent(intent) {
    const db = await this.getDatabase();
    
    try {
      const queries = await db.getAllFromIndex('userQueries', 'byIntent', intent);
      return queries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } catch (error) {
      console.error('Error getting queries by intent:', error);
      return [];
    }
  }

  /**
   * Search queries by text content
   */
  async search(searchText, filters = {}) {
    const db = await this.getDatabase();
    let queries = await db.getAll('userQueries');

    // Apply text search
    if (searchText && searchText.trim()) {
      const searchTerms = searchText.toLowerCase().split(' ').filter(term => term.length > 0);
      
      queries = queries.filter(query => {
        const searchableText = [
          query.userInput,
          query.response?.answer || '',
          query.outcome?.learningGoal || ''
        ].join(' ').toLowerCase();

        return searchTerms.every(term => searchableText.includes(term));
      });
    }

    // Apply filters
    if (filters.intent) {
      queries = queries.filter(query => query.intent === filters.intent);
    }

    if (filters.sessionId) {
      queries = queries.filter(query => query.sessionId === filters.sessionId);
    }

    if (filters.hasResponse !== undefined) {
      queries = queries.filter(query => 
        filters.hasResponse ? query.respondedAt !== null : query.respondedAt === null
      );
    }

    if (filters.userSatisfaction) {
      queries = queries.filter(query => query.outcome?.userSatisfaction === filters.userSatisfaction);
    }

    if (filters.dateRange) {
      const startDate = new Date(filters.dateRange.start);
      const endDate = new Date(filters.dateRange.end);
      queries = queries.filter(query => {
        const queryDate = new Date(query.createdAt);
        return queryDate >= startDate && queryDate <= endDate;
      });
    }

    // Sort by creation date (most recent first)
    queries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return queries;
  }

  /**
   * Get recent queries (last N queries)
   */
  async getRecent(limit = 20) {
    const db = await this.getDatabase();
    
    try {
      const allQueries = await db.getAllFromIndex('userQueries', 'byCreatedAt');
      return allQueries.slice(-limit).reverse(); // Most recent first
    } catch (error) {
      // Fallback if index doesn't exist
      const allQueries = await db.getAll('userQueries');
      return allQueries
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, limit);
    }
  }

  /**
   * Get unanswered queries (pending AI response)
   */
  async getUnanswered() {
    const db = await this.getDatabase();
    const allQueries = await db.getAll('userQueries');
    
    return allQueries
      .filter(query => query.respondedAt === null)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  /**
   * Get all sessions with query counts
   */
  async getSessions() {
    const db = await this.getDatabase();
    const allQueries = await db.getAll('userQueries');
    
    const sessionMap = new Map();
    
    for (const query of allQueries) {
      const sessionId = query.sessionId;
      if (!sessionMap.has(sessionId)) {
        sessionMap.set(sessionId, {
          sessionId,
          queryCount: 0,
          firstQuery: query.createdAt,
          lastQuery: query.createdAt,
          intents: new Set()
        });
      }
      
      const session = sessionMap.get(sessionId);
      session.queryCount++;
      session.intents.add(query.intent);
      
      if (new Date(query.createdAt) < new Date(session.firstQuery)) {
        session.firstQuery = query.createdAt;
      }
      if (new Date(query.createdAt) > new Date(session.lastQuery)) {
        session.lastQuery = query.createdAt;
      }
    }
    
    return Array.from(sessionMap.values())
      .map(session => ({
        ...session,
        intents: Array.from(session.intents)
      }))
      .sort((a, b) => new Date(b.lastQuery) - new Date(a.lastQuery));
  }

  /**
   * Find queries by session ID
   */
  async findBySession(sessionId) {
    const db = await this.getDatabase();
    const tx = db.transaction(['userQueries'], 'readonly');
    const store = tx.objectStore('userQueries');
    const index = store.index('bySession');
    return await index.getAll(sessionId);
  }

  /**
   * Find queries by intent
   */
  async findByIntent(intent) {
    const db = await this.getDatabase();
    const tx = db.transaction(['userQueries'], 'readonly');
    const store = tx.objectStore('userQueries');
    const index = store.index('byIntent');
    return await index.getAll(intent);
  }

  /**
   * Delete query
   */
  async delete(queryId) {
    const db = await this.getDatabase();
    
    const query = await this.findById(queryId);
    if (!query) {
      throw new Error(`User query ${queryId} not found`);
    }

    await db.delete('userQueries', queryId);
    console.log('User query deleted:', queryId);
    return true;
  }

  /**
   * Delete entire session
   */
  async deleteSession(sessionId) {
    const db = await this.getDatabase();
    
    const sessionQueries = await this.getBySession(sessionId);
    
    for (const query of sessionQueries) {
      await db.delete('userQueries', query.queryId);
    }
    
    console.log('Session deleted:', sessionId, `(${sessionQueries.length} queries)`);
    return sessionQueries.length;
  }

  /**
   * Get query statistics and analytics
   */
  async getStats() {
    const db = await this.getDatabase();
    const allQueries = await db.getAll('userQueries');
    
    const stats = {
      total: allQueries.length,
      answered: allQueries.filter(q => q.respondedAt !== null).length,
      unanswered: allQueries.filter(q => q.respondedAt === null).length,
      
      byIntent: {
        search: allQueries.filter(q => q.intent === 'search').length,
        learn: allQueries.filter(q => q.intent === 'learn').length,
        explore: allQueries.filter(q => q.intent === 'explore').length,
        analyze: allQueries.filter(q => q.intent === 'analyze').length,
        connect: allQueries.filter(q => q.intent === 'connect').length
      },
      
      satisfaction: {
        helpful: allQueries.filter(q => q.outcome?.userSatisfaction === 'helpful').length,
        neutral: allQueries.filter(q => q.outcome?.userSatisfaction === 'neutral').length,
        unhelpful: allQueries.filter(q => q.outcome?.userSatisfaction === 'unhelpful').length,
        noFeedback: allQueries.filter(q => q.outcome?.userSatisfaction === null).length
      },
      
      sessions: new Set(allQueries.map(q => q.sessionId)).size,
      
      averageResponseTime: allQueries.filter(q => q.response?.processingTime > 0)
        .reduce((sum, q) => sum + q.response.processingTime, 0) / 
        Math.max(1, allQueries.filter(q => q.response?.processingTime > 0).length),
      
      timeRange: {
        first: allQueries.length > 0 ? 
          allQueries.reduce((earliest, q) => 
            new Date(q.createdAt) < new Date(earliest.createdAt) ? q : earliest
          ).createdAt : null,
        last: allQueries.length > 0 ?
          allQueries.reduce((latest, q) => 
            new Date(q.createdAt) > new Date(latest.createdAt) ? q : latest
          ).createdAt : null
      }
    };
    
    return stats;
  }

  /**
   * Get learning analytics (knowledge gaps, goals, patterns)
   */
  async getLearningAnalytics() {
    const db = await this.getDatabase();
    const allQueries = await db.getAll('userQueries');
    
    const analytics = {
      learningGoals: [],
      knowledgeGaps: [],
      learningPatterns: {
        mostCommonIntent: null,
        peakQueryTimes: [],
        sessionLengths: []
      },
      topicInterests: new Map()
    };
    
    // Extract learning goals and knowledge gaps
    for (const query of allQueries) {
      if (query.outcome?.learningGoal) {
        analytics.learningGoals.push(query.outcome.learningGoal);
      }
      
      if (query.outcome?.knowledgeGap?.length > 0) {
        analytics.knowledgeGaps.push(...query.outcome.knowledgeGap);
      }
    }
    
    // Find most common intent
    const intentCounts = allQueries.reduce((counts, query) => {
      counts[query.intent] = (counts[query.intent] || 0) + 1;
      return counts;
    }, {});
    
    analytics.learningPatterns.mostCommonIntent = Object.entries(intentCounts)
      .sort(([,a], [,b]) => b - a)[0]?.[0] || null;
    
    // Calculate session lengths
    const sessions = await this.getSessions();
    analytics.learningPatterns.sessionLengths = sessions.map(s => s.queryCount);
    
    return analytics;
  }

  // Helper methods

  generateId() {
    return 'query_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  generateSessionId() {
    return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * Validate query input
   */
  validateQueryInput(input) {
    const errors = [];
    
    if (!input.userInput || typeof input.userInput !== 'string') {
      errors.push('userInput is required and must be a string');
    } else if (input.userInput.trim().length === 0) {
      errors.push('userInput cannot be empty');
    } else if (input.userInput.length > 1000) {
      errors.push('userInput cannot exceed 1000 characters');
    }
    
    const validIntents = ['search', 'learn', 'explore', 'analyze', 'connect'];
    if (!input.intent || !validIntents.includes(input.intent)) {
      errors.push(`intent must be one of: ${validIntents.join(', ')}`);
    }
    
    return errors;
  }

  /**
   * Clean up old queries (data retention)
   */
  async cleanupOldQueries(retentionDays = 90) {
    const db = await this.getDatabase();
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    
    const allQueries = await db.getAll('userQueries');
    const oldQueries = allQueries.filter(query => 
      new Date(query.createdAt) < cutoffDate
    );
    
    for (const query of oldQueries) {
      await db.delete('userQueries', query.queryId);
    }
    
    console.log(`Cleaned up ${oldQueries.length} old queries (older than ${retentionDays} days)`);
    return oldQueries.length;
  }
}

export { UserQueryRepository };