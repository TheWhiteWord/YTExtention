/**
 * AI Prompt Templates for Dynamic Summarization Engine
 * 
 * Provides direction-aware prompts for different types of video content analysis.
 * Each template is optimized for specific user contexts and learning objectives.
 */

export interface PromptTemplate {
  systemPrompt: string;
  userPromptTemplate: string;
  maxTokens: number;
  temperature: number;
}

export interface VideoData {
  title: string;
  channelTitle: string;
  description: string;
  transcript?: string;
  duration: number;
  tags: string[];
  publishedAt: string;
}

// Enhanced rich data types for workflow integration
export interface YouTubeRichData extends VideoData {
  // Enhanced metadata
  viewCount?: number;
  likeCount?: number;
  commentCount?: number;
  thumbnails?: string[];
  chapters?: ChapterData[];
  
  // Rich transcript data
  transcriptWithTimestamps?: TranscriptSegment[];
  keyMoments?: KeyMoment[];
  
  // Comments analysis
  topComments?: CommentAnalysis[];
  commentSentiment?: SentimentAnalysis;
  
  // Visual context
  visualElements?: VisualElement[];
  
  // Temporal context
  captureContext?: CaptureContext;
}

export interface TranscriptSegment {
  text: string;
  startTime: number;
  endTime: number;
  confidence?: number;
  isKeyPoint?: boolean;
}

export interface KeyMoment {
  timestamp: number;
  description: string;
  importance: number; // 1-10 scale
  category: 'concept' | 'example' | 'conclusion' | 'transition';
}

export interface CommentAnalysis {
  text: string;
  author: string;
  likes: number;
  sentiment: 'positive' | 'negative' | 'neutral';
  timestampReferences?: number[];
}

export interface SentimentAnalysis {
  overall: 'positive' | 'negative' | 'neutral' | 'mixed';
  confidence: number;
  themes: string[];
}

export interface VisualElement {
  type: 'card' | 'endscreen' | 'chapter' | 'thumbnail';
  timestamp?: number;
  content: string;
  relevance: number;
}

export interface CaptureContext {
  saveTimestamp: number;
  currentPlaybackTime?: number;
  userFocus?: 'beginning' | 'middle' | 'end' | 'specific-segment';
  sessionContext?: string;
}

export interface ChapterData {
  title: string;
  startTime: number;
  endTime?: number;
  thumbnail?: string;
}

export interface SummarizationContext {
  direction: SummaryDirection;
  insightDepth: 'concise' | 'standard' | 'extended';
  userPreferences?: {
    favoriteTopics?: string[];
    learningStyle?: 'visual' | 'auditory' | 'kinesthetic' | 'reading';
    experienceLevel?: 'beginner' | 'intermediate' | 'advanced';
  };
  customRequest?: SummaryDirectionRequest;
}

export interface SummaryDirectionRequest {
  focusAreas?: string[];
  keyQuestions?: string[];
  specificTimestamps?: number[];
  excludeTopics?: string[];
  outputFormat?: 'bullet-points' | 'narrative' | 'structured' | 'qa-format';
  targetAudience?: string;
  contextualGoals?: string[];
}

export interface UserContext {
  goals?: string[];
  interests?: string[];
  currentProjects?: string[];
  learningPath?: string;
  previousVideos?: string[]; // References to related videos in collection
  expertiseAreas?: string[];
}

export type SummaryDirection = 'technical' | 'educational' | 'business' | 'research' | 'personal';

export class AIPromptTemplates {
  
  /**
   * Get the appropriate prompt template for a given summarization context
   */
  static getPromptTemplate(context: SummarizationContext): PromptTemplate {
    const baseTemplate = this.getDirectionTemplate(context.direction);
    const depthModifier = this.getDepthModifier(context.insightDepth);
    const personalizedInstructions = this.getPersonalizedInstructions(context.userPreferences);

    return {
      systemPrompt: `${baseTemplate.systemPrompt}\n\n${depthModifier}\n\n${personalizedInstructions}`,
      userPromptTemplate: baseTemplate.userPromptTemplate,
      maxTokens: this.getMaxTokensForDepth(context.insightDepth),
      temperature: baseTemplate.temperature
    };
  }

  /**
   * Generate a complete prompt for video analysis
   */
  static generatePrompt(videoData: VideoData, context: SummarizationContext): string {
    const template = this.getPromptTemplate(context);
    
    return template.userPromptTemplate
      .replace('{title}', videoData.title)
      .replace('{channelTitle}', videoData.channelTitle)
      .replace('{description}', videoData.description || 'No description available')
      .replace('{transcript}', videoData.transcript || 'No transcript available')
      .replace('{duration}', this.formatDuration(videoData.duration))
      .replace('{tags}', videoData.tags.join(', ') || 'No tags')
      .replace('{publishedAt}', new Date(videoData.publishedAt).toLocaleDateString());
  }

  /**
   * Generate enhanced prompt for rich YouTube data (workflow integration)
   */
  static generateRichPrompt(
    richData: YouTubeRichData, 
    context: SummarizationContext,
    userContext?: UserContext
  ): string {
    const template = this.getPromptTemplate(context);
    let prompt = template.userPromptTemplate;
    
    // Basic replacements
    prompt = prompt
      .replace('{title}', richData.title)
      .replace('{channelTitle}', richData.channelTitle)
      .replace('{description}', richData.description || 'No description available')
      .replace('{duration}', this.formatDuration(richData.duration))
      .replace('{tags}', richData.tags.join(', ') || 'No tags')
      .replace('{publishedAt}', new Date(richData.publishedAt).toLocaleDateString());
    
    // Enhanced rich data integration
    if (richData.transcriptWithTimestamps) {
      const enhancedTranscript = this.formatTimestampedTranscript(richData.transcriptWithTimestamps);
      prompt = prompt.replace('{transcript}', enhancedTranscript);
    } else {
      prompt = prompt.replace('{transcript}', richData.transcript || 'No transcript available');
    }
    
    // Add engagement context
    if (richData.viewCount || richData.likeCount || richData.commentCount) {
      const engagementContext = `\nEngagement Metrics: ${richData.viewCount || 'N/A'} views, ${richData.likeCount || 'N/A'} likes, ${richData.commentCount || 'N/A'} comments`;
      prompt += engagementContext;
    }
    
    // Add key moments if available
    if (richData.keyMoments && richData.keyMoments.length > 0) {
      const keyMomentsText = richData.keyMoments
        .map(moment => `[${this.formatTimestamp(moment.timestamp)}] ${moment.description} (${moment.category})`)
        .join('\n');
      prompt += `\n\nKey Moments:\n${keyMomentsText}`;
    }
    
    // Add chapter information
    if (richData.chapters && richData.chapters.length > 0) {
      const chaptersText = richData.chapters
        .map(chapter => `[${this.formatTimestamp(chapter.startTime)}] ${chapter.title}`)
        .join('\n');
      prompt += `\n\nChapters:\n${chaptersText}`;
    }
    
    // Add comment insights
    if (richData.commentSentiment) {
      prompt += `\n\nComment Sentiment: ${richData.commentSentiment.overall} (${richData.commentSentiment.confidence.toFixed(2)} confidence)`;
      if (richData.commentSentiment.themes.length > 0) {
        prompt += `\nComment Themes: ${richData.commentSentiment.themes.join(', ')}`;
      }
    }
    
    // Add user context if available
    if (userContext) {
      prompt += this.addUserContextToPrompt(userContext);
    }
    
    // Add custom request specifications
    if (context.customRequest) {
      prompt += this.addCustomRequestToPrompt(context.customRequest);
    }
    
    return prompt;
  }

  private static getDirectionTemplate(direction: SummaryDirection): PromptTemplate {
    switch (direction) {
      case 'technical':
        return {
          systemPrompt: `You are a technical expert analyzing educational content for developers and engineers. Focus on:
- Technical concepts, methodologies, and implementations
- Code examples, frameworks, and tools mentioned
- Best practices and architectural patterns
- Performance considerations and trade-offs
- Practical applications and real-world usage`,
          userPromptTemplate: `Analyze this technical video and provide insights:

Title: {title}
Channel: {channelTitle}
Duration: {duration}
Published: {publishedAt}
Tags: {tags}

Description:
{description}

Transcript:
{transcript}

Provide a technical analysis including:
1. Key technical concepts covered
2. Tools, frameworks, or technologies discussed
3. Implementation details and code patterns
4. Best practices highlighted
5. Potential applications in real projects`,
          maxTokens: 800,
          temperature: 0.3
        };

      case 'educational':
        return {
          systemPrompt: `You are an educational content specialist analyzing learning materials. Focus on:
- Learning objectives and educational outcomes
- Knowledge prerequisites and skill requirements
- Step-by-step explanations and teaching methods
- Key takeaways and actionable insights
- Connections to broader learning paths`,
          userPromptTemplate: `Analyze this educational video for learning insights:

Title: {title}
Channel: {channelTitle}
Duration: {duration}
Published: {publishedAt}
Tags: {tags}

Description:
{description}

Transcript:
{transcript}

Provide an educational analysis including:
1. Main learning objectives
2. Prerequisites and recommended background
3. Key concepts explained
4. Teaching methods and presentation style
5. Actionable takeaways for learners`,
          maxTokens: 700,
          temperature: 0.4
        };

      case 'business':
        return {
          systemPrompt: `You are a business analyst examining content for strategic and commercial insights. Focus on:
- Business strategies, market analysis, and competitive intelligence
- Revenue models, growth tactics, and operational insights
- Industry trends and market opportunities
- Leadership principles and management practices
- ROI considerations and business metrics`,
          userPromptTemplate: `Analyze this business-related video for strategic insights:

Title: {title}
Channel: {channelTitle}
Duration: {duration}
Published: {publishedAt}
Tags: {tags}

Description:
{description}

Transcript:
{transcript}

Provide a business analysis including:
1. Strategic insights and business concepts
2. Market trends and opportunities discussed
3. Revenue models or growth strategies mentioned
4. Key metrics and success indicators
5. Actionable business takeaways`,
          maxTokens: 750,
          temperature: 0.35
        };

      case 'research':
        return {
          systemPrompt: `You are a research analyst examining academic or investigative content. Focus on:
- Research methodologies and experimental design
- Data analysis techniques and statistical insights
- Theoretical frameworks and hypothesis testing
- Literature connections and academic context
- Future research directions and implications`,
          userPromptTemplate: `Analyze this research-oriented video for academic insights:

Title: {title}
Channel: {channelTitle}
Duration: {duration}
Published: {publishedAt}
Tags: {tags}

Description:
{description}

Transcript:
{transcript}

Provide a research analysis including:
1. Research questions and hypotheses addressed
2. Methodologies and approaches used
3. Key findings and data insights
4. Theoretical implications and connections
5. Future research directions suggested`,
          maxTokens: 850,
          temperature: 0.2
        };

      case 'personal':
        return {
          systemPrompt: `You are a personal knowledge curator helping organize content for individual growth and interest. Focus on:
- Personal development insights and life lessons
- Hobby-related knowledge and practical skills
- Entertainment value and cultural significance
- Emotional resonance and inspirational content
- Personal application and lifestyle integration`,
          userPromptTemplate: `Analyze this video for personal knowledge and growth insights:

Title: {title}
Channel: {channelTitle}
Duration: {duration}
Published: {publishedAt}
Tags: {tags}

Description:
{description}

Transcript:
{transcript}

Provide a personal analysis including:
1. Personal development insights
2. Practical skills or knowledge gained
3. Entertainment and cultural value
4. Emotional impact and inspiration
5. How to apply insights in daily life`,
          maxTokens: 600,
          temperature: 0.5
        };

      default:
        throw new Error(`Unknown summary direction: ${direction}`);
    }
  }

  private static getDepthModifier(depth: 'concise' | 'standard' | 'extended'): string {
    switch (depth) {
      case 'concise':
        return 'Provide a concise analysis. Focus on the most important points and key takeaways. Be brief but comprehensive.';
      case 'standard':
        return 'Provide a thorough analysis with good detail. Include examples and explanations where helpful.';
      case 'extended':
        return 'Provide an in-depth analysis with extensive detail. Include comprehensive examples, detailed explanations, and broader context connections.';
    }
  }

  private static getPersonalizedInstructions(preferences?: SummarizationContext['userPreferences']): string {
    if (!preferences) return '';

    let instructions = 'Personalization considerations:\n';

    if (preferences.favoriteTopics?.length) {
      instructions += `- Pay special attention to these topics of interest: ${preferences.favoriteTopics.join(', ')}\n`;
    }

    if (preferences.learningStyle) {
      const styleInstructions = {
        visual: 'Emphasize visual elements, diagrams, and spatial relationships mentioned in the content.',
        auditory: 'Focus on verbal explanations, discussions, and audio elements of the presentation.',
        kinesthetic: 'Highlight hands-on activities, practical exercises, and actionable steps.',
        reading: 'Emphasize written materials, text-based resources, and detailed explanations.'
      };
      instructions += `- Learning style adaptation: ${styleInstructions[preferences.learningStyle]}\n`;
    }

    if (preferences.experienceLevel) {
      const levelInstructions = {
        beginner: 'Explain technical terms and provide additional context for complex concepts.',
        intermediate: 'Focus on practical applications and connections to existing knowledge.',
        advanced: 'Emphasize nuanced details, edge cases, and advanced implications.'
      };
      instructions += `- Experience level: ${levelInstructions[preferences.experienceLevel]}\n`;
    }

    return instructions;
  }

  private static getMaxTokensForDepth(depth: 'concise' | 'standard' | 'extended'): number {
    switch (depth) {
      case 'concise': return 400;
      case 'standard': return 800;
      case 'extended': return 1200;
    }
  }

  private static formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    } else {
      return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
  }

  private static formatTimestamp(seconds: number): string {
    return this.formatDuration(seconds);
  }

  private static formatTimestampedTranscript(segments: TranscriptSegment[]): string {
    return segments
      .filter(segment => segment.text.trim().length > 0)
      .map(segment => {
        const timestamp = this.formatTimestamp(segment.startTime);
        const keyIndicator = segment.isKeyPoint ? ' [KEY]' : '';
        return `[${timestamp}]${keyIndicator} ${segment.text}`;
      })
      .join('\n');
  }

  private static addUserContextToPrompt(userContext: UserContext): string {
    let contextAddition = '';
    
    if (userContext.goals && userContext.goals.length > 0) {
      contextAddition += `\n\nUser Goals: ${userContext.goals.join(', ')}`;
    }
    
    if (userContext.interests && userContext.interests.length > 0) {
      contextAddition += `\n\nUser Interests: ${userContext.interests.join(', ')}`;
    }
    
    if (userContext.currentProjects && userContext.currentProjects.length > 0) {
      contextAddition += `\n\nCurrent Projects: ${userContext.currentProjects.join(', ')}`;
    }
    
    if (userContext.expertiseAreas && userContext.expertiseAreas.length > 0) {
      contextAddition += `\n\nExpertise Areas: ${userContext.expertiseAreas.join(', ')}`;
    }
    
    return contextAddition;
  }

  private static addCustomRequestToPrompt(customRequest: SummaryDirectionRequest): string {
    let customAddition = '\n\n--- CUSTOM REQUEST SPECIFICATIONS ---';
    
    if (customRequest.focusAreas && customRequest.focusAreas.length > 0) {
      customAddition += `\n\nFocus Areas: ${customRequest.focusAreas.join(', ')}`;
    }
    
    if (customRequest.keyQuestions && customRequest.keyQuestions.length > 0) {
      customAddition += `\n\nKey Questions to Answer:\n${customRequest.keyQuestions.map(q => `- ${q}`).join('\n')}`;
    }
    
    if (customRequest.specificTimestamps && customRequest.specificTimestamps.length > 0) {
      const timestampRefs = customRequest.specificTimestamps
        .map(ts => this.formatTimestamp(ts))
        .join(', ');
      customAddition += `\n\nFocus on these timestamps: ${timestampRefs}`;
    }
    
    if (customRequest.excludeTopics && customRequest.excludeTopics.length > 0) {
      customAddition += `\n\nExclude these topics: ${customRequest.excludeTopics.join(', ')}`;
    }
    
    if (customRequest.outputFormat) {
      customAddition += `\n\nOutput Format: ${customRequest.outputFormat}`;
    }
    
    if (customRequest.targetAudience) {
      customAddition += `\n\nTarget Audience: ${customRequest.targetAudience}`;
    }
    
    if (customRequest.contextualGoals && customRequest.contextualGoals.length > 0) {
      customAddition += `\n\nContextual Goals: ${customRequest.contextualGoals.join(', ')}`;
    }
    
    return customAddition;
  }

  /**
   * Generate prompt for connection discovery between videos
   */
  static generateConnectionPrompt(
    currentVideo: VideoData,
    candidateVideos: VideoData[],
    connectionType: 'thematic' | 'sequential' | 'complementary'
  ): string {
    const connectionInstructions = {
      thematic: 'Find videos that share similar themes, topics, or subject matter.',
      sequential: 'Find videos that form a learning sequence - prerequisites, follow-ups, or progressive skill building.',
      complementary: 'Find videos that complement or enhance understanding when viewed together.'
    };

    return `Analyze potential connections between videos:

CURRENT VIDEO:
Title: ${currentVideo.title}
Channel: ${currentVideo.channelTitle}
Description: ${currentVideo.description}
Tags: ${currentVideo.tags.join(', ')}

CANDIDATE VIDEOS:
${candidateVideos.map((video, index) => `
${index + 1}. Title: ${video.title}
   Channel: ${video.channelTitle}
   Tags: ${video.tags.join(', ')}
`).join('')}

Connection Type: ${connectionType}
Instructions: ${connectionInstructions[connectionType]}

For each candidate video that has a meaningful connection, provide:
1. Connection strength (1-10 scale)
2. Connection rationale (brief explanation)
3. Recommended viewing order (if applicable)

Format your response as JSON with candidate video numbers and their connection details.`;
  }

  /**
   * Generate prompt for learning from user feedback
   */
  static generateFeedbackLearningPrompt(
    userFeedback: {
      liked: string[];
      disliked: string[];
      customNotes?: string;
    },
    previousSummary: string,
    videoData: VideoData
  ): string {
    return `Learn from user feedback to improve future summaries:

ORIGINAL VIDEO:
Title: ${videoData.title}
Description: ${videoData.description}

PREVIOUS SUMMARY:
${previousSummary}

USER FEEDBACK:
Liked: ${userFeedback.liked.join(', ')}
Disliked: ${userFeedback.disliked.join(', ')}
${userFeedback.customNotes ? `Additional Notes: ${userFeedback.customNotes}` : ''}

Based on this feedback, identify:
1. What aspects of the summary were most valuable to the user
2. What aspects should be improved or avoided
3. User preference patterns that can guide future summaries
4. Specific adjustments to make for similar content

Provide insights in JSON format with preference patterns and improvement recommendations.`;
  }
}