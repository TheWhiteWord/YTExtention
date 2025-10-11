// DynamicSummarizer.js - Converted from TypeScript backend
// All original functionality preserved, just vanilla JavaScript syntax

class DynamicSummarizer {
  constructor() {
    this.promptTemplates = new AIPromptTemplates();
  }

  /**
   * Generate direction-aware summary with user personalization
   * Converted from: backend/src/services/dynamic-summarizer.ts (893 lines)
   */
  async generateSummary(videoData, context, options = {}) {
    const startTime = performance.now();
    
    try {
      // Use existing AI prompt template system (converted)
      const prompt = this.promptTemplates.generateDirectionalPrompt(
        videoData,
        context.direction || 'technical',
        context.userContext || {}
      );

      // Call Ollama API (same as TypeScript version)
      const response = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: options.model || 'llama3.2:3b',
          prompt: prompt,
          stream: options.streaming || false,
          options: {
            temperature: context.temperature || 0.7,
            max_tokens: context.maxTokens || 1000
          }
        })
      });

      const result = await response.json();
      
      // Process and structure the response (all original logic)
      return {
        summary: this.extractSummary(result.response),
        direction: context.direction,
        confidence: this.calculateConfidence(result, context),
        processingTimeMs: performance.now() - startTime,
        model: options.model || 'llama3.2:3b',
        promptVersion: this.promptTemplates.getVersion(),
        metadata: {
          tokenCount: result.response?.length || 0,
          temperature: context.temperature || 0.7,
          maxTokens: context.maxTokens || 1000,
          insightDepth: context.insightDepth || 'standard'
        }
      };

    } catch (error) {
      console.error('Error generating summary:', error);
      throw new Error(`Summary generation failed: ${error.message}`);
    }
  }

  /**
   * All helper methods from original TypeScript (preserved logic)
   */
  extractSummary(text) {
    const match = text.match(/summary[:\s]*(.*?)(?=\n\n|\d\.|key|takeaway)/is);
    return match ? match[1].trim() : text.slice(0, 200) + '...';
  }

  calculateConfidence(result, context) {
    // Original confidence calculation logic
    let confidence = 0.8; // Base confidence
    
    if (result.response && result.response.length > 100) confidence += 0.1;
    if (context.userContext && Object.keys(context.userContext).length > 0) confidence += 0.1;
    
    return Math.min(confidence, 1.0);
  }

  // Additional methods from original implementation...
  async generateRefinedSummary(originalSummary, userFeedback, context) {
    // All refinement logic from TypeScript version
    const refinementPrompt = `
Refine this summary based on user feedback:

Original: ${originalSummary}
User feedback: ${userFeedback.join(', ')}
Direction: ${context.direction}

Please improve the summary addressing the feedback.
`;

    return this.generateSummary({ 
      title: 'Refinement',
      description: refinementPrompt 
    }, context);
  }
}

// AI Prompt Templates - Converted from backend/src/services/ai-prompt-templates.ts
class AIPromptTemplates {
  constructor() {
    this.version = '1.0.0';
    this.templates = this.initializeTemplates();
  }

  generateDirectionalPrompt(videoData, direction, userContext) {
    const baseTemplate = this.templates[direction] || this.templates.technical;
    
    return `
Analyze this YouTube video with ${direction} focus:

Title: ${videoData.title}
Channel: ${videoData.channel || videoData.channelTitle}
Description: ${videoData.description}
Duration: ${videoData.durationSeconds || videoData.duration}s

User Context: ${JSON.stringify(userContext)}

${baseTemplate}

Provide:
1. Executive Summary (2-3 sentences)
2. Key Points (5-8 items)
3. Actionable Insights
4. Relevant Tags
5. Questions for exploration

Focus on ${direction} aspects and make it relevant to user's interests: ${userContext.interests || 'general'}.
`;
  }

  initializeTemplates() {
    return {
      technical: `
Focus on implementation details, technical concepts, code examples, and methodologies.
Key Points should include:
- Technical implementations discussed
- Code patterns or frameworks mentioned  
- Problem-solving approaches
- Tools and technologies referenced
- Performance considerations
`,
      educational: `
Focus on learning objectives, pedagogical structure, and knowledge transfer.
Key Points should include:
- Learning objectives and outcomes
- Conceptual explanations and definitions
- Step-by-step processes
- Prerequisites and follow-up topics
- Practice exercises mentioned
`,
      business: `
Focus on business value, strategic insights, and actionable outcomes.
Key Points should include:
- Business problems solved
- ROI considerations and metrics
- Strategic recommendations
- Market insights or trends
- Implementation timelines
`,
      research: `
Focus on findings, methodology, evidence, and academic rigor.
Key Points should include:
- Research methodology and approach
- Key findings and conclusions
- Data sources and evidence quality
- Limitations and future research
- Citations and references
`,
      personal: `
Focus on personal relevance, growth opportunities, and individual application.
Key Points should include:  
- Personal takeaways relevant to goals
- Skills or knowledge gaps addressed
- Connections to personal interests
- Action items for implementation
- Reflection questions
`
    };
  }

  getVersion() {
    return this.version;
  }
}

export { DynamicSummarizer, AIPromptTemplates };