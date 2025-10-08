/**
 * UserPreferences Repository
 * Singleton preferences management for extension configuration
 * Enhanced with comprehensive AI learning capabilities
 */

import { getDatabase, UserPreferences } from '../services/database.js';

// ==================== CORE PREFERENCE TYPES ====================

export type SummaryDirection = 
  | 'technical' | 'educational' | 'business' | 'research' | 'personal'
  | 'creative' | 'practical' | 'analytical' | 'philosophical' | 'historical';

export type ConnectionType = 
  | 'thematic' | 'sequential' | 'complementary' | 'author' | 'topical' | 'behavioral';

export type ContentComplexity = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type TaggingStyle = 'descriptive' | 'concise' | 'technical' | 'categorical';

export type LearningGoal = 
  | 'skill-development' | 'knowledge-acquisition' | 'research' 
  | 'entertainment' | 'professional-development' | 'creative-inspiration';

// ==================== LEARNING PATTERN INTERFACES ====================

/**
 * User's content preferences learned from interactions
 */
export interface ContentPreferencePattern {
  preferredTopics: Array<{
    topic: string;
    weight: number; // 0-1 relevance score
    confidenceLevel: number; // How certain we are about this preference
    interactionCount: number; // Times user engaged with this topic
    lastInteraction: string; // ISO timestamp
  }>;
  
  preferredComplexity: {
    [key in ContentComplexity]: number; // Weight 0-1
  };
  
  preferredDuration: {
    shortForm: number; // <5 minutes weight
    medium: number; // 5-20 minutes weight
    longForm: number; // >20 minutes weight
  };
  
  preferredChannels: Array<{
    channelTitle: string;
    weight: number;
    videoCount: number;
    avgRating: number;
  }>;
  
  avoidedContent: {
    topics: string[];
    channels: string[];
    contentTypes: string[];
  };
}

/**
 * User's tagging style preferences
 */
export interface TaggingPreferencePattern {
  preferredStyle: TaggingStyle;
  commonTags: Array<{
    tag: string;
    frequency: number;
    contexts: string[]; // Where this tag is commonly used
  }>;
  tagCount: {
    min: number;
    max: number;
    preferred: number;
  };
  categoryPreferences: Array<{
    category: string;
    weight: number;
    examples: string[];
  }>;
}

/**
 * User's connection discovery preferences
 */
export interface ConnectionPreferencePattern {
  preferredTypes: Array<{
    type: ConnectionType;
    weight: number;
    approvalRate: number; // Historical success rate
    avgConfidenceThreshold: number;
  }>;
  
  connectionBehavior: {
    explorationTendency: number; // 0-1, how much user likes discovering new connections
    sequentialLearning: number; // 0-1, preference for step-by-step content
    comparativeAnalysis: number; // 0-1, likes comparing different perspectives
    authorFollowing: number; // 0-1, tends to follow content from same creators
  };
  
  rejectionPatterns: Array<{
    rejectedType: ConnectionType;
    commonReasons: string[];
    frequency: number;
  }>;
}

/**
 * User's summary direction preferences
 */
export interface SummaryPreferencePattern {
  preferredDirections: Array<{
    direction: SummaryDirection;
    weight: number;
    contextTriggers: string[]; // When this direction is preferred
    customizations: {
      focusAreas: string[];
      outputLength: 'brief' | 'standard' | 'detailed';
      personalContext: boolean; // Whether to include personal relevance
    };
  }>;
  
  refinementPatterns: Array<{
    originalDirection: SummaryDirection;
    requestedDirection: SummaryDirection;
    commonFeedback: string[];
    frequency: number;
  }>;
  
  feedbackPatterns: {
    commonLikes: string[]; // Aspects users commonly appreciate
    commonDislikes: string[]; // Aspects users commonly want changed
    refinementTypes: string[]; // Types of refinements commonly requested
  };
}

/**
 * User's temporal interaction patterns
 */
export interface TemporalPreferencePattern {
  activeHours: number[]; // Hours of day when user is most active (0-23)
  contentSavingPatterns: {
    batchSaving: boolean; // Saves multiple videos at once
    immediateProcessing: boolean; // Wants AI analysis right away
    deferredReview: boolean; // Often reviews/refines entries later
  };
  
  sessionPatterns: {
    avgSessionDuration: number; // Minutes
    entriesPerSession: number;
    refinementFrequency: number; // How often user refines entries
  };
}

/**
 * Comprehensive user learning profile
 */
export interface UserLearningProfile {
  contentPreferences: ContentPreferencePattern;
  taggingPreferences: TaggingPreferencePattern;
  connectionPreferences: ConnectionPreferencePattern;
  summaryPreferences: SummaryPreferencePattern;
  temporalPreferences: TemporalPreferencePattern;
  
  // Learning metadata
  learningConfidence: number; // 0-1, how confident we are in our learning
  totalInteractions: number;
  learningStartedAt: string;
  lastAnalyzedAt: string;
  
  // User-provided context
  userGoals: LearningGoal[];
  userInterests: string[];
  experienceLevel: ContentComplexity;
  customContext: string;
}

/**
 * Individual interaction for learning analysis
 */
export interface UserInteraction {
  interactionId: string;
  interactionType: 'entry_creation' | 'refinement' | 'connection_feedback' | 'tag_modification' | 'summary_request';
  videoEntryId: string;
  timestamp: string;
  
  // Context of the interaction
  context: {
    videoTitle: string;
    videoChannel: string;
    videoDuration: number;
    videoTopics: string[];
  };
  
  // User's actions and feedback
  userActions: {
    // Content feedback
    approvedTags?: string[];
    rejectedTags?: string[];
    addedTags?: string[];
    categoryOverride?: string;
    
    // Summary feedback
    summaryDirection?: SummaryDirection;
    summaryFeedback?: {
      liked: string[];
      disliked: string[];
      requestedChanges: string;
    };
    
    // Connection feedback
    approvedConnections?: string[];
    rejectedConnections?: string[];
    connectionReasons?: Record<string, string>;
    
    // Refinement requests
    refinementPrompts?: string[];
    personalContext?: string;
  };
  
  // Outcome and satisfaction
  outcome: {
    userSatisfaction?: number; // 0-1 if provided
    finalEntryAccepted: boolean;
    iterationCount: number;
    timeToCompletion: number; // milliseconds
  };
}

/**
 * Feedback on AI suggestions for learning
 */
export interface AIFeedbackEvent {
  feedbackId: string;
  videoEntryId: string;
  suggestionType: 'summary' | 'tags' | 'connections' | 'categorization';
  originalSuggestion: any; // The AI's original suggestion
  userFeedback: {
    accepted: boolean;
    modifications: any; // What the user changed
    reasons: string[]; // Why the user made changes
  };
  contextFactors: {
    videoComplexity: ContentComplexity;
    userExperience: ContentComplexity;
    sessionContext: string; // Time of day, batch processing, etc.
  };
  timestamp: string;
}

// ==================== REPOSITORY INPUT INTERFACES ====================

export interface UpdateUserPreferencesInput {
  defaultCollectionId?: string | null;
  aiInsightDepth?: 'concise' | 'standard' | 'extended';
  notificationsEnabled?: boolean;
  liveReloadHintDismissed?: boolean;
  
  // Learning-specific updates
  learningProfile?: Partial<UserLearningProfile>;
  userGoals?: LearningGoal[];
  userInterests?: string[];
  experienceLevel?: ContentComplexity;
  customContext?: string;
}

export interface AddUserInteractionInput {
  interactionType: UserInteraction['interactionType'];
  videoEntryId: string;
  context: UserInteraction['context'];
  userActions: UserInteraction['userActions'];
  outcome: UserInteraction['outcome'];
}

export interface AddAIFeedbackInput {
  videoEntryId: string;
  suggestionType: AIFeedbackEvent['suggestionType'];
  originalSuggestion: any;
  userFeedback: AIFeedbackEvent['userFeedback'];
  contextFactors: AIFeedbackEvent['contextFactors'];
}

const PREFERENCES_ID = 'default';

export class UserPreferencesRepository {
  // ==================== CORE PREFERENCE METHODS ====================
  
  /**
   * Get user preferences (creates default if not exists)
   */
  async get(): Promise<UserPreferences> {
    const db = await getDatabase();
    let preferences = await db.get('userPreferences', PREFERENCES_ID);
    
    if (!preferences) {
      // Create default preferences
      preferences = await this.createDefault();
    }
    
    return preferences;
  }

  /**
   * Update user preferences
   */
  async update(updates: UpdateUserPreferencesInput): Promise<UserPreferences> {
    const db = await getDatabase();
    const existing = await this.get();
    
    const updatedPreferences: UserPreferences = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await db.put('userPreferences', updatedPreferences);
    return updatedPreferences;
  }

  /**
   * Reset to default preferences
   */
  async reset(): Promise<UserPreferences> {
    const db = await getDatabase();
    await db.delete('userPreferences', PREFERENCES_ID);
    return this.createDefault();
  }

  /**
   * Check if preferences exist
   */
  async exists(): Promise<boolean> {
    const db = await getDatabase();
    const preferences = await db.get('userPreferences', PREFERENCES_ID);
    return !!preferences;
  }
  
  // ==================== LEARNING PROFILE METHODS ====================
  
  /**
   * Get user's learning profile (creates default if not exists)
   */
  async getLearningProfile(): Promise<UserLearningProfile> {
    // For now, we'll store learning profile in a separate key
    // In a full implementation, this might be its own IndexedDB store
    const db = await getDatabase();
    const profileKey = `${PREFERENCES_ID}_learning`;
    
    let profile: any = await db.get('userPreferences', profileKey);
    
    if (!profile) {
      profile = await this.createDefaultLearningProfile();
    }
    
    return profile as UserLearningProfile;
  }
  
  /**
   * Update user's learning profile
   */
  async updateLearningProfile(updates: Partial<UserLearningProfile>): Promise<UserLearningProfile> {
    const db = await getDatabase();
    const existing = await this.getLearningProfile();
    const profileKey = `${PREFERENCES_ID}_learning`;
    
    const updatedProfile: UserLearningProfile = {
      ...existing,
      ...updates,
      lastAnalyzedAt: new Date().toISOString()
    };

    await db.put('userPreferences', updatedProfile as any, profileKey);
    return updatedProfile;
  }
  
  /**
   * Record a user interaction for learning analysis
   */
  async addUserInteraction(input: AddUserInteractionInput): Promise<UserInteraction> {
    const interaction: UserInteraction = {
      interactionId: `interaction_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      interactionType: input.interactionType,
      videoEntryId: input.videoEntryId,
      timestamp: new Date().toISOString(),
      context: input.context,
      userActions: input.userActions,
      outcome: input.outcome
    };
    
    // Store interaction in a separate collection for analysis
    const db = await getDatabase();
    const interactionsKey = `${PREFERENCES_ID}_interactions`;
    
    let interactions: UserInteraction[] = [];
    try {
      const existingInteractions = await db.get('userPreferences', interactionsKey);
      if (existingInteractions && Array.isArray(existingInteractions)) {
        interactions = existingInteractions as UserInteraction[];
      }
    } catch (error) {
      // If no interactions exist yet, start with empty array
    }
    
    // Add new interaction and keep last 1000 interactions
    interactions.push(interaction);
    if (interactions.length > 1000) {
      interactions = interactions.slice(-1000);
    }
    
    await db.put('userPreferences', interactions as any, interactionsKey);
    
    // Update learning profile based on this interaction
    await this.analyzeAndUpdatePreferences(interaction);
    
    return interaction;
  }
  
  /**
   * Record AI feedback event for learning analysis
   */
  async addAIFeedback(input: AddAIFeedbackInput): Promise<AIFeedbackEvent> {
    const feedback: AIFeedbackEvent = {
      feedbackId: `feedback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      videoEntryId: input.videoEntryId,
      suggestionType: input.suggestionType,
      originalSuggestion: input.originalSuggestion,
      userFeedback: input.userFeedback,
      contextFactors: input.contextFactors,
      timestamp: new Date().toISOString()
    };
    
    // Store feedback in a separate collection
    const db = await getDatabase();
    const feedbackKey = `${PREFERENCES_ID}_feedback`;
    
    let feedbackEvents: AIFeedbackEvent[] = [];
    try {
      const existingFeedback = await db.get('userPreferences', feedbackKey);
      if (existingFeedback && Array.isArray(existingFeedback)) {
        feedbackEvents = existingFeedback as AIFeedbackEvent[];
      }
    } catch (error) {
      // If no feedback exists yet, start with empty array
    }
    
    // Add new feedback and keep last 500 feedback events
    feedbackEvents.push(feedback);
    if (feedbackEvents.length > 500) {
      feedbackEvents = feedbackEvents.slice(-500);
    }
    
    await db.put('userPreferences', feedbackEvents as any, feedbackKey);
    
    return feedback;
  }
  
  /**
   * Get user interactions for analysis
   */
  async getUserInteractions(limit?: number): Promise<UserInteraction[]> {
    const db = await getDatabase();
    const interactionsKey = `${PREFERENCES_ID}_interactions`;
    
    try {
      const interactions = await db.get('userPreferences', interactionsKey);
      if (interactions && Array.isArray(interactions)) {
        const typedInteractions = interactions as UserInteraction[];
        return limit ? typedInteractions.slice(-limit) : typedInteractions;
      }
    } catch (error) {
      // Return empty array if no interactions exist
    }
    
    return [];
  }
  
  /**
   * Get AI feedback events for analysis
   */
  async getAIFeedbackEvents(limit?: number): Promise<AIFeedbackEvent[]> {
    const db = await getDatabase();
    const feedbackKey = `${PREFERENCES_ID}_feedback`;
    
    try {
      const feedbackEvents = await db.get('userPreferences', feedbackKey);
      if (feedbackEvents && Array.isArray(feedbackEvents)) {
        const typedFeedback = feedbackEvents as AIFeedbackEvent[];
        return limit ? typedFeedback.slice(-limit) : typedFeedback;
      }
    } catch (error) {
      // Return empty array if no feedback exists
    }
    
    return [];
  }
  
  /**
   * Get preference weights for AI personalization
   */
  async getPreferenceWeights(): Promise<{
    summaryDirections: Record<SummaryDirection, number>;
    connectionTypes: Record<ConnectionType, number>;
    contentComplexity: Record<ContentComplexity, number>;
    taggingStyle: Record<TaggingStyle, number>;
  }> {
    const profile = await this.getLearningProfile();
    
    // Convert learning patterns to simple weights for AI systems
    const summaryDirections: Record<SummaryDirection, number> = {
      technical: 0.5,
      educational: 0.5,
      business: 0.5,
      research: 0.5,
      personal: 0.5,
      creative: 0.5,
      practical: 0.5,
      analytical: 0.5,
      philosophical: 0.5,
      historical: 0.5
    };
    
    // Update weights based on learned preferences
    profile.summaryPreferences.preferredDirections.forEach(pref => {
      summaryDirections[pref.direction] = pref.weight;
    });
    
    const connectionTypes: Record<ConnectionType, number> = {
      thematic: 0.5,
      sequential: 0.5,
      complementary: 0.5,
      author: 0.5,
      topical: 0.5,
      behavioral: 0.5
    };
    
    // Update connection type weights
    profile.connectionPreferences.preferredTypes.forEach(pref => {
      connectionTypes[pref.type] = pref.weight;
    });
    
    return {
      summaryDirections,
      connectionTypes,
      contentComplexity: profile.contentPreferences.preferredComplexity,
      taggingStyle: {
        descriptive: profile.taggingPreferences.preferredStyle === 'descriptive' ? 1.0 : 0.3,
        concise: profile.taggingPreferences.preferredStyle === 'concise' ? 1.0 : 0.3,
        technical: profile.taggingPreferences.preferredStyle === 'technical' ? 1.0 : 0.3,
        categorical: profile.taggingPreferences.preferredStyle === 'categorical' ? 1.0 : 0.3
      }
    };
  }
  
  // ==================== PRIVATE HELPER METHODS ====================
  
  /**
   * Create default preferences
   */
  private async createDefault(): Promise<UserPreferences> {
    const db = await getDatabase();
    
    const now = new Date().toISOString();
    const defaultPreferences: UserPreferences = {
      preferencesId: PREFERENCES_ID,
      defaultCollectionId: null,
      aiInsightDepth: 'standard',
      notificationsEnabled: true,
      liveReloadHintDismissed: false,
      createdAt: now,
      updatedAt: now
    };

    await db.add('userPreferences', defaultPreferences);
    return defaultPreferences;
  }
  
  /**
   * Create default learning profile
   */
  private async createDefaultLearningProfile(): Promise<UserLearningProfile> {
    const db = await getDatabase();
    const profileKey = `${PREFERENCES_ID}_learning`;
    
    const now = new Date().toISOString();
    const defaultProfile: UserLearningProfile = {
      contentPreferences: {
        preferredTopics: [],
        preferredComplexity: {
          beginner: 0.5,
          intermediate: 0.5,
          advanced: 0.5,
          expert: 0.5
        },
        preferredDuration: {
          shortForm: 0.33,
          medium: 0.33,
          longForm: 0.33
        },
        preferredChannels: [],
        avoidedContent: {
          topics: [],
          channels: [],
          contentTypes: []
        }
      },
      taggingPreferences: {
        preferredStyle: 'descriptive',
        commonTags: [],
        tagCount: {
          min: 3,
          max: 8,
          preferred: 5
        },
        categoryPreferences: []
      },
      connectionPreferences: {
        preferredTypes: [
          { type: 'thematic', weight: 0.6, approvalRate: 0.5, avgConfidenceThreshold: 0.6 },
          { type: 'sequential', weight: 0.5, approvalRate: 0.5, avgConfidenceThreshold: 0.6 },
          { type: 'complementary', weight: 0.4, approvalRate: 0.5, avgConfidenceThreshold: 0.6 },
          { type: 'author', weight: 0.4, approvalRate: 0.5, avgConfidenceThreshold: 0.6 },
          { type: 'topical', weight: 0.5, approvalRate: 0.5, avgConfidenceThreshold: 0.6 },
          { type: 'behavioral', weight: 0.3, approvalRate: 0.5, avgConfidenceThreshold: 0.6 }
        ],
        connectionBehavior: {
          explorationTendency: 0.5,
          sequentialLearning: 0.5,
          comparativeAnalysis: 0.5,
          authorFollowing: 0.5
        },
        rejectionPatterns: []
      },
      summaryPreferences: {
        preferredDirections: [
          { 
            direction: 'educational', 
            weight: 0.7, 
            contextTriggers: ['tutorial', 'learning', 'explain'], 
            customizations: {
              focusAreas: [],
              outputLength: 'standard',
              personalContext: false
            }
          },
          { 
            direction: 'practical', 
            weight: 0.6, 
            contextTriggers: ['how-to', 'guide', 'implementation'], 
            customizations: {
              focusAreas: [],
              outputLength: 'standard',
              personalContext: false
            }
          }
        ],
        refinementPatterns: [],
        feedbackPatterns: {
          commonLikes: [],
          commonDislikes: [],
          refinementTypes: []
        }
      },
      temporalPreferences: {
        activeHours: Array.from({length: 24}, (_, i) => i), // All hours equally weighted initially
        contentSavingPatterns: {
          batchSaving: false,
          immediateProcessing: true,
          deferredReview: false
        },
        sessionPatterns: {
          avgSessionDuration: 30, // 30 minutes
          entriesPerSession: 3,
          refinementFrequency: 0.2 // 20% of entries get refined
        }
      },
      learningConfidence: 0.1, // Very low initially
      totalInteractions: 0,
      learningStartedAt: now,
      lastAnalyzedAt: now,
      userGoals: [],
      userInterests: [],
      experienceLevel: 'intermediate',
      customContext: ''
    };
    
    await db.put('userPreferences', defaultProfile as any, profileKey);
    return defaultProfile;
  }
  
  /**
   * Analyze interaction and update learning preferences
   */
  private async analyzeAndUpdatePreferences(interaction: UserInteraction): Promise<void> {
    const profile = await this.getLearningProfile();
    
    // Update total interactions
    profile.totalInteractions += 1;
    
    // Analyze and update content preferences
    if (interaction.context.videoTopics.length > 0) {
      interaction.context.videoTopics.forEach(topic => {
        const existingTopic = profile.contentPreferences.preferredTopics.find(p => p.topic === topic);
        if (existingTopic) {
          existingTopic.interactionCount += 1;
          existingTopic.lastInteraction = interaction.timestamp;
          
          // Increase weight if user had positive interaction
          if (interaction.outcome.userSatisfaction && interaction.outcome.userSatisfaction > 0.7) {
            existingTopic.weight = Math.min(1.0, existingTopic.weight + 0.05);
          }
        } else {
          profile.contentPreferences.preferredTopics.push({
            topic,
            weight: 0.5,
            confidenceLevel: 0.3,
            interactionCount: 1,
            lastInteraction: interaction.timestamp
          });
        }
      });
    }
    
    // Analyze tagging preferences
    if (interaction.userActions.addedTags && interaction.userActions.addedTags.length > 0) {
      interaction.userActions.addedTags.forEach(tag => {
        const existingTag = profile.taggingPreferences.commonTags.find(t => t.tag === tag);
        if (existingTag) {
          existingTag.frequency += 1;
          if (!existingTag.contexts.includes(interaction.context.videoTitle.substring(0, 20))) {
            existingTag.contexts.push(interaction.context.videoTitle.substring(0, 20));
          }
        } else {
          profile.taggingPreferences.commonTags.push({
            tag,
            frequency: 1,
            contexts: [interaction.context.videoTitle.substring(0, 20)]
          });
        }
      });
    }
    
    // Update learning confidence based on interaction success
    if (interaction.outcome.finalEntryAccepted) {
      profile.learningConfidence = Math.min(1.0, profile.learningConfidence + 0.01);
    }
    
    // Save updated profile
    await this.updateLearningProfile(profile);
  }
}

// Singleton instance
export const userPreferencesRepository = new UserPreferencesRepository();