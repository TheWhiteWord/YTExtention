/**
 * Dynamic Summarization Engine
 * 
 * Provides direction-aware summarization with user personalization for YouTube videos.
 * Generates technical, educational, business, research, and personal summaries based on user context.
 */

import { 
  AIPromptTemplates, 
  VideoData, 
  YouTubeRichData,
  SummarizationContext, 
  SummaryDirection,
  UserContext
} from './ai-prompt-templates.js';
import { userPreferenceLearningEngine } from './user-preference-learning.js';

export interface SummarizationResult {
  summary: string;
  direction: SummaryDirection;
  confidence: number;
  processingTimeMs: number;
  model: string;
  promptVersion: string;
  metadata: {
    tokenCount?: number;
    temperature: number;
    maxTokens: number;
    insightDepth: string;
  };
}

export interface SummarizationRequest {
  videoData: VideoData;
  context: SummarizationContext;
  model?: string;
}

export interface RichSummarizationRequest {
  richData: YouTubeRichData;
  context: SummarizationContext;
  userContext?: UserContext;
  model?: string;
  streamingCallback?: (chunk: string) => void;
}

export interface SummarizationProgress {
  stage: 'analyzing' | 'generating' | 'refining' | 'complete';
  progress: number; // 0-100
  message: string;
  estimatedTimeRemaining?: number;
}

export interface AdvancedSummarizationResult extends SummarizationResult {
  keyTimestamps?: number[];
  chapterSummaries?: ChapterSummary[];
  contentSegments?: ContentSegment[];
  visualElements?: string[];
  userRelevanceScore?: number;
}

export interface ChapterSummary {
  title: string;
  startTime: number;
  endTime?: number;
  summary: string;
  keyPoints: string[];
  relevance: number;
}

export interface ContentSegment {
  startTime: number;
  endTime: number;
  content: string;
  importance: number;
  category: 'introduction' | 'main-content' | 'example' | 'conclusion';
}

export interface UserFeedback {
  liked: string[];
  disliked: string[];
  customNotes?: string;
  rating?: number; // 1-5 scale
}

export interface ConnectionSuggestion {
  targetVideoId: string;
  connectionType: 'thematic' | 'sequential' | 'complementary';
  strength: number; // 1-10 scale
  rationale: string;
  recommendedOrder?: 'before' | 'after' | 'parallel';
}

export class DynamicSummarizer {
  private static readonly PROMPT_VERSION = '1.0.0';
  private static readonly DEFAULT_MODEL = 'llama3:8b';

  /**
   * Generate a direction-aware summary for a video
   */
  static async generateSummary(
    request: SummarizationRequest,
    ollamaClient: any // Will be typed when Ollama client is implemented
  ): Promise<SummarizationResult> {
    const startTime = Date.now();
    
    try {
      // Generate the prompt using the template system
      const prompt = AIPromptTemplates.generatePrompt(request.videoData, request.context);
      const template = AIPromptTemplates.getPromptTemplate(request.context);
      
      // Make the API call to Ollama
      const model = request.model || this.DEFAULT_MODEL;
      const ollamaResponse = await ollamaClient.generate({
        model,
        prompt,
        options: {
          temperature: template.temperature,
          num_predict: template.maxTokens
        },
        metadata: {
          videoEntryId: 'temp-id', // Will be provided by caller
          youtubeId: 'temp-youtube-id', // Will be provided by caller
          insightDepth: request.context.insightDepth,
          requestedAt: new Date().toISOString()
        }
      });

      const processingTime = Date.now() - startTime;

      return {
        summary: ollamaResponse.response || ollamaResponse.content,
        direction: request.context.direction,
        confidence: this.calculateConfidence(ollamaResponse, request.videoData),
        processingTimeMs: processingTime,
        model,
        promptVersion: this.PROMPT_VERSION,
        metadata: {
          tokenCount: ollamaResponse.eval_count,
          temperature: template.temperature,
          maxTokens: template.maxTokens,
          insightDepth: request.context.insightDepth
        }
      };
    } catch (error) {
      throw new Error(`Summarization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Generate a personalized summary based on user learning profile
   */
  static async generatePersonalizedSummary(
    videoData: VideoData,
    ollamaClient: any,
    options: {
      model?: string;
      insightDepth?: 'concise' | 'standard' | 'extended';
      videoEntryId?: string;
      youtubeId?: string;
      contextualInfo?: {
        timeOfDay?: number;
        sessionType?: 'quick' | 'focused' | 'exploration';
        recentActivity?: 'high' | 'medium' | 'low';
      };
    } = {}
  ): Promise<SummarizationResult> {
    const startTime = Date.now();
    
    try {
      // Get user's personalization context
      const personalizationContext = await userPreferenceLearningEngine.getPersonalizationContext(options.contextualInfo);
      
      // Check if personalization is ready
      const isPersonalizationReady = await userPreferenceLearningEngine.isPersonalizationReady();
      
      // Use personalized direction or fall back to default
      const preferredDirection = isPersonalizationReady 
        ? personalizationContext.preferredSummaryDirection
        : 'educational'; // Default fallback
      
      // Generate personalized user context
      const personalizedUserContext: UserContext = {
        goals: personalizationContext.userGoals,
        interests: personalizationContext.interests,
        currentProjects: []
      };
      
      // Create summarization request with personalization
      const request: SummarizationRequest = {
        videoData,
        context: {
          direction: preferredDirection as SummaryDirection, // Cast to match ai-prompt-templates type
          insightDepth: options.insightDepth || 'standard'
        },
        model: options.model
      };
      
      // Generate summary using existing method
      const result = await this.generateSummary(request, ollamaClient);
      
      // Record this interaction for learning if videoEntryId provided
      if (options.videoEntryId) {
        await userPreferenceLearningEngine.learnFromInteraction({
          interactionType: 'entry_creation',
          videoEntryId: options.videoEntryId,
          context: {
            videoTitle: videoData.title,
            videoChannel: videoData.channelTitle || 'Unknown',
            videoDuration: videoData.duration || 0,
            videoTopics: videoData.tags || []
          },
          userActions: {
            summaryDirection: preferredDirection as any, // Type compatibility
            personalContext: `Personalized with ${personalizedUserContext.goals?.length || 0} goals`
          },
          outcome: {
            finalEntryAccepted: true, // Will be updated based on actual user interaction
            iterationCount: 1,
            timeToCompletion: Date.now() - startTime
          }
        });
      }
      
      return result;
    } catch (error) {
      throw new Error(`Personalized summary generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Generate advanced summary using rich YouTube data (workflow integration)
   */
  static async generateRichSummary(
    request: RichSummarizationRequest,
    ollamaClient: any,
    progressCallback?: (progress: SummarizationProgress) => void
  ): Promise<AdvancedSummarizationResult> {
    const startTime = Date.now();
    
    try {
      // Stage 1: Analysis
      progressCallback?.({
        stage: 'analyzing',
        progress: 10,
        message: 'Analyzing rich video data...'
      });
      
      // Generate enhanced prompt with rich data
      const prompt = AIPromptTemplates.generateRichPrompt(
        request.richData,
        request.context,
        request.userContext
      );
      
      progressCallback?.({
        stage: 'analyzing',
        progress: 30,
        message: 'Preparing AI analysis prompt...'
      });
      
      const template = AIPromptTemplates.getPromptTemplate(request.context);
      const model = request.model || this.DEFAULT_MODEL;
      
      // Stage 2: Generation
      progressCallback?.({
        stage: 'generating',
        progress: 40,
        message: 'Generating AI summary...'
      });
      
      let accumulatedResponse = '';
      const ollamaOptions = {
        model,
        prompt,
        stream: !!request.streamingCallback,
        options: {
          temperature: template.temperature,
          num_predict: template.maxTokens
        },
        metadata: {
          videoEntryId: 'temp-id',
          youtubeId: 'temp-youtube-id',
          insightDepth: request.context.insightDepth,
          requestedAt: new Date().toISOString()
        }
      };
      
      let ollamaResponse;
      if (request.streamingCallback) {
        // Handle streaming response
        ollamaResponse = await this.handleStreamingResponse(
          ollamaClient,
          ollamaOptions,
          request.streamingCallback,
          progressCallback
        );
        accumulatedResponse = ollamaResponse.response;
      } else {
        ollamaResponse = await ollamaClient.generate(ollamaOptions);
        accumulatedResponse = ollamaResponse.response || ollamaResponse.content;
      }
      
      // Stage 3: Enhancement with rich data insights
      progressCallback?.({
        stage: 'refining',
        progress: 80,
        message: 'Enhancing with rich data insights...'
      });
      
      const enhancedResult = await this.enhanceWithRichDataInsights(
        accumulatedResponse,
        request.richData,
        request.userContext
      );
      
      const processingTime = Date.now() - startTime;
      
      progressCallback?.({
        stage: 'complete',
        progress: 100,
        message: 'Summary generation complete'
      });
      
      return {
        summary: enhancedResult.summary,
        direction: request.context.direction,
        confidence: this.calculateRichConfidence(ollamaResponse, request.richData),
        processingTimeMs: processingTime,
        model,
        promptVersion: this.PROMPT_VERSION,
        metadata: {
          tokenCount: ollamaResponse.eval_count,
          temperature: template.temperature,
          maxTokens: template.maxTokens,
          insightDepth: request.context.insightDepth
        },
        keyTimestamps: enhancedResult.keyTimestamps,
        chapterSummaries: enhancedResult.chapterSummaries,
        contentSegments: enhancedResult.contentSegments,
        visualElements: enhancedResult.visualElements,
        userRelevanceScore: enhancedResult.userRelevanceScore
      };
      
    } catch (error) {
      throw new Error(`Rich summarization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Generate multiple summaries for different directions
   */
  static async generateMultiDirectionalSummaries(
    videoData: VideoData,
    directions: SummaryDirection[],
    baseContext: Omit<SummarizationContext, 'direction'>,
    ollamaClient: any
  ): Promise<Record<SummaryDirection, SummarizationResult>> {
    const results: Record<string, SummarizationResult> = {};
    
    // Process summaries sequentially to avoid overwhelming the local Ollama instance
    for (const direction of directions) {
      const context: SummarizationContext = {
        ...baseContext,
        direction
      };
      
      try {
        const result = await this.generateSummary({
          videoData,
          context
        }, ollamaClient);
        
        results[direction] = result;
      } catch (error) {
        console.warn(`Failed to generate ${direction} summary:`, error);
        // Continue with other directions even if one fails
      }
    }
    
    return results as Record<SummaryDirection, SummarizationResult>;
  }

  /**
   * Refine a summary based on user feedback with learning integration
   */
  static async refineSummaryWithFeedback(
    originalSummary: SummarizationResult,
    videoData: VideoData,
    feedback: UserFeedback,
    ollamaClient: any,
    options: {
      videoEntryId?: string;
    } = {}
  ): Promise<SummarizationResult> {
    const startTime = Date.now();
    
    try {
      // Record AI feedback for learning
      if (options.videoEntryId) {
        await userPreferenceLearningEngine.learnFromAIFeedback({
          videoEntryId: options.videoEntryId,
          suggestionType: 'summary',
          originalSuggestion: {
            summary: originalSummary.summary,
            direction: originalSummary.direction
          },
          userFeedback: {
            accepted: false, // They're asking for refinement
            modifications: feedback,
            reasons: feedback.disliked || ['refinement requested']
          },
          contextFactors: {
            videoComplexity: 'intermediate', // Could be enhanced with actual analysis
            userExperience: 'intermediate', // Could get from personalization context
            sessionContext: `refinement after ${originalSummary.processingTimeMs}ms`
          }
        });
      }
      
      // Generate refinement prompt based on feedback
      const refinementPrompt = AIPromptTemplates.generateFeedbackLearningPrompt(
        feedback,
        originalSummary.summary,
        videoData
      );

      // Generate improved summary
      const ollamaResponse = await ollamaClient.generate({
        model: originalSummary.model,
        prompt: `${refinementPrompt}\n\nNow generate an improved summary incorporating this feedback:`,
        options: {
          temperature: originalSummary.metadata.temperature,
          num_predict: originalSummary.metadata.maxTokens
        },
        metadata: {
          videoEntryId: options.videoEntryId || 'temp-id',
          youtubeId: 'temp-youtube-id',
          insightDepth: originalSummary.metadata.insightDepth,
          requestedAt: new Date().toISOString()
        }
      });

      const processingTime = Date.now() - startTime;

      const refinedSummary = {
        ...originalSummary,
        summary: ollamaResponse.response || ollamaResponse.content,
        processingTimeMs: processingTime,
        confidence: this.calculateConfidence(ollamaResponse, videoData),
        metadata: {
          ...originalSummary.metadata,
          tokenCount: ollamaResponse.eval_count
        }
      };
      
      // Record successful refinement interaction
      if (options.videoEntryId) {
        await userPreferenceLearningEngine.learnFromInteraction({
          interactionType: 'refinement',
          videoEntryId: options.videoEntryId,
          context: {
            videoTitle: videoData.title,
            videoChannel: videoData.channelTitle || 'Unknown',
            videoDuration: videoData.duration || 0,
            videoTopics: videoData.tags || []
          },
          userActions: {
            summaryFeedback: {
              liked: feedback.liked || [],
              disliked: feedback.disliked || [],
              requestedChanges: feedback.customNotes || 'General refinement'
            },
            refinementPrompts: [refinementPrompt]
          },
          outcome: {
            finalEntryAccepted: true, // Assuming refinement is accepted
            iterationCount: 2, // Second iteration after refinement
            timeToCompletion: processingTime,
            userSatisfaction: 0.8 // Could be enhanced with actual user rating
          }
        });
      }

      return refinedSummary;
    } catch (error) {
      throw new Error(`Summary refinement failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Suggest connections between videos based on content analysis
   */
  static async suggestConnections(
    currentVideoData: VideoData,
    candidateVideos: VideoData[],
    connectionType: 'thematic' | 'sequential' | 'complementary',
    ollamaClient: any
  ): Promise<ConnectionSuggestion[]> {
    if (candidateVideos.length === 0) {
      return [];
    }

    try {
      const connectionPrompt = AIPromptTemplates.generateConnectionPrompt(
        currentVideoData,
        candidateVideos,
        connectionType
      );

      const ollamaResponse = await ollamaClient.generate({
        model: this.DEFAULT_MODEL,
        prompt: connectionPrompt,
        options: {
          temperature: 0.3, // Lower temperature for more consistent connection analysis
          num_predict: 500
        },
        metadata: {
          videoEntryId: 'connection-analysis',
          youtubeId: 'connection-analysis',
          insightDepth: 'standard',
          requestedAt: new Date().toISOString()
        }
      });

      // Parse the response (expecting JSON format)
      const connectionData = this.parseConnectionResponse(
        ollamaResponse.response || ollamaResponse.content,
        candidateVideos,
        connectionType
      );

      return connectionData;
    } catch (error) {
      console.warn(`Connection suggestion failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return [];
    }
  }

  /**
   * Calculate content-based direction recommendations
   */
  static recommendDirections(videoData: VideoData): SummaryDirection[] {
    const directions: SummaryDirection[] = [];
    const title = videoData.title.toLowerCase();
    const description = videoData.description.toLowerCase();
    const tags = videoData.tags.join(' ').toLowerCase();
    const content = `${title} ${description} ${tags}`;

    // Technical indicators
    if (this.containsKeywords(content, [
      'programming', 'coding', 'development', 'api', 'framework',
      'algorithm', 'software', 'architecture', 'database', 'code'
    ])) {
      directions.push('technical');
    }

    // Educational indicators
    if (this.containsKeywords(content, [
      'tutorial', 'learn', 'course', 'lesson', 'guide', 'how to',
      'explanation', 'beginner', 'introduction', 'basics'
    ])) {
      directions.push('educational');
    }

    // Business indicators
    if (this.containsKeywords(content, [
      'business', 'strategy', 'marketing', 'startup', 'entrepreneur',
      'revenue', 'growth', 'management', 'leadership', 'investment'
    ])) {
      directions.push('business');
    }

    // Research indicators
    if (this.containsKeywords(content, [
      'research', 'study', 'analysis', 'data', 'science', 'experiment',
      'academic', 'methodology', 'findings', 'paper'
    ])) {
      directions.push('research');
    }

    // If no specific direction is detected, add personal as default
    if (directions.length === 0) {
      directions.push('personal');
    }

    return directions;
  }

  /**
   * Estimate summarization complexity and processing time
   */
  static estimateComplexity(videoData: VideoData, context: SummarizationContext): {
    complexity: 'low' | 'medium' | 'high';
    estimatedTimeMs: number;
    factors: string[];
  } {
    const factors: string[] = [];
    let complexity: 'low' | 'medium' | 'high' = 'low';
    let estimatedTimeMs = 5000; // Base estimate

    // Duration factor
    if (videoData.duration > 3600) { // > 1 hour
      factors.push('Long video duration');
      complexity = 'high';
      estimatedTimeMs += 5000;
    } else if (videoData.duration > 1800) { // > 30 minutes
      factors.push('Medium video duration');
      complexity = 'medium';
      estimatedTimeMs += 2000;
    }

    // Content complexity
    if (videoData.transcript && videoData.transcript.length > 10000) {
      factors.push('Extensive transcript');
      complexity = 'high';
      estimatedTimeMs += 3000;
    }

    // Insight depth
    if (context.insightDepth === 'extended') {
      factors.push('Extended insight depth');
      complexity = complexity === 'high' ? 'high' : 'medium';
      estimatedTimeMs += 3000;
    }

    // Technical direction tends to be more complex
    if (context.direction === 'technical' || context.direction === 'research') {
      factors.push('Complex analysis direction');
      estimatedTimeMs += 2000;
    }

    return { complexity, estimatedTimeMs, factors };
  }

  private static calculateConfidence(ollamaResponse: any, videoData: VideoData): number {
    let confidence = 0.7; // Base confidence

    // Adjust based on response completeness
    if (ollamaResponse.response && ollamaResponse.response.length > 200) {
      confidence += 0.1;
    }

    // Adjust based on input data quality
    if (videoData.transcript && videoData.transcript.length > 1000) {
      confidence += 0.1;
    }

    if (videoData.description && videoData.description.length > 100) {
      confidence += 0.05;
    }

    if (videoData.tags && videoData.tags.length > 3) {
      confidence += 0.05;
    }

    // Adjust based on processing success
    if (ollamaResponse.done === true && !ollamaResponse.error) {
      confidence += 0.1;
    }

    return Math.min(confidence, 1.0);
  }

  private static containsKeywords(content: string, keywords: string[]): boolean {
    return keywords.some(keyword => content.includes(keyword));
  }

  /**
   * Handle streaming AI response with progress updates
   */
  private static async handleStreamingResponse(
    ollamaClient: any,
    options: any,
    streamingCallback: (chunk: string) => void,
    progressCallback?: (progress: SummarizationProgress) => void
  ): Promise<any> {
    let accumulatedResponse = '';
    let chunkCount = 0;
    
    try {
      const stream = await ollamaClient.generateStream(options);
      
      for await (const chunk of stream) {
        if (chunk.response) {
          accumulatedResponse += chunk.response;
          streamingCallback(chunk.response);
          chunkCount++;
          
          // Update progress based on streaming
          const progress = Math.min(40 + (chunkCount * 2), 75);
          progressCallback?.({
            stage: 'generating',
            progress,
            message: `Generating summary... (${accumulatedResponse.length} characters)`
          });
        }
        
        if (chunk.done) {
          return {
            response: accumulatedResponse,
            done: true,
            eval_count: chunk.eval_count,
            total_duration: chunk.total_duration
          };
        }
      }
    } catch (error) {
      console.error('Streaming error:', error);
      throw error;
    }
    
    return { response: accumulatedResponse, done: true };
  }

  /**
   * Enhance basic summary with rich data insights
   */
  private static async enhanceWithRichDataInsights(
    baseSummary: string,
    richData: YouTubeRichData,
    userContext?: UserContext
  ): Promise<{
    summary: string;
    keyTimestamps?: number[];
    chapterSummaries?: ChapterSummary[];
    contentSegments?: ContentSegment[];
    visualElements?: string[];
    userRelevanceScore?: number;
  }> {
    const enhancements: any = {
      summary: baseSummary
    };
    
    // Extract key timestamps from key moments
    if (richData.keyMoments && richData.keyMoments.length > 0) {
      enhancements.keyTimestamps = richData.keyMoments
        .filter(moment => moment.importance >= 7)
        .map(moment => moment.timestamp)
        .slice(0, 5); // Top 5 key timestamps
    }
    
    // Generate chapter summaries
    if (richData.chapters && richData.chapters.length > 0) {
      enhancements.chapterSummaries = richData.chapters.map(chapter => ({
        title: chapter.title,
        startTime: chapter.startTime,
        endTime: chapter.endTime,
        summary: `Chapter: ${chapter.title}`, // Would be enhanced with AI
        keyPoints: [], // Would be extracted from transcript
        relevance: 0.8 // Default relevance
      }));
    }
    
    // Extract visual elements
    if (richData.visualElements && richData.visualElements.length > 0) {
      enhancements.visualElements = richData.visualElements
        .filter(element => element.relevance > 0.6)
        .map(element => element.content);
    }
    
    // Calculate user relevance score
    if (userContext) {
      enhancements.userRelevanceScore = this.calculateUserRelevanceScore(
        richData,
        userContext
      );
    }
    
    return enhancements;
  }

  /**
   * Calculate enhanced confidence score for rich data
   */
  private static calculateRichConfidence(ollamaResponse: any, richData: YouTubeRichData): number {
    let confidence = 0.7; // Base confidence
    
    // Adjust based on response completeness
    if (ollamaResponse.response && ollamaResponse.response.length > 200) {
      confidence += 0.1;
    }
    
    // Adjust based on rich data availability
    if (richData.transcriptWithTimestamps && richData.transcriptWithTimestamps.length > 0) {
      confidence += 0.15;
    }
    
    if (richData.keyMoments && richData.keyMoments.length > 0) {
      confidence += 0.1;
    }
    
    if (richData.chapters && richData.chapters.length > 0) {
      confidence += 0.05;
    }
    
    if (richData.commentSentiment) {
      confidence += 0.05;
    }
    
    // Adjust based on processing success
    if (ollamaResponse.done === true && !ollamaResponse.error) {
      confidence += 0.1;
    }
    
    return Math.min(confidence, 1.0);
  }

  /**
   * Calculate user relevance score based on context matching
   */
  private static calculateUserRelevanceScore(
    richData: YouTubeRichData,
    userContext: UserContext
  ): number {
    let relevanceScore = 0.5; // Base score
    
    const contentText = `${richData.title} ${richData.description} ${richData.tags.join(' ')}`.toLowerCase();
    
    // Check interest alignment
    if (userContext.interests) {
      const matchingInterests = userContext.interests.filter(interest => 
        contentText.includes(interest.toLowerCase())
      ).length;
      relevanceScore += (matchingInterests / userContext.interests.length) * 0.3;
    }
    
    // Check goal alignment
    if (userContext.goals) {
      const matchingGoals = userContext.goals.filter(goal => 
        contentText.includes(goal.toLowerCase())
      ).length;
      relevanceScore += (matchingGoals / userContext.goals.length) * 0.2;
    }
    
    // Check expertise level matching
    if (userContext.expertiseAreas) {
      const matchingExpertise = userContext.expertiseAreas.filter(area => 
        contentText.includes(area.toLowerCase())
      ).length;
      relevanceScore += (matchingExpertise / userContext.expertiseAreas.length) * 0.2;
    }
    
    return Math.min(relevanceScore, 1.0);
  }

  private static parseConnectionResponse(
    response: string,
    candidateVideos: VideoData[],
    connectionType: 'thematic' | 'sequential' | 'complementary'
  ): ConnectionSuggestion[] {
    const suggestions: ConnectionSuggestion[] = [];

    try {
      // Try to parse as JSON first
      const parsed = JSON.parse(response);
      
      if (Array.isArray(parsed)) {
        parsed.forEach((item, index) => {
          if (item.strength && item.rationale && index < candidateVideos.length) {
            suggestions.push({
              targetVideoId: `candidate-${index}`, // This will be replaced with actual video ID
              connectionType,
              strength: Math.min(Math.max(item.strength, 1), 10),
              rationale: item.rationale,
              recommendedOrder: item.recommendedOrder || 'parallel'
            });
          }
        });
      }
    } catch (error) {
      // Fallback: parse text-based response
      console.warn('Failed to parse connection response as JSON, using text parsing');
      
      // Simple text parsing for numbered lists
      const lines = response.split('\n');
      lines.forEach((line, index) => {
        const strengthMatch = line.match(/(\d+)[\s\/]*10/);
        if (strengthMatch && index < candidateVideos.length) {
          suggestions.push({
            targetVideoId: `candidate-${index}`,
            connectionType,
            strength: parseInt(strengthMatch[1]),
            rationale: line.replace(/^\d+\.?\s*/, '').trim(),
            recommendedOrder: 'parallel'
          });
        }
      });
    }

    return suggestions.filter(s => s.strength >= 6); // Only return high-confidence connections
  }
}