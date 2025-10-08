/**
 * Tests for Dynamic Summarization Engine (Task 4a)
 * 
 * Tests direction-aware summarization with user personalization
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  DynamicSummarizer, 
  SummarizationRequest,
  UserFeedback
} from '../../backend/src/services/dynamic-summarizer.js';
import { 
  AIPromptTemplates, 
  VideoData, 
  SummarizationContext,
  SummaryDirection
} from '../../backend/src/services/ai-prompt-templates.js';

describe('AIPromptTemplates', () => {
  const mockVideoData: VideoData = {
    title: 'Introduction to React Hooks',
    channelTitle: 'TechEd Channel',
    description: 'Learn about React Hooks including useState, useEffect, and custom hooks',
    transcript: 'In this video, we will explore React Hooks. First, let\'s look at useState...',
    duration: 1800, // 30 minutes
    tags: ['react', 'hooks', 'javascript', 'frontend'],
    publishedAt: '2025-01-01T00:00:00.000Z'
  };

  describe('getPromptTemplate', () => {
    it('should return technical template for technical direction', () => {
      const context: SummarizationContext = {
        direction: 'technical',
        insightDepth: 'standard'
      };

      const template = AIPromptTemplates.getPromptTemplate(context);

      expect(template.systemPrompt).toContain('technical expert');
      expect(template.userPromptTemplate).toContain('technical analysis');
      expect(template.temperature).toBe(0.3);
      expect(template.maxTokens).toBe(800);
    });

    it('should return educational template for educational direction', () => {
      const context: SummarizationContext = {
        direction: 'educational',
        insightDepth: 'concise'
      };

      const template = AIPromptTemplates.getPromptTemplate(context);

      expect(template.systemPrompt).toContain('educational content specialist');
      expect(template.userPromptTemplate).toContain('educational analysis');
      expect(template.temperature).toBe(0.4);
      expect(template.maxTokens).toBe(400); // Concise depth
    });

    it('should adjust max tokens based on insight depth', () => {
      const conciseContext: SummarizationContext = {
        direction: 'business',
        insightDepth: 'concise'
      };
      const extendedContext: SummarizationContext = {
        direction: 'business',
        insightDepth: 'extended'
      };

      const conciseTemplate = AIPromptTemplates.getPromptTemplate(conciseContext);
      const extendedTemplate = AIPromptTemplates.getPromptTemplate(extendedContext);

      expect(conciseTemplate.maxTokens).toBe(400);
      expect(extendedTemplate.maxTokens).toBe(1200);
    });

    it('should include personalization when user preferences provided', () => {
      const context: SummarizationContext = {
        direction: 'technical',
        insightDepth: 'standard',
        userPreferences: {
          favoriteTopics: ['react', 'typescript'],
          learningStyle: 'visual',
          experienceLevel: 'intermediate'
        }
      };

      const template = AIPromptTemplates.getPromptTemplate(context);

      expect(template.systemPrompt).toContain('react, typescript');
      expect(template.systemPrompt).toContain('visual elements');
      expect(template.systemPrompt).toContain('practical applications');
    });
  });

  describe('generatePrompt', () => {
    it('should replace all template variables correctly', () => {
      const context: SummarizationContext = {
        direction: 'technical',
        insightDepth: 'standard'
      };

      const prompt = AIPromptTemplates.generatePrompt(mockVideoData, context);

      expect(prompt).toContain('Introduction to React Hooks');
      expect(prompt).toContain('TechEd Channel');
      expect(prompt).toContain('Learn about React Hooks');
      expect(prompt).toContain('30:00'); // Formatted duration
      expect(prompt).toContain('react, hooks, javascript, frontend');
    });

    it('should handle missing optional fields gracefully', () => {
      const minimalVideoData: VideoData = {
        title: 'Test Video',
        channelTitle: 'Test Channel',
        description: '',
        duration: 300,
        tags: [],
        publishedAt: '2025-01-01T00:00:00.000Z'
      };

      const context: SummarizationContext = {
        direction: 'personal',
        insightDepth: 'concise'
      };

      const prompt = AIPromptTemplates.generatePrompt(minimalVideoData, context);

      expect(prompt).toContain('No description available');
      expect(prompt).toContain('No transcript available');
      expect(prompt).toContain('No tags');
    });
  });

  describe('generateConnectionPrompt', () => {
    it('should create connection analysis prompt', () => {
      const candidateVideos: VideoData[] = [
        {
          title: 'Advanced React Patterns',
          channelTitle: 'TechEd Channel',
          description: 'Higher-order components and render props',
          duration: 2400,
          tags: ['react', 'patterns', 'advanced'],
          publishedAt: '2025-01-02T00:00:00.000Z'
        }
      ];

      const prompt = AIPromptTemplates.generateConnectionPrompt(
        mockVideoData,
        candidateVideos,
        'sequential'
      );

      expect(prompt).toContain('Introduction to React Hooks');
      expect(prompt).toContain('Advanced React Patterns');
      expect(prompt).toContain('sequential');
      expect(prompt).toContain('learning sequence');
    });
  });
});

describe('DynamicSummarizer', () => {
  let mockOllamaClient: any;

  beforeEach(() => {
    mockOllamaClient = {
      generate: vi.fn()
    };
  });

  const mockVideoData: VideoData = {
    title: 'Machine Learning Fundamentals',
    channelTitle: 'AI Academy',
    description: 'Introduction to machine learning concepts and algorithms',
    transcript: 'Machine learning is a subset of artificial intelligence...',
    duration: 2700, // 45 minutes
    tags: ['machine-learning', 'ai', 'algorithms', 'python'],
    publishedAt: '2025-01-01T00:00:00.000Z'
  };

  describe('generateSummary', () => {
    it('should generate summary successfully', async () => {
      const mockResponse = {
        response: 'This video provides an excellent introduction to machine learning fundamentals...',
        done: true,
        eval_count: 150,
        total_duration: 5000
      };
      mockOllamaClient.generate.mockResolvedValue(mockResponse);

      const request: SummarizationRequest = {
        videoData: mockVideoData,
        context: {
          direction: 'technical',
          insightDepth: 'standard'
        }
      };

      const result = await DynamicSummarizer.generateSummary(request, mockOllamaClient);

      expect(result.summary).toBe(mockResponse.response);
      expect(result.direction).toBe('technical');
      expect(result.confidence).toBeGreaterThan(0.7);
      expect(result.processingTimeMs).toBeGreaterThanOrEqual(0);
      expect(result.model).toBe('llama3:8b');
      expect(result.metadata.insightDepth).toBe('standard');
    });

    it('should handle Ollama client errors', async () => {
      mockOllamaClient.generate.mockRejectedValue(new Error('Connection failed'));

      const request: SummarizationRequest = {
        videoData: mockVideoData,
        context: {
          direction: 'educational',
          insightDepth: 'concise'
        }
      };

      await expect(DynamicSummarizer.generateSummary(request, mockOllamaClient))
        .rejects.toThrow('Summarization failed: Connection failed');
    });

    it('should use custom model when specified', async () => {
      const mockResponse = {
        response: 'Summary text...',
        done: true
      };
      mockOllamaClient.generate.mockResolvedValue(mockResponse);

      const request: SummarizationRequest = {
        videoData: mockVideoData,
        context: {
          direction: 'research',
          insightDepth: 'extended'
        },
        model: 'llama3:70b'
      };

      const result = await DynamicSummarizer.generateSummary(request, mockOllamaClient);

      expect(result.model).toBe('llama3:70b');
      expect(mockOllamaClient.generate).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'llama3:70b'
        })
      );
    });
  });

  describe('generateMultiDirectionalSummaries', () => {
    it('should generate summaries for multiple directions', async () => {
      const mockResponse = {
        response: 'Generated summary...',
        done: true,
        eval_count: 100
      };
      mockOllamaClient.generate.mockResolvedValue(mockResponse);

      const directions: SummaryDirection[] = ['technical', 'educational', 'business'];
      const baseContext = {
        insightDepth: 'standard' as const
      };

      const results = await DynamicSummarizer.generateMultiDirectionalSummaries(
        mockVideoData,
        directions,
        baseContext,
        mockOllamaClient
      );

      expect(Object.keys(results)).toHaveLength(3);
      expect(results.technical).toBeDefined();
      expect(results.educational).toBeDefined();
      expect(results.business).toBeDefined();
      expect(mockOllamaClient.generate).toHaveBeenCalledTimes(3);
    });

    it('should continue processing other directions if one fails', async () => {
      mockOllamaClient.generate
        .mockResolvedValueOnce({ response: 'Technical summary', done: true })
        .mockRejectedValueOnce(new Error('Failed'))
        .mockResolvedValueOnce({ response: 'Business summary', done: true });

      const directions: SummaryDirection[] = ['technical', 'educational', 'business'];
      const baseContext = {
        insightDepth: 'concise' as const
      };

      const results = await DynamicSummarizer.generateMultiDirectionalSummaries(
        mockVideoData,
        directions,
        baseContext,
        mockOllamaClient
      );

      expect(results.technical).toBeDefined();
      expect(results.educational).toBeUndefined();
      expect(results.business).toBeDefined();
    });
  });

  describe('refineSummaryWithFeedback', () => {
    it('should refine summary based on user feedback', async () => {
      const originalSummary = {
        summary: 'Original summary text',
        direction: 'technical' as SummaryDirection,
        confidence: 0.8,
        processingTimeMs: 3000,
        model: 'llama3:8b',
        promptVersion: '1.0.0',
        metadata: {
          temperature: 0.3,
          maxTokens: 800,
          insightDepth: 'standard'
        }
      };

      const feedback: UserFeedback = {
        liked: ['detailed explanations', 'code examples'],
        disliked: ['too theoretical'],
        customNotes: 'More practical examples please',
        rating: 4
      };

      const mockResponse = {
        response: 'Improved summary with more practical examples...',
        done: true,
        eval_count: 180
      };
      mockOllamaClient.generate.mockResolvedValue(mockResponse);

      const result = await DynamicSummarizer.refineSummaryWithFeedback(
        originalSummary,
        mockVideoData,
        feedback,
        mockOllamaClient
      );

      expect(result.summary).toBe(mockResponse.response);
      expect(result.direction).toBe('technical');
      expect(mockOllamaClient.generate).toHaveBeenCalledWith(
        expect.objectContaining({
          prompt: expect.stringContaining('More practical examples please')
        })
      );
    });
  });

  describe('recommendDirections', () => {
    it('should recommend technical direction for programming content', () => {
      const techVideoData: VideoData = {
        title: 'Advanced JavaScript Algorithms',
        channelTitle: 'Code Academy',
        description: 'Learn complex algorithms and data structures in JavaScript',
        duration: 3600,
        tags: ['javascript', 'algorithms', 'programming', 'code'],
        publishedAt: '2025-01-01T00:00:00.000Z'
      };

      const directions = DynamicSummarizer.recommendDirections(techVideoData);

      expect(directions).toContain('technical');
      expect(directions).toContain('educational'); // Also contains 'learn'
    });

    it('should recommend business direction for business content', () => {
      const businessVideoData: VideoData = {
        title: 'Startup Growth Strategies',
        channelTitle: 'Business Insights',
        description: 'How to scale your startup and increase revenue',
        duration: 2400,
        tags: ['business', 'startup', 'growth', 'strategy'],
        publishedAt: '2025-01-01T00:00:00.000Z'
      };

      const directions = DynamicSummarizer.recommendDirections(businessVideoData);

      expect(directions).toContain('business');
    });

    it('should default to personal direction if no specific indicators found', () => {
      const genericVideoData: VideoData = {
        title: 'Beautiful Nature Scenery',
        channelTitle: 'Nature Channel',
        description: 'Relaxing nature footage from around the world',
        duration: 1200,
        tags: ['nature', 'relaxation', 'scenery'],
        publishedAt: '2025-01-01T00:00:00.000Z'
      };

      const directions = DynamicSummarizer.recommendDirections(genericVideoData);

      expect(directions).toContain('personal');
    });
  });

  describe('estimateComplexity', () => {
    it('should estimate low complexity for short, simple content', () => {
      const simpleVideoData: VideoData = {
        title: 'Quick Tip',
        channelTitle: 'Tips Channel',
        description: 'A quick programming tip',
        duration: 300, // 5 minutes
        tags: ['tip'],
        publishedAt: '2025-01-01T00:00:00.000Z'
      };

      const context: SummarizationContext = {
        direction: 'personal',
        insightDepth: 'concise'
      };

      const estimate = DynamicSummarizer.estimateComplexity(simpleVideoData, context);

      expect(estimate.complexity).toBe('low');
      expect(estimate.estimatedTimeMs).toBeLessThan(8000);
    });

    it('should estimate high complexity for long, detailed content', () => {
      const complexVideoData: VideoData = {
        title: 'Deep Dive into Quantum Computing',
        channelTitle: 'Science Channel',
        description: 'Comprehensive explanation of quantum computing principles',
        transcript: 'A'.repeat(15000), // Very long transcript
        duration: 7200, // 2 hours
        tags: ['quantum', 'computing', 'science'],
        publishedAt: '2025-01-01T00:00:00.000Z'
      };

      const context: SummarizationContext = {
        direction: 'research',
        insightDepth: 'extended'
      };

      const estimate = DynamicSummarizer.estimateComplexity(complexVideoData, context);

      expect(estimate.complexity).toBe('high');
      expect(estimate.estimatedTimeMs).toBeGreaterThan(10000);
      expect(estimate.factors).toContain('Long video duration');
      expect(estimate.factors).toContain('Extensive transcript');
      expect(estimate.factors).toContain('Extended insight depth');
    });
  });
});