/**
 * User Preference Learning Tests
 * Comprehensive test suite for user preference learning system
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UserPreferenceLearningEngine } from '../../backend/src/services/user-preference-learning.js';
import { 
  UserPreferencesRepository,
  type UserLearningProfile,
  type UserInteraction,
  type AddUserInteractionInput
} from '../../backend/src/models/UserPreferencesRepository.js';

// Mock the database
vi.mock('../../backend/src/services/database.js', () => ({
  getDatabase: vi.fn()
}));

describe('UserPreferenceLearningEngine', () => {
  let learningEngine: UserPreferenceLearningEngine;
  let mockUserPrefRepo: UserPreferencesRepository;

  // Sample test data
  const sampleLearningProfile: UserLearningProfile = {
    contentPreferences: {
      preferredTopics: [
        { topic: 'javascript', weight: 0.8, confidenceLevel: 0.7, interactionCount: 15, lastInteraction: '2023-01-01T00:00:00Z' }
      ],
      preferredComplexity: { beginner: 0.2, intermediate: 0.6, advanced: 0.8, expert: 0.4 },
      preferredDuration: { shortForm: 0.3, medium: 0.7, longForm: 0.4 },
      preferredChannels: [{ channelTitle: 'Tech Channel', weight: 0.8, videoCount: 10, avgRating: 0.9 }],
      avoidedContent: { topics: [], channels: [], contentTypes: [] }
    },
    taggingPreferences: {
      preferredStyle: 'technical',
      commonTags: [{ tag: 'tutorial', frequency: 8, contexts: ['learning'] }],
      tagCount: { min: 3, max: 8, preferred: 5 },
      categoryPreferences: []
    },
    connectionPreferences: {
      preferredTypes: [
        { type: 'thematic', weight: 0.8, approvalRate: 0.85, avgConfidenceThreshold: 0.6 }
      ],
      connectionBehavior: {
        explorationTendency: 0.6,
        sequentialLearning: 0.8,
        comparativeAnalysis: 0.5,
        authorFollowing: 0.7
      },
      rejectionPatterns: []
    },
    summaryPreferences: {
      preferredDirections: [
        { 
          direction: 'technical', 
          weight: 0.9, 
          contextTriggers: ['programming'], 
          customizations: {
            focusAreas: ['implementation'],
            outputLength: 'detailed',
            personalContext: true
          }
        }
      ],
      refinementPatterns: [],
      feedbackPatterns: {
        commonLikes: ['detailed explanations'],
        commonDislikes: ['too basic'],
        refinementTypes: ['add technical detail']
      }
    },
    temporalPreferences: {
      activeHours: [9, 10, 11, 14, 15, 16, 20, 21, 22],
      contentSavingPatterns: {
        batchSaving: true,
        immediateProcessing: true,
        deferredReview: false
      },
      sessionPatterns: {
        avgSessionDuration: 45,
        entriesPerSession: 4,
        refinementFrequency: 0.3
      }
    },
    learningConfidence: 0.8,
    totalInteractions: 25,
    learningStartedAt: '2023-01-01T00:00:00Z',
    lastAnalyzedAt: '2023-01-15T00:00:00Z',
    userGoals: ['skill-development'],
    userInterests: ['javascript', 'react'],
    experienceLevel: 'advanced',
    customContext: 'Focus on modern web development'
  };

  const sampleInteraction: UserInteraction = {
    interactionId: 'test-interaction-1',
    interactionType: 'refinement',
    videoEntryId: 'video-123',
    timestamp: '2023-01-15T10:00:00Z',
    context: {
      videoTitle: 'Advanced React Patterns',
      videoChannel: 'Tech Channel',
      videoDuration: 1800,
      videoTopics: ['react', 'javascript']
    },
    userActions: {
      approvedTags: ['react', 'patterns'],
      addedTags: ['hooks'],
      summaryDirection: 'technical',
      approvedConnections: ['connection-1']
    },
    outcome: {
      userSatisfaction: 0.85,
      finalEntryAccepted: true,
      iterationCount: 2,
      timeToCompletion: 180000
    }
  };

  beforeEach(() => {
    mockUserPrefRepo = {
      getLearningProfile: vi.fn().mockResolvedValue(sampleLearningProfile),
      updateLearningProfile: vi.fn().mockResolvedValue(sampleLearningProfile),
      addUserInteraction: vi.fn().mockResolvedValue(sampleInteraction),
      addAIFeedback: vi.fn(),
      getUserInteractions: vi.fn().mockResolvedValue([sampleInteraction]),
      getAIFeedbackEvents: vi.fn().mockResolvedValue([]),
      getPreferenceWeights: vi.fn().mockResolvedValue({
        summaryDirections: { technical: 0.9, educational: 0.7, business: 0.4, research: 0.5, personal: 0.6, creative: 0.3, practical: 0.8, analytical: 0.6, philosophical: 0.2, historical: 0.3 },
        connectionTypes: { thematic: 0.8, sequential: 0.7, complementary: 0.5, author: 0.4, topical: 0.6, behavioral: 0.5 },
        contentComplexity: { beginner: 0.2, intermediate: 0.6, advanced: 0.8, expert: 0.4 },
        taggingStyle: { descriptive: 0.3, concise: 0.4, technical: 1.0, categorical: 0.5 }
      })
    } as any;

    learningEngine = new UserPreferenceLearningEngine(mockUserPrefRepo);
  });

  describe('Core Learning Methods', () => {
    it('should learn from user interactions', async () => {
      const interactionInput: AddUserInteractionInput = {
        interactionType: 'refinement',
        videoEntryId: 'video-123',
        context: sampleInteraction.context,
        userActions: sampleInteraction.userActions,
        outcome: sampleInteraction.outcome
      };

      const result = await learningEngine.learnFromInteraction(interactionInput);

      expect(result).toBeDefined();
      expect(result.interactionType).toBe('refinement');
      expect(mockUserPrefRepo.addUserInteraction).toHaveBeenCalledWith(interactionInput);
    });

    it('should generate comprehensive learning insights', async () => {
      const insights = await learningEngine.generateLearningInsights();

      expect(insights).toBeDefined();
      expect(insights.contentPreferences).toBeDefined();
      expect(insights.summaryPreferences).toBeDefined();
      expect(insights.connectionPreferences).toBeDefined();
      expect(insights.behavioralInsights).toBeDefined();
      expect(insights.recommendations).toBeDefined();

      expect(insights.contentPreferences.complexityPreference).toBe('advanced');
      expect(insights.summaryPreferences.preferredDirection).toBe('educational');
    });

    it('should check if personalization is ready', async () => {
      const isReady = await learningEngine.isPersonalizationReady();
      expect(typeof isReady).toBe('boolean');
      expect(isReady).toBe(true);
    });

    it('should generate learning metrics', async () => {
      const metrics = await learningEngine.getLearningMetrics();

      expect(metrics).toBeDefined();
      expect(metrics.totalInteractions).toBe(25);
      expect(metrics.learningConfidence).toBe(0.8);
      expect(['poor', 'fair', 'good', 'excellent']).toContain(metrics.dataQuality);
      expect(metrics.personalizationReadiness).toBeGreaterThanOrEqual(0);
      expect(metrics.personalizationReadiness).toBeLessThanOrEqual(1);
      expect(Array.isArray(metrics.keyInsights)).toBe(true);
    });
  });

  describe('Personalization Context', () => {
    it('should generate personalization context', async () => {
      const context = await learningEngine.getPersonalizationContext({
        timeOfDay: 14,
        sessionType: 'focused',
        recentActivity: 'high'
      });

      expect(context).toBeDefined();
      expect(context.userGoals).toEqual(['skill-development']);
      expect(context.interests).toEqual(['javascript', 'react']);
      expect(context.experienceLevel).toBe('advanced');
      expect(context.preferredSummaryDirection).toBe('technical');
      expect(context.weights.summaryDirections.technical).toBe(0.9);
      expect(context.contextual.timeOfDay).toBe(14);
    });
  });

  describe('Adaptation Recommendations', () => {
    it('should generate adaptation recommendations', async () => {
      const recommendations = await learningEngine.generateAdaptationRecommendations();

      expect(recommendations).toBeDefined();
      expect(recommendations.promptAdjustments).toBeDefined();
      expect(recommendations.algorithmTuning).toBeDefined();
      expect(recommendations.uiPersonalization).toBeDefined();
      expect(recommendations.uiPersonalization.defaultSummaryDirection).toBe('educational');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty interaction history', async () => {
      mockUserPrefRepo.getUserInteractions = vi.fn().mockResolvedValue([]);
      mockUserPrefRepo.getAIFeedbackEvents = vi.fn().mockResolvedValue([]);

      const insights = await learningEngine.generateLearningInsights();
      expect(insights).toBeDefined();
      expect(insights.summaryPreferences.preferredDirection).toBe('educational');
    });

    it('should indicate not ready for personalization with insufficient data', async () => {
      const lowDataProfile = {
        ...sampleLearningProfile,
        totalInteractions: 5,
        learningConfidence: 0.2
      };
      mockUserPrefRepo.getLearningProfile = vi.fn().mockResolvedValue(lowDataProfile);

      const isReady = await learningEngine.isPersonalizationReady();
      expect(isReady).toBe(false);
    });
  });
});

describe('UserPreferencesRepository Learning Extensions', () => {
  it('should have learning extension methods available', () => {
    // Test that the UserPreferencesRepository class has the learning methods
    // The actual functionality is tested through the learning engine integration
    expect(typeof UserPreferencesRepository.prototype.getLearningProfile).toBe('function');
    expect(typeof UserPreferencesRepository.prototype.addUserInteraction).toBe('function');
    expect(typeof UserPreferencesRepository.prototype.addAIFeedback).toBe('function');
    expect(typeof UserPreferencesRepository.prototype.getPreferenceWeights).toBe('function');
  });

  it('should validate learning integration', () => {
    // Test that the UserPreferencesRepository has learning methods
    const repo = new UserPreferencesRepository();
    expect(repo).toBeDefined();
    expect(repo.getLearningProfile).toBeDefined();
    expect(repo.addUserInteraction).toBeDefined();
    expect(repo.getPreferenceWeights).toBeDefined();
  });
});