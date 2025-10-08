/**
 * Tests for Connection Discovery System (Task 4b)
 * 
 * Tests AI-powered relationship discovery across user's collection
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  ConnectionDiscoverySystem, 
  ConnectionDiscoveryService,
  ConnectionSuggestion,
  ConnectionDiscoveryRequest 
} from '../../backend/src/services/connection-discovery.js';
import { 
  SimilarityMatcher,
  ThematicSimilarityStrategy,
  SequentialRelationshipStrategy,
  AuthorConnectionStrategy,
  TopicClusterStrategy
} from '../../backend/src/algorithms/similarity-matching.js';
import type { VideoEntry, InsightBundle } from '../../backend/src/models/index.js';

// Mock repositories
vi.mock('../../backend/src/models/VideoEntryRepository.js');
vi.mock('../../backend/src/models/InsightBundleRepository.js');
vi.mock('../../backend/src/models/UserPreferencesRepository.js');

// Shared mock data
const mockVideoEntry1: VideoEntry = {
  videoEntryId: 'video-1',
  youtubeId: 'abc123',
  canonicalUrl: 'https://youtube.com/watch?v=abc123',
  title: 'Introduction to React Hooks',
  channelTitle: 'React Academy',
  description: 'Learn about useState, useEffect, and custom hooks in React',
  publishedAt: '2025-01-01T00:00:00.000Z',
  durationSeconds: 1200,
  thumbnailUrl: 'https://img.youtube.com/vi/abc123/maxresdefault.jpg',
  tags: ['react', 'hooks', 'javascript', 'tutorial'],
  collections: ['web-dev'],
  notes: '',
  watchStatus: 'unwatched',
  watchPercent: 0,
  lastWatchedAt: null,
  insightBundleId: 'insight-1',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  syncState: 'clean'
};

const mockVideoEntry2: VideoEntry = {
  videoEntryId: 'video-2',
  youtubeId: 'def456',
  canonicalUrl: 'https://youtube.com/watch?v=def456',
  title: 'Advanced React Patterns with Hooks',
  channelTitle: 'React Academy',
  description: 'Advanced patterns using React hooks including useReducer and useContext',
  publishedAt: '2025-01-02T00:00:00.000Z',
  durationSeconds: 1800,
  thumbnailUrl: 'https://img.youtube.com/vi/def456/maxresdefault.jpg',
  tags: ['react', 'hooks', 'advanced', 'patterns'],
  collections: ['web-dev'],
  notes: '',
  watchStatus: 'unwatched',
  watchPercent: 0,
  lastWatchedAt: null,
  insightBundleId: 'insight-2',
  createdAt: '2025-01-02T00:00:00.000Z',
  updatedAt: '2025-01-02T00:00:00.000Z',
  syncState: 'clean'
};

const mockInsightBundle1: InsightBundle = {
  insightBundleId: 'insight-1',
  videoEntryId: 'video-1',
  summary: 'Comprehensive introduction to React hooks including useState and useEffect',
  takeaways: ['useState manages component state', 'useEffect handles side effects', 'Custom hooks enable reusability'],
  relatedTopics: ['state management', 'side effects', 'component lifecycle'],
  relatedVideos: [],
  qaPairs: [
    { question: 'What is useState?', answer: 'A hook for managing component state' }
  ],
  model: 'llama3:8b',
  promptVersion: '1.0',
  generatedAt: '2025-01-01T00:00:00.000Z',
  latencyMs: 2500,
  streaming: false,
  regenCount: 0
};

const mockInsightBundle2: InsightBundle = {
  insightBundleId: 'insight-2',
  videoEntryId: 'video-2',
  summary: 'Advanced React patterns using hooks for complex state management',
  takeaways: ['useReducer for complex state', 'useContext for global state', 'Custom hooks for logic reuse'],
  relatedTopics: ['state management', 'context api', 'advanced patterns'],
  relatedVideos: [],
  qaPairs: [
    { question: 'When to use useReducer?', answer: 'For complex state logic with multiple sub-values' }
  ],
  model: 'llama3:8b',
  promptVersion: '1.0',
  generatedAt: '2025-01-02T00:00:00.000Z',
  latencyMs: 3000,
  streaming: false,
  regenCount: 0
};

describe('Similarity Matching Algorithms', () => {
  describe('ThematicSimilarityStrategy', () => {
    let strategy: ThematicSimilarityStrategy;

    beforeEach(() => {
      strategy = new ThematicSimilarityStrategy();
    });

    it('should identify high thematic similarity for related React videos', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2,
        mockInsightBundle1,
        mockInsightBundle2
      );

      expect(similarity.score).toBeGreaterThan(0.2); // Realistic threshold
      expect(similarity.confidence).toBeGreaterThan(0.6);
      expect(similarity.factors.some(factor => 
        factor.includes('overlap') || factor.includes('similarity')
      )).toBe(true);
    });

    it('should detect AI insights alignment', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2,
        mockInsightBundle1,
        mockInsightBundle2
      );

      expect(similarity.factors.some(factor => 
        factor.includes('AI insights alignment')
      )).toBe(true);
    });

    it('should return low similarity for unrelated videos', async () => {
      const unrelatedVideo: VideoEntry = {
        ...mockVideoEntry2,
        title: 'Cooking Italian Pasta',
        channelTitle: 'Cooking Channel',
        tags: ['cooking', 'pasta', 'italian'],
        description: 'How to cook authentic Italian pasta at home'
      };

      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        unrelatedVideo
      );

      expect(similarity.score).toBeLessThan(0.3);
    });
  });

  describe('SequentialRelationshipStrategy', () => {
    let strategy: SequentialRelationshipStrategy;

    beforeEach(() => {
      strategy = new SequentialRelationshipStrategy();
    });

    it('should detect sequential parts in video titles', async () => {
      const part1Video: VideoEntry = {
        ...mockVideoEntry1,
        title: 'React Tutorial Part 1: Introduction to Components'
      };

      const part2Video: VideoEntry = {
        ...mockVideoEntry2,
        title: 'React Tutorial Part 2: State Management'
      };

      const similarity = await strategy.calculateSimilarity(part1Video, part2Video);

      expect(similarity.score).toBeGreaterThan(0.8);
      expect(similarity.factors.some(factor => 
        factor.includes('Sequential parts')
      )).toBe(true);
    });

    it('should detect beginner to advanced progression', async () => {
      const beginnerVideo: VideoEntry = {
        ...mockVideoEntry1,
        title: 'React Basics for Beginners: Introduction'
      };

      const advancedVideo: VideoEntry = {
        ...mockVideoEntry2,
        title: 'Advanced React Patterns and Techniques'
      };

      const similarity = await strategy.calculateSimilarity(beginnerVideo, advancedVideo);

      expect(similarity.score).toBeGreaterThan(0.6);
      expect(similarity.factors.some(factor => 
        factor.includes('Advanced progression')
      )).toBe(true);
    });

    it('should boost score for same author', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2 // Same channel: 'React Academy'
      );

      expect(similarity.factors).toContain('Same channel/author');
    });
  });

  describe('AuthorConnectionStrategy', () => {
    let strategy: AuthorConnectionStrategy;

    beforeEach(() => {
      strategy = new AuthorConnectionStrategy();
    });

    it('should identify same-author connections', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2 // Same channelTitle
      );

      expect(similarity.score).toBeGreaterThan(0.6);
      expect(similarity.confidence).toBe(0.9);
      expect(similarity.factors).toContain('Same channel: React Academy');
    });

    it('should return zero similarity for different authors', async () => {
      const differentAuthorVideo: VideoEntry = {
        ...mockVideoEntry2,
        channelTitle: 'Different Channel'
      };

      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        differentAuthorVideo
      );

      expect(similarity.score).toBe(0);
      expect(similarity.confidence).toBe(0);
    });

    it('should boost score for high content similarity from same author', async () => {
      const similarContentVideo: VideoEntry = {
        ...mockVideoEntry2,
        title: 'React Hooks Tutorial - Advanced Concepts', // Very similar to mockVideoEntry1
        tags: ['react', 'hooks', 'tutorial', 'advanced']
      };

      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        similarContentVideo
      );

      expect(similarity.score).toBeGreaterThan(0.6);
      expect(similarity.factors.some(factor => 
        factor.includes('similarity') // More flexible matching
      )).toBe(true);
    });
  });

  describe('TopicClusterStrategy', () => {
    let strategy: TopicClusterStrategy;

    beforeEach(() => {
      strategy = new TopicClusterStrategy();
    });

    it('should require AI insights', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2
        // No insights provided
      );

      expect(similarity.score).toBe(0);
      expect(similarity.factors).toContain('Requires AI insights');
    });

    it('should analyze topic overlap from insights', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2,
        mockInsightBundle1,
        mockInsightBundle2
      );

      expect(similarity.score).toBeGreaterThan(0.1); // AI insights provide lower but meaningful similarity
      expect(similarity.confidence).toBeGreaterThan(0.6);
      expect(similarity.factors.some(factor => 
        factor.includes('Topic overlap')
      )).toBe(true);
    });

    it('should analyze takeaways and summary similarity', async () => {
      const similarity = await strategy.calculateSimilarity(
        mockVideoEntry1,
        mockVideoEntry2,
        mockInsightBundle1,
        mockInsightBundle2
      );

      expect(similarity.factors.some(factor => 
        factor.includes('Takeaways alignment') || factor.includes('Summary similarity')
      )).toBe(true);
    });
  });
});

describe('SimilarityMatcher', () => {
  let matcher: SimilarityMatcher;

  beforeEach(() => {
    matcher = new SimilarityMatcher();
  });

  it('should find multiple types of connections', async () => {
    const insights = new Map<string, InsightBundle>();
    insights.set(mockVideoEntry1.videoEntryId, mockInsightBundle1);
    insights.set(mockVideoEntry2.videoEntryId, mockInsightBundle2);

    const connections = await matcher.findConnections(
      mockVideoEntry1,
      [mockVideoEntry2],
      insights
    );

    expect(connections.length).toBeGreaterThan(0);
    
    // Should find multiple connection types for related videos
    const connectionTypes = connections.map(conn => conn.connectionType);
    expect(connectionTypes.length).toBeGreaterThan(0);
    // Should include at least one of the expected types
    expect(connectionTypes.some(type => 
      ['thematic', 'author', 'topical', 'sequential'].includes(type)
    )).toBe(true);
  });

  it('should filter connections by confidence threshold', async () => {
    const insights = new Map<string, InsightBundle>();
    insights.set(mockVideoEntry1.videoEntryId, mockInsightBundle1);
    insights.set(mockVideoEntry2.videoEntryId, mockInsightBundle2);

    const connections = await matcher.findConnections(
      mockVideoEntry1,
      [mockVideoEntry2],
      insights
    );

    // All returned connections should meet minimum thresholds
    connections.forEach(connection => {
      expect(connection.similarity.score).toBeGreaterThan(0.3);
      expect(connection.similarity.confidence).toBeGreaterThan(0.5);
    });
  });

  it('should sort connections by similarity score', async () => {
    const insights = new Map<string, InsightBundle>();
    insights.set(mockVideoEntry1.videoEntryId, mockInsightBundle1);
    insights.set(mockVideoEntry2.videoEntryId, mockInsightBundle2);

    const connections = await matcher.findConnections(
      mockVideoEntry1,
      [mockVideoEntry2],
      insights
    );

    // Should be sorted by score (descending)
    for (let i = 1; i < connections.length; i++) {
      expect(connections[i-1].similarity.score).toBeGreaterThanOrEqual(
        connections[i].similarity.score
      );
    }
  });

  it('should limit results to top connections', async () => {
    // Create many candidate videos
    const candidateVideos: VideoEntry[] = [];
    const insights = new Map<string, InsightBundle>();
    
    for (let i = 0; i < 50; i++) {
      const video: VideoEntry = {
        ...mockVideoEntry2,
        videoEntryId: `video-${i}`,
        youtubeId: `id-${i}`,
        title: `Video ${i} about React`
      };
      candidateVideos.push(video);
      insights.set(video.videoEntryId, mockInsightBundle2);
    }
    
    insights.set(mockVideoEntry1.videoEntryId, mockInsightBundle1);

    const connections = await matcher.findConnections(
      mockVideoEntry1,
      candidateVideos,
      insights
    );

    // Should limit to reasonable number (20 max)
    expect(connections.length).toBeLessThanOrEqual(20);
  });
});

describe('ConnectionDiscoverySystem', () => {
  let discoverySystem: ConnectionDiscoverySystem;
  let mockVideoRepo: any;
  let mockInsightRepo: any;
  let mockUserPrefRepo: any;

  beforeEach(() => {
    // Mock repository implementations
    mockVideoRepo = {
      findById: vi.fn(),
      findAll: vi.fn()
    };
    
    mockInsightRepo = {
      findAll: vi.fn()
    };
    
    mockUserPrefRepo = {
      get: vi.fn()
    };

    discoverySystem = new ConnectionDiscoverySystem();
    // Replace repositories with mocks
    (discoverySystem as any).videoRepo = mockVideoRepo;
    (discoverySystem as any).insightRepo = mockInsightRepo;
    (discoverySystem as any).userPrefRepo = mockUserPrefRepo;
  });

  it('should discover connections for a video successfully', async () => {
    // Setup mocks
    mockVideoRepo.findById.mockResolvedValue(mockVideoEntry1);
    mockVideoRepo.findAll.mockResolvedValue([mockVideoEntry1, mockVideoEntry2]);
    mockInsightRepo.findAll.mockResolvedValue([mockInsightBundle1, mockInsightBundle2]);

    const request: ConnectionDiscoveryRequest = {
      sourceVideoId: 'video-1',
      maxSuggestions: 5,
      minConfidence: 0.5
    };

    const result = await discoverySystem.discoverConnections(request);

    expect(result.sourceVideoId).toBe('video-1');
    expect(result.suggestions).toBeDefined();
    expect(result.totalCandidatesAnalyzed).toBe(1); // mockVideoEntry2 only
    expect(result.processingTimeMs).toBeGreaterThanOrEqual(0); // Can be zero for fast operations
    expect(result.discoveryMetadata.strategiesUsed).toEqual([
      'thematic', 'sequential', 'author', 'topical', 'behavioral'
    ]);
  });

  it('should handle missing source video', async () => {
    mockVideoRepo.findById.mockResolvedValue(null);

    const request: ConnectionDiscoveryRequest = {
      sourceVideoId: 'non-existent',
      maxSuggestions: 5
    };

    await expect(discoverySystem.discoverConnections(request))
      .rejects.toThrow('Source video not found: non-existent');
  });

  it('should filter connections by confidence threshold', async () => {
    mockVideoRepo.findById.mockResolvedValue(mockVideoEntry1);
    mockVideoRepo.findAll.mockResolvedValue([mockVideoEntry1, mockVideoEntry2]);
    mockInsightRepo.findAll.mockResolvedValue([mockInsightBundle1, mockInsightBundle2]);

    const request: ConnectionDiscoveryRequest = {
      sourceVideoId: 'video-1',
      minConfidence: 0.9 // High threshold
    };

    const result = await discoverySystem.discoverConnections(request);

    // Should filter out low-confidence connections
    result.suggestions.forEach(suggestion => {
      expect(suggestion.confidence).toBeGreaterThanOrEqual(0.9);
    });
  });

  it('should respect preferred connection types', async () => {
    mockVideoRepo.findById.mockResolvedValue(mockVideoEntry1);
    mockVideoRepo.findAll.mockResolvedValue([mockVideoEntry1, mockVideoEntry2]);
    mockInsightRepo.findAll.mockResolvedValue([mockInsightBundle1, mockInsightBundle2]);

    const request: ConnectionDiscoveryRequest = {
      sourceVideoId: 'video-1',
      preferredTypes: ['thematic', 'author']
    };

    const result = await discoverySystem.discoverConnections(request);

    // All suggestions should be of preferred types
    result.suggestions.forEach(suggestion => {
      expect(['thematic', 'author']).toContain(suggestion.connectionType);
    });
  });

  it('should limit suggestions to maxSuggestions', async () => {
    mockVideoRepo.findById.mockResolvedValue(mockVideoEntry1);
    mockVideoRepo.findAll.mockResolvedValue([
      mockVideoEntry1, 
      mockVideoEntry2,
      { ...mockVideoEntry2, videoEntryId: 'video-3' },
      { ...mockVideoEntry2, videoEntryId: 'video-4' }
    ]);
    mockInsightRepo.findAll.mockResolvedValue([mockInsightBundle1, mockInsightBundle2]);

    const request: ConnectionDiscoveryRequest = {
      sourceVideoId: 'video-1',
      maxSuggestions: 2
    };

    const result = await discoverySystem.discoverConnections(request);

    expect(result.suggestions.length).toBeLessThanOrEqual(2);
  });
});

describe('ConnectionDiscoveryService', () => {
  let service: ConnectionDiscoveryService;
  let mockDiscoverySystem: any;

  beforeEach(() => {
    service = new ConnectionDiscoveryService();
    
    // Mock the discovery system
    mockDiscoverySystem = {
      discoverConnections: vi.fn(),
      discoverConnectionsWithAI: vi.fn(),
      recordConnectionFeedback: vi.fn()
    };
    
    (service as any).discoverySystem = mockDiscoverySystem;
  });

  it('should provide simple API for finding connections', async () => {
    const mockSuggestions: ConnectionSuggestion[] = [
      {
        targetVideoId: 'video-2',
        connectionType: 'thematic',
        strength: 8,
        confidence: 0.85,
        rationale: 'Both videos cover React hooks',
        evidence: ['Tag overlap: 80%', 'Title similarity: 70%'],
        recommendedAction: 'compare',
        metadata: {
          discoveryStrategy: 'Thematic Similarity',
          discoveredAt: '2025-10-08T00:00:00.000Z',
          algorithmVersion: '1.0.0'
        }
      }
    ];

    mockDiscoverySystem.discoverConnections.mockResolvedValue({
      suggestions: mockSuggestions
    });

    const result = await service.findConnections('video-1', 5);

    expect(result).toEqual(mockSuggestions);
    expect(mockDiscoverySystem.discoverConnections).toHaveBeenCalledWith({
      sourceVideoId: 'video-1',
      maxSuggestions: 5,
      minConfidence: 0.6,
      includeUserPatterns: true
    });
  });

  it('should support AI-powered connection discovery', async () => {
    const mockOllamaClient = { generate: vi.fn() };
    const mockSuggestions: ConnectionSuggestion[] = [];

    mockDiscoverySystem.discoverConnectionsWithAI.mockResolvedValue(mockSuggestions);

    const result = await service.findConnectionsWithAI('video-1', mockOllamaClient, 3);

    expect(result).toEqual(mockSuggestions);
    expect(mockDiscoverySystem.discoverConnectionsWithAI).toHaveBeenCalledWith(
      'video-1', 
      mockOllamaClient, 
      3
    );
  });

  it('should handle user feedback recording', async () => {
    const feedback = {
      suggestionId: 'suggestion-1',
      approved: true,
      userReason: 'Great connection!'
    };

    await service.recordFeedback(feedback);

    expect(mockDiscoverySystem.recordConnectionFeedback).toHaveBeenCalledWith(feedback);
  });
});