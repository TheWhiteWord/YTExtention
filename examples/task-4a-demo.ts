/**
 * Example Usage for Task 4a: Dynamic Summarization Engine
 * 
 * Demonstrates how to use the direction-aware summarization system
 * with user personalization capabilities.
 */

import { DynamicSummarizer, SummarizationRequest } from '../backend/src/services/dynamic-summarizer.js';
import { AIPromptTemplates, VideoData, SummarizationContext } from '../backend/src/services/ai-prompt-templates.js';

// Mock Ollama client for demonstration
class MockOllamaClient {
  async generate(request: any) {
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 100));
    
    return {
      response: `Generated ${request.metadata.insightDepth} summary for direction: ${request.prompt.includes('technical') ? 'technical' : 'educational'}. This is a comprehensive analysis of the video content focusing on the key aspects most relevant to the user's learning objectives.`,
      done: true,
      eval_count: 150,
      total_duration: 2500
    };
  }
}

async function demonstrateTask4a() {
  console.log('='.repeat(60));
  console.log('Task 4a: Dynamic Summarization Engine Demo');
  console.log('='.repeat(60));

  // Example video data
  const videoData: VideoData = {
    title: 'Advanced React Patterns and Best Practices',
    channelTitle: 'React Masters',
    description: 'Deep dive into advanced React patterns including HOCs, render props, custom hooks, and performance optimization techniques. Perfect for intermediate to advanced developers.',
    transcript: 'In this comprehensive tutorial, we will explore advanced React patterns. Starting with higher-order components, we see how they can be used to share logic between components. Next, we discuss render props pattern and its benefits over HOCs in certain scenarios...',
    duration: 3600, // 1 hour
    tags: ['react', 'javascript', 'frontend', 'patterns', 'advanced', 'performance'],
    publishedAt: '2025-01-01T10:00:00.000Z'
  };

  const ollamaClient = new MockOllamaClient();

  // Example 1: Basic Technical Summary
  console.log('\n1. Basic Technical Summary');
  console.log('-'.repeat(40));
  
  const technicalContext: SummarizationContext = {
    direction: 'technical',
    insightDepth: 'standard'
  };

  const technicalRequest: SummarizationRequest = {
    videoData,
    context: technicalContext
  };

  try {
    const technicalSummary = await DynamicSummarizer.generateSummary(technicalRequest, ollamaClient);
    console.log(`Direction: ${technicalSummary.direction}`);
    console.log(`Confidence: ${technicalSummary.confidence.toFixed(2)}`);
    console.log(`Processing Time: ${technicalSummary.processingTimeMs}ms`);
    console.log(`Summary: ${technicalSummary.summary}`);
  } catch (error) {
    console.error('Technical summary failed:', error);
  }

  // Example 2: Personalized Educational Summary
  console.log('\n2. Personalized Educational Summary');
  console.log('-'.repeat(40));

  const personalizedContext: SummarizationContext = {
    direction: 'educational',
    insightDepth: 'extended',
    userPreferences: {
      favoriteTopics: ['react', 'typescript', 'performance'],
      learningStyle: 'visual',
      experienceLevel: 'intermediate'
    }
  };

  const personalizedRequest: SummarizationRequest = {
    videoData,
    context: personalizedContext,
    model: 'llama3:8b'
  };

  try {
    const personalizedSummary = await DynamicSummarizer.generateSummary(personalizedRequest, ollamaClient);
    console.log(`Direction: ${personalizedSummary.direction}`);
    console.log(`Insight Depth: ${personalizedSummary.metadata.insightDepth}`);
    console.log(`Model: ${personalizedSummary.model}`);
    console.log(`Summary: ${personalizedSummary.summary}`);
  } catch (error) {
    console.error('Personalized summary failed:', error);
  }

  // Example 3: Multi-Directional Summaries
  console.log('\n3. Multi-Directional Summaries');
  console.log('-'.repeat(40));

  const baseContext = {
    insightDepth: 'concise' as const
  };

  try {
    const multiSummaries = await DynamicSummarizer.generateMultiDirectionalSummaries(
      videoData,
      ['technical', 'educational', 'business'],
      baseContext,
      ollamaClient
    );

    Object.entries(multiSummaries).forEach(([direction, summary]) => {
      console.log(`\n${direction.toUpperCase()} Summary:`);
      console.log(`Confidence: ${summary.confidence.toFixed(2)}`);
      console.log(`Summary: ${summary.summary.substring(0, 100)}...`);
    });
  } catch (error) {
    console.error('Multi-directional summaries failed:', error);
  }

  // Example 4: Direction Recommendations
  console.log('\n4. Direction Recommendations');
  console.log('-'.repeat(40));

  const recommendedDirections = DynamicSummarizer.recommendDirections(videoData);
  console.log('Recommended directions based on content analysis:');
  recommendedDirections.forEach((direction, index) => {
    console.log(`${index + 1}. ${direction}`);
  });

  // Example 5: Complexity Estimation
  console.log('\n5. Complexity Estimation');
  console.log('-'.repeat(40));

  const complexity = DynamicSummarizer.estimateComplexity(videoData, technicalContext);
  console.log(`Complexity: ${complexity.complexity}`);
  console.log(`Estimated Time: ${complexity.estimatedTimeMs}ms`);
  console.log('Contributing Factors:');
  complexity.factors.forEach((factor, index) => {
    console.log(`  ${index + 1}. ${factor}`);
  });

  // Example 6: Prompt Template Generation
  console.log('\n6. Prompt Template System');
  console.log('-'.repeat(40));

  const businessContext: SummarizationContext = {
    direction: 'business',
    insightDepth: 'standard',
    userPreferences: {
      favoriteTopics: ['entrepreneurship', 'scaling'],
      experienceLevel: 'advanced'
    }
  };

  const prompt = AIPromptTemplates.generatePrompt(videoData, businessContext);
  console.log('Generated Business Analysis Prompt:');
  console.log(prompt.substring(0, 300) + '...');

  console.log('\n='.repeat(60));
  console.log('Task 4a Demo Complete!');
  console.log('='.repeat(60));
}

// Run the demonstration
if (import.meta.url === `file://${process.argv[1]}`) {
  demonstrateTask4a().catch(console.error);
}

export { demonstrateTask4a };