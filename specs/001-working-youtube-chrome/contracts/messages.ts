/**
 * Contracts for runtime messaging between popup, background, and content scripts.
 * Enhanced for AI-powered entry creation workflow.
 */
export type ExtensionMessage =
  // Original messages (maintained)
  | { kind: 'popup.capture.request'; payload: CaptureVideoRequest }
  | { kind: 'background.capture.success'; payload: CaptureVideoResponse }
  | { kind: 'background.capture.error'; payload: CaptureError }
  | { kind: 'background.insight.progress'; payload: InsightProgress }
  | { kind: 'popup.insight.refresh'; payload: InsightRefreshRequest }
  | { kind: 'background.insight.refresh-status'; payload: InsightRefreshStatus }
  | { kind: 'popup.sync.request'; payload: SyncRequest }
  | { kind: 'background.sync.status'; payload: SyncStatusNotification }
  | { kind: 'content.watch-status'; payload: WatchStatusReport }
  
  // AI-powered workflow messages
  | { kind: 'popup.ai-capture.request'; payload: AICaptureRequest }
  | { kind: 'background.ai-analysis.progress'; payload: AIAnalysisProgress }
  | { kind: 'background.ai-entry.preview'; payload: AIEntryPreview }
  | { kind: 'popup.ai-entry.refine'; payload: AIEntryRefinementRequest }
  | { kind: 'background.ai-entry.refined'; payload: AIEntryRefined }
  | { kind: 'popup.ai-entry.accept'; payload: AIEntryAcceptance }
  | { kind: 'background.ai-connections.discovered'; payload: AIConnectionsDiscovered }
  | { kind: 'content.rich-data.extracted'; payload: RichDataExtracted }
  
  // Dynamic summarization messages
  | { kind: 'popup.summary-direction.request'; payload: SummaryDirectionGenerationRequest }
  | { kind: 'background.summary-direction.generated'; payload: SummaryDirectionGenerated }
  | { kind: 'popup.summary-direction.regenerate'; payload: SummaryDirectionRegenerateRequest };

export interface CaptureVideoRequest {
  youtubeId: string;
  canonicalUrl: string;
  collectedAt: string; // ISO timestamp
  collections: string[];
  notes?: string;
  tags?: string[];
}

export interface CaptureVideoResponse {
  videoEntryId: string;
  youtubeId: string;
  createdAt: string; // ISO timestamp
  alreadyExisted: boolean;
}

export interface CaptureError {
  youtubeId: string;
  reason: 'invalid-url' | 'storage-failure' | 'already-saving' | 'unknown';
  message: string;
}

export interface InsightProgress {
  videoEntryId: string;
  stage: 'queued' | 'generating' | 'streaming' | 'completed' | 'failed';
  detail?: string;
  updatedAt: string; // ISO timestamp
}

export interface InsightRefreshRequest {
  videoEntryId: string;
  youtubeId: string;
  trigger: 'manual';
  requestedAt: string; // ISO timestamp
}

export interface InsightRefreshStatus {
  videoEntryId: string;
  allowed: boolean;
  reason?: 'quota-reached' | 'ollama-unavailable' | 'in-progress' | 'unknown';
  nextEligibleAt?: string; // ISO timestamp
}

export interface SyncRequest {
  mode: 'manual-now' | 'schedule-update';
  schedule?: {
    cadence: 'daily' | 'weekly';
    nextRunAt: string; // ISO timestamp
  };
}

export interface SyncStatusNotification {
  status: 'started' | 'success' | 'warning' | 'error';
  message?: string;
  completedAt?: string; // ISO timestamp
}

export interface WatchStatusReport {
  youtubeId: string;
  watchPercent: number; // 0-100
  status: 'unwatched' | 'in-progress' | 'watched';
  videoDurationSeconds: number;
  lastUpdatedAt: string; // ISO timestamp
}

// ==================== AI-POWERED WORKFLOW MESSAGES ====================

/**
 * Request to capture video with AI-powered analysis
 */
export interface AICaptureRequest {
  youtubeId: string;
  canonicalUrl: string;
  currentTimestamp?: number; // Where user was when saving
  userContext?: {
    preferredCollections?: string[];
    personalNote?: string;
    interestAreas?: string[]; // What user is interested in learning about
  };
  extractionLevel: 'basic' | 'comprehensive'; // How much data to extract
  requestedAt: string;
}

/**
 * AI analysis progress updates
 */
export interface AIAnalysisProgress {
  requestId: string;
  youtubeId: string;
  stage: 'extracting-data' | 'analyzing-content' | 'generating-insights' | 'discovering-connections' | 'completed' | 'failed';
  progress: number; // 0-100
  currentTask: string; // Human-readable description
  estimatedTimeRemaining?: number; // seconds
  updatedAt: string;
}

/**
 * AI-generated entry preview for user review
 */
export interface AIEntryPreview {
  requestId: string;
  youtubeId: string;
  
  // AI-generated base entry
  suggestedEntry: {
    title: string;
    summary: string;
    tags: string[];
    category: string;
    suggestedCollections: string[];
    keyTakeaways: string[];
    relevantTimestamps: Array<{
      timestamp: number;
      description: string;
      importance: 'high' | 'medium' | 'low';
    }>;
  };
  
  // Connection suggestions
  suggestedConnections: Array<{
    targetVideoId: string;
    targetTitle: string;
    connectionReason: string;
    confidence: number; // 0-1
  }>;
  
  // AI reasoning
  aiReasoning: {
    categoryRationale: string;
    tagSelectionLogic: string;
    connectionLogic: string;
  };
  
  // Metadata
  confidence: number; // Overall AI confidence in suggestions
  generatedAt: string;
}

/**
 * User's refinement request with feedback
 */
export interface AIEntryRefinementRequest {
  requestId: string;
  youtubeId: string;
  
  userFeedback: {
    // Content preferences  
    likedAspects?: string[]; // What user found interesting
    dislikedAspects?: string[]; // What to de-emphasize
    personalContext?: string; // Additional context from user
    focusAreas?: string[]; // What to focus refinement on
    
    // Dynamic summary direction requests
    summaryDirectionRequest?: {
      direction: 'technical' | 'educational' | 'business' | 'research' | 'personal' | 'creative' | 'practical' | 'analytical' | 'philosophical' | 'historical';
      personalContext?: {
        goals: string[];
        interests: string[];
        currentProjects: string[];
        skillLevel: 'beginner' | 'intermediate' | 'advanced' | 'expert';
      };
      focusAreas?: string[];
      keyQuestions?: string[];
      outputLength: 'brief' | 'standard' | 'detailed';
    };
    
    summaryFeedback?: {
      currentDirection: string;
      whatWorked: string[];
      whatMissing: string[];
      requestedChanges: string;
    };
    
    // Specific timestamps user found interesting
    interestingTimestamps?: Array<{
      start: number;
      end: number;
      userNote: string;
    }>;
    
    // Tag and category feedback
    tagFeedback?: {
      approve: string[];
      reject: string[];
      suggest: string[];
    };
    categoryOverride?: string;
    
    // Connection feedback
    connectionFeedback?: {
      approve: string[]; // Connection IDs user likes
      reject: string[]; // Connection IDs user doesn't want
      requestAdditional?: string; // Natural language request
    };
    
    // General refinement prompt
    refinementPrompt?: string;
    specificDirectionPrompt?: string; // "Generate a business-focused summary emphasizing ROI"
  };
  
  submittedAt: string;
}

/**
 * AI's refined entry based on user feedback
 */
export interface AIEntryRefined {
  requestId: string;
  youtubeId: string;
  iterationNumber: number;
  
  // Refined entry
  refinedEntry: {
    title: string;
    summary: string;
    tags: string[];
    category: string;
    collections: string[];
    keyTakeaways: string[];
    personalizedInsights: string[]; // Based on user feedback
    focusedTimestamps: Array<{
      timestamp: number;
      description: string;
      userRelevance: string; // Why this is relevant to user
    }>;
  };
  
  // Updated connections
  updatedConnections: Array<{
    targetVideoId: string;
    targetTitle: string;
    connectionReason: string;
    confidence: number;
    userRelevance?: string; // Why this connection matters to user
  }>;
  
  // Learning insights for future use
  userPreferenceLearning: {
    preferredTopics: string[];
    tagStylePreferences: string[];
    connectionTypes: string[];
    contentFocusAreas: string[];
  };
  
  // AI explanation of changes
  refinementExplanation: string;
  refinedAt: string;
}

/**
 * User accepts final entry
 */
export interface AIEntryAcceptance {
  requestId: string;
  youtubeId: string;
  
  finalEntry: {
    title: string;
    summary: string;
    tags: string[];
    category: string;
    collections: string[];
    notes: string;
    keyTakeaways: string[];
    relevantTimestamps: Array<{
      timestamp: number;
      description: string;
    }>;
  };
  
  acceptedConnections: string[]; // Connection IDs to create
  
  // User satisfaction feedback (for AI learning)
  userSatisfaction: {
    overallRating: number; // 1-5
    whatWorkedWell?: string;
    whatCouldImprove?: string;
  };
  
  acceptedAt: string;
}

/**
 * Background discovery of new connections
 */
export interface AIConnectionsDiscovered {
  youtubeId: string;
  newConnections: Array<{
    targetVideoId: string;
    targetTitle: string;
    connectionType: 'thematic' | 'sequential' | 'complementary' | 'contrasting';
    confidence: number;
    discoveryReason: string;
  }>;
  
  // Triggered by events like new entries, user interactions, etc.
  trigger: 'new-entry-added' | 'user-behavior-pattern' | 'periodic-analysis';
  discoveredAt: string;
}

/**
 * Rich data extracted from content script
 */
export interface RichDataExtracted {
  youtubeId: string;
  extractionLevel: 'basic' | 'comprehensive';
  
  richData: {
    // This would reference the YouTubeRichData from content-script.ts
    metadata: any; // Detailed video metadata
    transcripts: any; // Transcript data with timing
    comments: any; // Comments with sentiment analysis
    visualContext: any; // Chapters, thumbnails, etc.
    temporalContext: any; // Time-based context
  };
  
  extractedAt: string;
  extractionTimeMs: number;
}

// ==================== DYNAMIC SUMMARIZATION MESSAGES ====================

/**
 * Request for generating summary in specific direction
 */
export interface SummaryDirectionGenerationRequest {
  youtubeId: string;
  videoEntryId?: string; // If already saved
  
  summaryRequest: {
    direction: 'technical' | 'educational' | 'business' | 'research' | 'personal' | 'creative' | 'practical' | 'analytical' | 'philosophical' | 'historical';
    personalContext?: {
      goals: string[];
      interests: string[];
      currentProjects: string[];
      skillLevel: 'beginner' | 'intermediate' | 'advanced' | 'expert';
    };
    focusAreas?: string[];
    keyQuestions?: string[];
    outputLength: 'brief' | 'standard' | 'detailed';
  };
  
  // Context from user's current state
  userContext?: {
    currentTimestamp?: number; // Where user is in video
    selectedText?: string; // If user highlighted something
    interestContext?: string; // Why user wants this summary direction
  };
  
  requestedAt: string;
}

/**
 * Generated summary in requested direction
 */
export interface SummaryDirectionGenerated {
  youtubeId: string;
  requestId: string;
  
  summary: {
    direction: string;
    executiveSummary: string;
    keyPoints: string[];
    actionableInsights: string[];
    relevantTimestamps: Array<{
      timestamp: number;
      description: string;
      importance: 'high' | 'medium' | 'low';
      relevanceReason: string;
    }>;
    
    // Direction-specific additional data
    directionSpecificInsights: Record<string, any>;
    
    // Personalization based on user context
    personalizedInsights: string[];
    nextSteps?: string[];
    relatedQuestions?: string[];
  };
  
  // Quality metrics
  confidence: number;
  completeness: number; // How well the content fits the requested direction
  personalRelevance: number; // Based on user context
  
  // AI reasoning
  analysisReasoning: string;
  directionJustification: string;
  
  generatedAt: string;
}

/**
 * Request to regenerate summary with modifications
 */
export interface SummaryDirectionRegenerateRequest {
  originalRequestId: string;
  youtubeId: string;
  
  modifications: {
    // Adjust the direction focus
    adjustedDirection?: string;
    additionalFocusAreas?: string[];
    excludeFocusAreas?: string[];
    
    // Change output characteristics
    adjustedLength?: 'brief' | 'standard' | 'detailed';
    emphasizeTimestamps?: number[]; // Specific times user wants emphasized
    
    // Provide additional context
    additionalPersonalContext?: string;
    specificRequests?: string; // Natural language refinement
    
    // Feedback on previous summary
    whatWorked?: string[];
    whatDidntWork?: string[];
    missingElements?: string[];
  };
  
  regenerateReason: string; // Why user wants to regenerate
  requestedAt: string;
}
