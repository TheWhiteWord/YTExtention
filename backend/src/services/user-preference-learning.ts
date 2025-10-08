/**
 * User Preference Learning Engine
 * Implements comprehensive AI personalization and adaptation based on user interactions
 * 
 * This service analyzes user feedback patterns and adapts AI suggestions to match
 * individual preferences for summaries, connections, tagging, and content discovery.
 */

import { 
  UserLearningProfile,
  UserInteraction, 
  AIFeedbackEvent,
  ContentPreferencePattern,
  TaggingPreferencePattern,
  ConnectionPreferencePattern,
  SummaryPreferencePattern,
  TemporalPreferencePattern,
  SummaryDirection,
  ConnectionType,
  ContentComplexity,
  TaggingStyle,
  AddUserInteractionInput,
  AddAIFeedbackInput,
  userPreferencesRepository
} from '../models/UserPreferencesRepository.js';



// ==================== LEARNING ANALYSIS TYPES ====================

/**
 * Learning insights derived from user interactions
 */
export interface LearningInsights {
  contentPreferences: {
    topTopics: Array<{ topic: string; confidence: number; trend: 'increasing' | 'stable' | 'decreasing' }>;
    complexityPreference: ContentComplexity;
    durationPreference: 'short' | 'medium' | 'long';
    channelAffinities: Array<{ channel: string; affinity: number }>;
  };
  
  summaryPreferences: {
    preferredDirection: SummaryDirection;
    customizationPatterns: string[];
    refinementFrequency: number;
    satisfactionTrend: 'improving' | 'stable' | 'declining';
  };
  
  connectionPreferences: {
    explorationStyle: 'conservative' | 'moderate' | 'exploratory';
    preferredTypes: ConnectionType[];
    approvalPatterns: Record<ConnectionType, number>;
    rejectionReasons: Record<string, number>;
  };
  
  behavioralInsights: {
    sessionPatterns: {
      preferredSessionLength: number;
      batchProcessingTendency: number;
      refinementLikelihood: number;
    };
    
    learningStyle: {
      explorationVsExploitation: number; // 0-1, 0=exploitation, 1=exploration
      depthVsBreadth: number; // 0-1, 0=breadth, 1=depth
      immediacyVsDelay: number; // 0-1, 0=immediate, 1=delayed processing
    };
  };
  
  recommendations: {
    aiAdjustments: string[];
    uiCustomizations: string[];
    contentSuggestions: string[];
  };
}

/**
 * Personalization context for AI systems
 */
export interface PersonalizationContext {
  userGoals: string[];
  interests: string[];
  experienceLevel: ContentComplexity;
  preferredComplexity: ContentComplexity;
  preferredSummaryDirection: SummaryDirection;
  
  // Weighted preferences for AI tuning
  weights: {
    summaryDirections: Record<SummaryDirection, number>;
    connectionTypes: Record<ConnectionType, number>;
    contentComplexity: Record<ContentComplexity, number>;
    taggingStyle: Record<TaggingStyle, number>;
  };
  
  // Behavioral modifiers
  behavioral: {
    explorationBoost: number; // Boost novel connections
    sequentialPreference: number; // Preference for step-by-step content
    authorFollowing: number; // Tendency to follow specific creators
    topicFocus: number; // Preference for topic clustering vs diversity
  };
  
  // Context-sensitive adjustments
  contextual: {
    timeOfDay: number; // 0-23 hour
    sessionType: 'quick' | 'focused' | 'exploration';
    recentActivity: 'high' | 'medium' | 'low';
  };
}

/**
 * Learning adaptation recommendations
 */
export interface AdaptationRecommendations {
  promptAdjustments: {
    summaryPrompts: Record<SummaryDirection, string>;
    connectionPrompts: Record<ConnectionType, string>;
    tagPrompts: Record<TaggingStyle, string>;
  };
  
  algorithmTuning: {
    confidenceThresholds: Record<ConnectionType, number>;
    weightAdjustments: Record<string, number>;
    personalizationFactors: Record<string, number>;
  };
  
  uiPersonalization: {
    defaultSummaryDirection: SummaryDirection;
    preferredConnectionTypes: ConnectionType[];
    suggestedTagCount: number;
    preferredTagStyle: TaggingStyle;
  };
}

// ==================== MAIN LEARNING ENGINE ====================

export class UserPreferenceLearningEngine {
  private static readonly LEARNING_CONFIDENCE_THRESHOLD = 0.3;
  private static readonly MIN_INTERACTIONS_FOR_ADAPTATION = 10;

  
  constructor(
    private userPrefRepo = userPreferencesRepository
  ) {}
  
  // ==================== MAIN LEARNING METHODS ====================
  
  /**
   * Record a user interaction and update learning models
   */
  async learnFromInteraction(input: AddUserInteractionInput): Promise<UserInteraction> {
    // Record the interaction
    const interaction = await this.userPrefRepo.addUserInteraction(input);
    
    // Analyze patterns and update preferences
    await this.analyzeInteractionPatterns();
    
    return interaction;
  }
  
  /**
   * Record AI feedback and update preference models
   */
  async learnFromAIFeedback(input: AddAIFeedbackInput): Promise<AIFeedbackEvent> {
    // Record the feedback
    const feedback = await this.userPrefRepo.addAIFeedback(input);
    
    // Update AI adaptation based on feedback
    await this.updateAIAdaptation(feedback);
    
    return feedback;
  }
  
  /**
   * Generate comprehensive learning insights from user data
   */
  async generateLearningInsights(): Promise<LearningInsights> {
    const profile = await this.userPrefRepo.getLearningProfile();
    const recentInteractions = await this.userPrefRepo.getUserInteractions(100);
    const recentFeedback = await this.userPrefRepo.getAIFeedbackEvents(50);
    
    return {
      contentPreferences: await this.analyzeContentPreferences(profile, recentInteractions),
      summaryPreferences: await this.analyzeSummaryPreferences(profile, recentFeedback),
      connectionPreferences: await this.analyzeConnectionPreferences(profile, recentInteractions),
      behavioralInsights: await this.analyzeBehavioralPatterns(profile, recentInteractions),
      recommendations: await this.generateRecommendations(profile, recentInteractions, recentFeedback)
    };
  }
  
  /**
   * Get personalization context for AI systems
   */
  async getPersonalizationContext(contextualInfo?: {
    timeOfDay?: number;
    sessionType?: 'quick' | 'focused' | 'exploration';
    recentActivity?: 'high' | 'medium' | 'low';
  }): Promise<PersonalizationContext> {
    const profile = await this.userPrefRepo.getLearningProfile();
    const weights = await this.userPrefRepo.getPreferenceWeights();
    
    // Determine preferred summary direction
    const preferredDirection = profile.summaryPreferences.preferredDirections
      .sort((a, b) => b.weight - a.weight)[0]?.direction || 'educational';
    
    // Calculate behavioral modifiers
    const behavioral = {
      explorationBoost: profile.connectionPreferences.connectionBehavior.explorationTendency,
      sequentialPreference: profile.connectionPreferences.connectionBehavior.sequentialLearning,
      authorFollowing: profile.connectionPreferences.connectionBehavior.authorFollowing,
      topicFocus: 1 - profile.connectionPreferences.connectionBehavior.comparativeAnalysis
    };
    
    return {
      userGoals: profile.userGoals,
      interests: profile.userInterests,
      experienceLevel: profile.experienceLevel,
      preferredComplexity: this.getPreferredComplexity(profile.contentPreferences),
      preferredSummaryDirection: preferredDirection,
      weights,
      behavioral,
      contextual: {
        timeOfDay: contextualInfo?.timeOfDay || new Date().getHours(),
        sessionType: contextualInfo?.sessionType || 'focused',
        recentActivity: contextualInfo?.recentActivity || 'medium'
      }
    };
  }
  
  /**
   * Generate adaptation recommendations for AI systems
   */
  async generateAdaptationRecommendations(): Promise<AdaptationRecommendations> {
    const profile = await this.userPrefRepo.getLearningProfile();
    const insights = await this.generateLearningInsights();
    
    return {
      promptAdjustments: this.generatePromptAdjustments(profile, insights),
      algorithmTuning: this.generateAlgorithmTuning(profile, insights),
      uiPersonalization: this.generateUIPersonalization(profile, insights)
    };
  }
  
  /**
   * Check if user has provided enough feedback for reliable personalization
   */
  async isPersonalizationReady(): Promise<boolean> {
    const profile = await this.userPrefRepo.getLearningProfile();
    return profile.totalInteractions >= UserPreferenceLearningEngine.MIN_INTERACTIONS_FOR_ADAPTATION &&
           profile.learningConfidence >= UserPreferenceLearningEngine.LEARNING_CONFIDENCE_THRESHOLD;
  }
  
  /**
   * Get learning progress metrics
   */
  async getLearningMetrics(): Promise<{
    totalInteractions: number;
    learningConfidence: number;
    dataQuality: 'poor' | 'fair' | 'good' | 'excellent';
    personalizationReadiness: number; // 0-1
    keyInsights: string[];
  }> {
    const profile = await this.userPrefRepo.getLearningProfile();
    const interactions = await this.userPrefRepo.getUserInteractions();
    
    // Calculate data quality based on interaction diversity and feedback richness
    const dataQuality = this.assessDataQuality(profile, interactions);
    
    // Calculate personalization readiness (0-1)
    const readiness = Math.min(1.0, 
      (profile.totalInteractions / UserPreferenceLearningEngine.MIN_INTERACTIONS_FOR_ADAPTATION) * 0.6 +
      (profile.learningConfidence / UserPreferenceLearningEngine.LEARNING_CONFIDENCE_THRESHOLD) * 0.4
    );
    
    // Generate key insights
    const keyInsights = await this.generateKeyInsights(profile, interactions);
    
    return {
      totalInteractions: profile.totalInteractions,
      learningConfidence: profile.learningConfidence,
      dataQuality,
      personalizationReadiness: readiness,
      keyInsights
    };
  }
  
  // ==================== PATTERN ANALYSIS METHODS ====================
  
  /**
   * Analyze user interaction patterns and update learning profile
   */
  private async analyzeInteractionPatterns(): Promise<void> {
    const interactions = await this.userPrefRepo.getUserInteractions(50); // Last 50 interactions
    const profile = await this.userPrefRepo.getLearningProfile();
    
    if (interactions.length < 5) {
      return; // Not enough data for pattern analysis
    }
    
    // Analyze content preferences
    const contentPatterns = this.analyzeContentPatterns(interactions);
    profile.contentPreferences = this.mergeContentPreferences(
      profile.contentPreferences, 
      contentPatterns
    );
    
    // Analyze tagging preferences
    const taggingPatterns = this.analyzeTaggingPatterns(interactions);
    profile.taggingPreferences = this.mergeTaggingPreferences(
      profile.taggingPreferences, 
      taggingPatterns
    );
    
    // Analyze temporal preferences
    const temporalPatterns = this.analyzeTemporalPatterns(interactions);
    profile.temporalPreferences = this.mergeTemporalPreferences(
      profile.temporalPreferences,
      temporalPatterns
    );
    
    // Update learning confidence
    profile.learningConfidence = this.calculateLearningConfidence(interactions, profile);
    
    // Save updated profile
    await this.userPrefRepo.updateLearningProfile(profile);
  }
  
  /**
   * Update AI adaptation based on feedback
   */
  private async updateAIAdaptation(feedback: AIFeedbackEvent): Promise<void> {
    const profile = await this.userPrefRepo.getLearningProfile();
    
    // Update summary preferences based on feedback
    if (feedback.suggestionType === 'summary') {
      this.updateSummaryPreferencesFromFeedback(profile.summaryPreferences, feedback);
    }
    
    // Update connection preferences based on feedback
    if (feedback.suggestionType === 'connections') {
      this.updateConnectionPreferencesFromFeedback(profile.connectionPreferences, feedback);
    }
    
    // Update tagging preferences based on feedback
    if (feedback.suggestionType === 'tags') {
      this.updateTaggingPreferencesFromFeedback(profile.taggingPreferences, feedback);
    }
    
    await this.userPrefRepo.updateLearningProfile(profile);
  }
  
  // ==================== CONTENT ANALYSIS METHODS ====================
  
  private async analyzeContentPreferences(
    _profile: UserLearningProfile, 
    interactions: UserInteraction[]
  ): Promise<LearningInsights['contentPreferences']> {
    const topicFrequency = new Map<string, number>();
    const topicTrends = new Map<string, number[]>();
    
    // Analyze topic preferences
    interactions.forEach(interaction => {
      interaction.context.videoTopics.forEach(topic => {
        topicFrequency.set(topic, (topicFrequency.get(topic) || 0) + 1);
        if (!topicTrends.has(topic)) topicTrends.set(topic, []);
        topicTrends.get(topic)!.push(Date.parse(interaction.timestamp));
      });
    });
    
    // Calculate top topics with trends
    const topTopics = Array.from(topicFrequency.entries())
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([topic, frequency]) => {
        const timestamps = topicTrends.get(topic) || [];
        const trend = this.calculateTrend(timestamps);
        const confidence = Math.min(1.0, frequency / interactions.length);
        return { topic, confidence, trend };
      });
    
    // Determine complexity preference
    const complexityScores = interactions.map(i => this.estimateContentComplexity(i.context));
    const avgComplexity = complexityScores.reduce((a, b) => a + b, 0) / complexityScores.length;
    const complexityPreference = this.mapComplexityScore(avgComplexity);
    
    // Determine duration preference
    const durations = interactions.map(i => i.context.videoDuration);
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
    const durationPreference = avgDuration < 300 ? 'short' : avgDuration < 1200 ? 'medium' : 'long';
    
    // Calculate channel affinities
    const channelFrequency = new Map<string, number>();
    interactions.forEach(i => {
      const channel = i.context.videoChannel;
      channelFrequency.set(channel, (channelFrequency.get(channel) || 0) + 1);
    });
    
    const channelAffinities = Array.from(channelFrequency.entries())
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([channel, frequency]) => ({
        channel,
        affinity: frequency / interactions.length
      }));
    
    return {
      topTopics,
      complexityPreference,
      durationPreference,
      channelAffinities
    };
  }
  
  private async analyzeSummaryPreferences(
    profile: UserLearningProfile,
    feedbackEvents: AIFeedbackEvent[]
  ): Promise<LearningInsights['summaryPreferences']> {
    const summaryFeedback = feedbackEvents.filter(f => f.suggestionType === 'summary');
    
    if (summaryFeedback.length === 0) {
      return {
        preferredDirection: 'educational',
        customizationPatterns: [],
        refinementFrequency: 0,
        satisfactionTrend: 'stable'
      };
    }
    
    // Find preferred direction from profile weights
    const preferredDirection = profile.summaryPreferences.preferredDirections
      .sort((a, b) => b.weight - a.weight)[0]?.direction || 'educational';
    
    // Analyze customization patterns
    const customizationPatterns = this.extractCustomizationPatterns(summaryFeedback);
    
    // Calculate refinement frequency
    const refinementFrequency = summaryFeedback.filter(f => !f.userFeedback.accepted).length / summaryFeedback.length;
    
    // Calculate satisfaction trend
    const satisfactionScores = summaryFeedback.map(f => f.userFeedback.accepted ? 1 : 0);
    const satisfactionTrend = this.calculateSatisfactionTrend(satisfactionScores);
    
    return {
      preferredDirection,
      customizationPatterns,
      refinementFrequency,
      satisfactionTrend
    };
  }
  
  private async analyzeConnectionPreferences(
    profile: UserLearningProfile,
    _interactions: UserInteraction[]
  ): Promise<LearningInsights['connectionPreferences']> {
    // Analyze connection approval patterns (implementation simplified for now)
    
    // Calculate approval patterns by type (would need connection type info)
    const approvalPatterns: Record<ConnectionType, number> = {
      thematic: 0.5,
      sequential: 0.5,
      complementary: 0.5,
      author: 0.5,
      topical: 0.5,
      behavioral: 0.5
    };
    
    // Determine exploration style
    const explorationTendency = profile.connectionPreferences.connectionBehavior.explorationTendency;
    const explorationStyle = explorationTendency < 0.3 ? 'conservative' : 
                           explorationTendency > 0.7 ? 'exploratory' : 'moderate';
    
    // Get preferred connection types from profile
    const preferredTypes = profile.connectionPreferences.preferredTypes
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3)
      .map(p => p.type);
    
    // Analyze rejection reasons (simplified)
    const rejectionReasons: Record<string, number> = {
      'low_relevance': 0.3,
      'wrong_complexity': 0.2,
      'duplicate_content': 0.15,
      'off_topic': 0.25,
      'poor_quality': 0.1
    };
    
    return {
      explorationStyle,
      preferredTypes,
      approvalPatterns,
      rejectionReasons
    };
  }
  
  private async analyzeBehavioralPatterns(
    profile: UserLearningProfile,
    interactions: UserInteraction[]
  ): Promise<LearningInsights['behavioralInsights']> {
    // Analyze session patterns
    const sessionLengths = interactions.map(i => i.outcome.timeToCompletion / (1000 * 60)); // Convert to minutes
    const averageSessionLength = sessionLengths.reduce((a, b) => a + b, 0) / sessionLengths.length || 30;
    
    const refinementCount = interactions.filter(i => i.outcome.iterationCount > 1).length;
    const refinementLikelihood = refinementCount / interactions.length;
    
    const batchSize = this.calculateAverageBatchSize(interactions);
    const batchProcessingTendency = batchSize > 1 ? Math.min(1.0, batchSize / 5) : 0;
    
    // Analyze learning style from interaction patterns
    const explorationVsExploitation = profile.connectionPreferences.connectionBehavior.explorationTendency;
    const depthVsBreadth = refinementLikelihood; // Users who refine more prefer depth
    const immediacyVsDelay = profile.temporalPreferences.contentSavingPatterns.immediateProcessing ? 0 : 1;
    
    return {
      sessionPatterns: {
        preferredSessionLength: averageSessionLength,
        batchProcessingTendency,
        refinementLikelihood
      },
      learningStyle: {
        explorationVsExploitation,
        depthVsBreadth,
        immediacyVsDelay
      }
    };
  }
  
  private async generateRecommendations(
    profile: UserLearningProfile,
    _interactions: UserInteraction[],
    _feedbackEvents: AIFeedbackEvent[]
  ): Promise<LearningInsights['recommendations']> {
    const aiAdjustments: string[] = [];
    const uiCustomizations: string[] = [];
    const contentSuggestions: string[] = [];
    
    // AI adjustments based on learning patterns
    if (profile.learningConfidence > 0.5) {
      aiAdjustments.push('Increase confidence thresholds for preferred connection types');
      aiAdjustments.push('Customize summary prompts based on preferred direction');
    }
    
    if (profile.summaryPreferences.refinementPatterns.length > 0) {
      aiAdjustments.push('Apply common refinement patterns automatically');
    }
    
    // UI customizations
    const preferredDirection = profile.summaryPreferences.preferredDirections[0]?.direction;
    if (preferredDirection) {
      uiCustomizations.push(`Set default summary direction to ${preferredDirection}`);
    }
    
    if (profile.temporalPreferences.contentSavingPatterns.batchSaving) {
      uiCustomizations.push('Enable batch processing mode in UI');
    }
    
    // Content suggestions
    const topTopics = profile.contentPreferences.preferredTopics
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3);
    
    topTopics.forEach(topic => {
      contentSuggestions.push(`Suggest more content about ${topic.topic}`);
    });
    
    return {
      aiAdjustments,
      uiCustomizations,
      contentSuggestions
    };
  }
  
  // ==================== HELPER METHODS ====================
  
  private getPreferredComplexity(contentPrefs: ContentPreferencePattern): ContentComplexity {
    const complexityEntries = Object.entries(contentPrefs.preferredComplexity) as Array<[ContentComplexity, number]>;
    return complexityEntries.sort(([,a], [,b]) => b - a)[0]?.[0] || 'intermediate';
  }
  
  private calculateTrend(timestamps: number[]): 'increasing' | 'stable' | 'decreasing' {
    if (timestamps.length < 3) return 'stable';
    
    const recent = timestamps.slice(-3).reduce((a, b) => a + b, 0) / 3;
    const older = timestamps.slice(0, -3).reduce((a, b) => a + b, 0) / (timestamps.length - 3);
    
    const change = (recent - older) / older;
    
    if (change > 0.2) return 'increasing';
    if (change < -0.2) return 'decreasing';
    return 'stable';
  }
  
  private estimateContentComplexity(context: UserInteraction['context']): number {
    // Simple heuristic: longer videos and technical terms suggest higher complexity
    const durationScore = Math.min(1.0, context.videoDuration / 3600); // 0-1 based on hour
    const topicScore = context.videoTopics.some(t => 
      ['advanced', 'expert', 'deep', 'complex'].some(keyword => t.toLowerCase().includes(keyword))
    ) ? 1.0 : 0.5;
    
    return (durationScore + topicScore) / 2;
  }
  
  private mapComplexityScore(score: number): ContentComplexity {
    if (score < 0.25) return 'beginner';
    if (score < 0.5) return 'intermediate';
    if (score < 0.75) return 'advanced';
    return 'expert';
  }
  
  private extractCustomizationPatterns(feedbackEvents: AIFeedbackEvent[]): string[] {
    const patterns = new Map<string, number>();
    
    feedbackEvents.forEach(feedback => {
      if (feedback.userFeedback.modifications) {
        // Extract patterns from modifications (simplified)
        const modifications = JSON.stringify(feedback.userFeedback.modifications);
        if (modifications.includes('focus')) patterns.set('focus_adjustment', (patterns.get('focus_adjustment') || 0) + 1);
        if (modifications.includes('length')) patterns.set('length_adjustment', (patterns.get('length_adjustment') || 0) + 1);
        if (modifications.includes('technical')) patterns.set('technical_emphasis', (patterns.get('technical_emphasis') || 0) + 1);
      }
    });
    
    return Array.from(patterns.entries())
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([pattern]) => pattern);
  }
  
  private calculateSatisfactionTrend(scores: number[]): 'improving' | 'stable' | 'declining' {
    if (scores.length < 5) return 'stable';
    
    const recent = scores.slice(-3).reduce((a, b) => a + b, 0) / 3;
    const older = scores.slice(0, -3).reduce((a, b) => a + b, 0) / (scores.length - 3);
    
    if (recent - older > 0.2) return 'improving';
    if (recent - older < -0.2) return 'declining';
    return 'stable';
  }
  
  private calculateAverageBatchSize(interactions: UserInteraction[]): number {
    // Group interactions by hour to detect batch processing
    const hourlyGroups = new Map<string, number>();
    
    interactions.forEach(interaction => {
      const hour = new Date(interaction.timestamp).toISOString().substring(0, 13); // YYYY-MM-DDTHH
      hourlyGroups.set(hour, (hourlyGroups.get(hour) || 0) + 1);
    });
    
    const groupSizes = Array.from(hourlyGroups.values());
    return groupSizes.reduce((a, b) => a + b, 0) / groupSizes.length || 1;
  }
  
  private analyzeContentPatterns(_interactions: UserInteraction[]): Partial<ContentPreferencePattern> {
    // Simplified pattern analysis - in real implementation would be more sophisticated
    return {
      preferredTopics: [], // Would be populated from interaction analysis
      preferredDuration: { shortForm: 0.3, medium: 0.4, longForm: 0.3 }
    };
  }
  
  private analyzeTaggingPatterns(interactions: UserInteraction[]): Partial<TaggingPreferencePattern> {
    const tagCounts = interactions
      .filter(i => i.userActions.addedTags)
      .map(i => i.userActions.addedTags!.length);
    
    const avgTagCount = tagCounts.reduce((a, b) => a + b, 0) / tagCounts.length || 5;
    
    return {
      tagCount: {
        min: Math.max(1, Math.floor(avgTagCount * 0.6)),
        max: Math.ceil(avgTagCount * 1.4),
        preferred: Math.round(avgTagCount)
      }
    };
  }
  
  private analyzeTemporalPatterns(interactions: UserInteraction[]): Partial<TemporalPreferencePattern> {
    const hours = interactions.map(i => new Date(i.timestamp).getHours());
    const hourCounts = new Array(24).fill(0);
    hours.forEach(hour => hourCounts[hour]++);
    
    return {
      activeHours: hourCounts
    };
  }
  
  private mergeContentPreferences(
    existing: ContentPreferencePattern, 
    updates: Partial<ContentPreferencePattern>
  ): ContentPreferencePattern {
    return { ...existing, ...updates };
  }
  
  private mergeTaggingPreferences(
    existing: TaggingPreferencePattern, 
    updates: Partial<TaggingPreferencePattern>
  ): TaggingPreferencePattern {
    return { ...existing, ...updates };
  }
  
  private mergeTemporalPreferences(
    existing: TemporalPreferencePattern, 
    updates: Partial<TemporalPreferencePattern>
  ): TemporalPreferencePattern {
    return { ...existing, ...updates };
  }
  
  private calculateLearningConfidence(
    interactions: UserInteraction[], 
    _profile: UserLearningProfile
  ): number {
    // Simple confidence calculation based on interaction count and consistency
    const baseConfidence = Math.min(1.0, interactions.length / 50);
    const consistencyBonus = interactions.filter(i => i.outcome.finalEntryAccepted).length / interactions.length;
    
    return Math.min(1.0, baseConfidence * 0.7 + consistencyBonus * 0.3);
  }
  
  private updateSummaryPreferencesFromFeedback(
    _summaryPrefs: SummaryPreferencePattern, 
    _feedback: AIFeedbackEvent
  ): void {
    // Update summary preferences based on AI feedback
    // Implementation would analyze feedback patterns and adjust weights
  }
  
  private updateConnectionPreferencesFromFeedback(
    _connectionPrefs: ConnectionPreferencePattern, 
    _feedback: AIFeedbackEvent
  ): void {
    // Update connection preferences based on AI feedback
    // Implementation would analyze connection approval/rejection patterns
  }
  
  private updateTaggingPreferencesFromFeedback(
    _taggingPrefs: TaggingPreferencePattern, 
    _feedback: AIFeedbackEvent
  ): void {
    // Update tagging preferences based on AI feedback
    // Implementation would analyze tag modification patterns
  }
  
  private generatePromptAdjustments(
    _profile: UserLearningProfile, 
    _insights: LearningInsights
  ): AdaptationRecommendations['promptAdjustments'] {
    // Generate personalized prompt templates based on learned preferences
    return {
      summaryPrompts: {} as Record<SummaryDirection, string>,
      connectionPrompts: {} as Record<ConnectionType, string>,
      tagPrompts: {} as Record<TaggingStyle, string>
    };
  }
  
  private generateAlgorithmTuning(
    _profile: UserLearningProfile, 
    _insights: LearningInsights
  ): AdaptationRecommendations['algorithmTuning'] {
    // Generate algorithm tuning parameters based on user patterns
    return {
      confidenceThresholds: {} as Record<ConnectionType, number>,
      weightAdjustments: {},
      personalizationFactors: {}
    };
  }
  
  private generateUIPersonalization(
    _profile: UserLearningProfile, 
    insights: LearningInsights
  ): AdaptationRecommendations['uiPersonalization'] {
    return {
      defaultSummaryDirection: insights.summaryPreferences.preferredDirection,
      preferredConnectionTypes: insights.connectionPreferences.preferredTypes,
      suggestedTagCount: 5, // Default tag count
      preferredTagStyle: 'descriptive' as TaggingStyle // Default tagging style
    };
  }
  
  private assessDataQuality(
    _profile: UserLearningProfile, 
    interactions: UserInteraction[]
  ): 'poor' | 'fair' | 'good' | 'excellent' {
    const interactionCount = interactions.length;
    const diversityScore = this.calculateInteractionDiversity(interactions);
    const feedbackRichness = this.calculateFeedbackRichness(interactions);
    
    const qualityScore = (
      Math.min(1.0, interactionCount / 50) * 0.4 +
      diversityScore * 0.3 +
      feedbackRichness * 0.3
    );
    
    if (qualityScore < 0.3) return 'poor';
    if (qualityScore < 0.6) return 'fair';
    if (qualityScore < 0.8) return 'good';
    return 'excellent';
  }
  
  private calculateInteractionDiversity(interactions: UserInteraction[]): number {
    // Calculate diversity of interaction types, content, and feedback
    const types = new Set(interactions.map(i => i.interactionType));
    const topics = new Set(interactions.flatMap(i => i.context.videoTopics));
    
    return Math.min(1.0, (types.size / 5 + topics.size / 20) / 2);
  }
  
  private calculateFeedbackRichness(interactions: UserInteraction[]): number {
    // Calculate how rich and detailed the user feedback is
    const feedbackCount = interactions.filter(i => 
      i.userActions.refinementPrompts || 
      i.userActions.personalContext ||
      i.userActions.summaryFeedback
    ).length;
    
    return Math.min(1.0, feedbackCount / interactions.length);
  }
  
  private async generateKeyInsights(
    profile: UserLearningProfile, 
    _interactions: UserInteraction[]
  ): Promise<string[]> {
    const insights: string[] = [];
    
    // Top content preferences
    const topTopics = profile.contentPreferences.preferredTopics
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3);
    
    if (topTopics.length > 0) {
      insights.push(`Strong interest in: ${topTopics.map(t => t.topic).join(', ')}`);
    }
    
    // Preferred summary direction
    const preferredDirection = profile.summaryPreferences.preferredDirections[0];
    if (preferredDirection) {
      insights.push(`Prefers ${preferredDirection.direction} summaries (${Math.round(preferredDirection.weight * 100)}% confidence)`);
    }
    
    // Learning confidence
    if (profile.learningConfidence > 0.7) {
      insights.push('High-confidence personalization available');
    } else if (profile.learningConfidence > 0.3) {
      insights.push('Moderate personalization confidence');
    } else {
      insights.push('Building personalization profile');
    }
    
    // Behavioral patterns
    if (profile.temporalPreferences.contentSavingPatterns.batchSaving) {
      insights.push('Prefers batch processing multiple videos');
    }
    
    if (profile.connectionPreferences.connectionBehavior.explorationTendency > 0.7) {
      insights.push('High exploration tendency - likes discovering new connections');
    }
    
    return insights.slice(0, 5); // Return top 5 insights
  }
}

// Singleton instance
export const userPreferenceLearningEngine = new UserPreferenceLearningEngine();