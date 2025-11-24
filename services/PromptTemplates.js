// PromptTemplates.js - Lean prompt templates for category and tag generation
// Clean implementation: Only what's actively used by AICoordinator

/**
 * PromptTemplates - Category and Tag Generation Prompts
 * 
 * Provides prompts for:
 * - Category classification (single category selection)
 * - Tag generation (multiple relevant tags)
 * - Response parsing (category/tags from AI output)
 * - Regeneration with user feedback
 * - Feedback validation and intent extraction
 */
class PromptTemplates {
  constructor() {
    this.version = '3.0.0'; // Clean version post-T053
  }

  /**
   * Generate category classification prompt
   * Returns a single category name based on video content
   */
  generateCategoryPrompt(videoData, context = {}) {
    const existingCategories = context.existingCategories || [];
    const previousSummary = context.summary || '';
    
    let prompt = `You are an expert content classifier. Analyze this YouTube video and select or suggest ONE most appropriate category.

**Title**: ${videoData.title}
**Channel**: ${videoData.channelTitle || videoData.channel || 'Unknown'}`;

    if (videoData.durationSeconds || videoData.duration) {
      prompt += `
**Duration**: ${this.formatDuration(videoData.durationSeconds || videoData.duration)}`;
    }

    if (videoData.description) {
      const desc = videoData.filteredDescription || videoData.description;
      prompt += `
**Description**: ${desc.slice(0, 400)}${desc.length > 400 ? '...' : ''}`;
    }

    if (previousSummary) {
      prompt += `

**AI Summary**: ${previousSummary}`;
    }

    if (existingCategories.length > 0) {
      prompt += `

## Existing Categories (Prefer these if applicable)
${existingCategories.map(cat => `- ${cat}`).join('\n')}`;
    }

    prompt += `

## Task
Select ONE category that best describes this video's primary topic/domain.

**Rules**:
1. If the video clearly fits one of the existing categories, use that exact name
2. If none fit well, suggest a NEW category name (1-3 words, capitalize first letter)
3. Categories should be broad domains (e.g., "Programming", "Science", "Business")
4. Avoid overly specific categories (bad: "React Hooks Tutorial", good: "Web Development")
5. Output ONLY the category name, nothing else

**Output Format**: Single category name only (e.g., "Data Science" or "Product Management")

Category:`;

    return prompt;
  }

  /**
   * Generate tag generation prompt
   * Returns JSON array of relevant tags
   */
  generateTagsPrompt(videoData, context = {}) {
    const previousSummary = context.summary || '';
    const category = context.category || '';
    const existingTags = context.existingTags || [];
    const userTags = context.userTags || [];
    const suggestedTags = context.suggestedTags || [];
    const maxTags = context.maxTags || 10;
    
    let prompt = `You are an expert content tagger. Analyze this YouTube video and generate relevant, specific tags.

**Title**: ${videoData.title}
**Channel**: ${videoData.channelTitle || videoData.channel || 'Unknown'}`;

    if (videoData.durationSeconds || videoData.duration) {
      prompt += `
**Duration**: ${this.formatDuration(videoData.durationSeconds || videoData.duration)}`;
    }

    if (videoData.description) {
      const desc = videoData.filteredDescription || videoData.description;
      prompt += `
**Description**: ${desc.slice(0, 400)}${desc.length > 400 ? '...' : ''}`;
    }

    if (previousSummary) {
      prompt += `

**AI Summary**: ${previousSummary}`;
    }

    if (category) {
      prompt += `

**Category**: ${category}`;
    }

    if (userTags.length > 0) {
      prompt += `

**User-Provided Tags** (MUST include these): ${userTags.join(', ')}`;
    }

    if (suggestedTags.length > 0) {
      prompt += `

**Hashtags from Description** (consider as hints, not required): ${suggestedTags.join(', ')}`;
    }

    if (existingTags.length > 0) {
      prompt += `

## Commonly Used Tags (Prefer these when relevant)
${existingTags.slice(0, 50).join(', ')}`;
    }

    prompt += `

## Task
Generate ${maxTags} highly relevant tags for this video.

**Rules**:
1. Tags should be specific and searchable (e.g., "machine-learning", "react-hooks", "agile-methodology")
2. Use lowercase with hyphens for multi-word tags (e.g., "data-visualization", not "Data Visualization")
3. Prefer existing tags when they match the content
4. Include technical terms, tools, frameworks, concepts, or methodologies mentioned
5. Avoid generic tags (bad: "video", "content", "tutorial") unless they're domain-specific (good: "tutorial-series")
6. Include difficulty level if clear (e.g., "beginner-friendly", "advanced-concepts")
7. Maximum 50 characters per tag
8. Do NOT duplicate user-provided tags
9. Use hashtags from description as hints but adapt based on actual content

**Tag Priority**:
- User-provided tags: MUST include (user's explicit choice)
- Hashtags from description: Consider as hints (may be relevant, may be promotional)
- Content-based tags: Analyze summary, title, category to find the best tags
- Existing tags: Reuse when they match (consistency across library)

**Output Format**: Valid JSON array only, no markdown, no explanation

Example: ["machine-learning", "python", "scikit-learn", "classification", "beginner-friendly"]

Tags:`;

    return prompt;
  }

  /**
   * Generate regeneration prompt with user feedback
   * Regenerates category or tags based on feedback
   */
  generateRegenerationPrompt(fieldName, videoData, currentValue, feedback, context = {}) {
    const summary = context.summary || '';
    const category = context.category || '';
    
    // Parse feedback intent
    let intentGuidance = '';
    const validation = this.validateFeedback(feedback);
    if (validation.valid && validation.intent) {
      intentGuidance = this._generateIntentGuidance(validation.intent);
    }
    
    let prompt = `You are an expert content analyst. The user has requested regeneration of the "${fieldName}" field with specific feedback.

**Title**: ${videoData.title}
**Channel**: ${videoData.channelTitle || videoData.channel || 'Unknown'}`;

    if (videoData.description) {
      const desc = videoData.filteredDescription || videoData.description;
      prompt += `
**Description**: ${desc.slice(0, 300)}${desc.length > 300 ? '...' : ''}`;
    }

    if (summary && fieldName !== 'summary') {
      prompt += `

**Current Summary**: ${summary}`;
    }

    if (category && fieldName !== 'category') {
      prompt += `

**Current Category**: ${category}`;
    }

    prompt += `

## Current ${fieldName.charAt(0).toUpperCase() + fieldName.slice(1)}
${typeof currentValue === 'object' ? JSON.stringify(currentValue, null, 2) : currentValue}

## User Feedback
${feedback}`;

    if (intentGuidance) {
      prompt += `

## Interpretation
${intentGuidance}`;
    }

    prompt += `

## Task
Regenerate the ${fieldName} field based on the user's feedback while maintaining accuracy to the video content.
`;

    // Field-specific instructions
    if (fieldName === 'category') {
      const existingCategories = context.existingCategories || [];
      if (existingCategories.length > 0) {
        prompt += `
**Existing Categories**: ${existingCategories.join(', ')}

`;
      }
      prompt += `**Output Requirements**:
- ONE category name that addresses the user's feedback
- Prefer existing categories if applicable
- Output ONLY the category name, nothing else

Improved Category:`;
    } else if (fieldName === 'tags') {
      const existingTags = context.existingTags || [];
      const maxTags = context.maxTags || 10;
      if (existingTags.length > 0) {
        prompt += `
**Commonly Used Tags**: ${existingTags.slice(0, 50).join(', ')}

`;
      }
      prompt += `**Output Requirements**:
- ${maxTags} tags that address the user's feedback
- Use lowercase with hyphens for multi-word tags
- Output valid JSON array only: ["tag1", "tag2", ...]

Improved Tags:`;
    }

    return prompt;
  }

  /**
   * Generate intent classification prompt
   * Classifies user message into one of: retrieval, crud, exploration, conversation, save-study
   */
  generateIntentClassificationPrompt(userMessage, context = {}) {
    const contextItems = context.items || [];
    const hasContext = contextItems.length > 0;
    const history = context.messages || [];
    const lastAiMessage = history.length > 0 && history[history.length - 1].role === 'assistant' 
      ? history[history.length - 1].content 
      : null;
    
    return `You are an intent classifier for a YouTube AI Assistant.
Classify the user's message into exactly one of these categories:

1. **retrieval**: User wants to find videos or studies (e.g., "find videos about X", "search for Y", "show me Z")
2. **crud**: User wants to modify library data (e.g., "tag this as X", "delete this", "add to collection", "update notes", "save this note")
3. **exploration**: User wants to explore the library (e.g., "what have I watched?", "recommend something", "what am I missing?")
4. **save-study**: User explicitly wants to save the current conversation as a study (e.g., "save this as a study", "create a study from this")
5. **conversation**: General chat, questions about attached context, or anything else (e.g., "explain this", "how does X work?", "hello")

**Context**:
- Attached Items: ${hasContext ? `${contextItems.length} items` : 'None'}
- User Message: "${userMessage}"
${lastAiMessage ? `- Last AI Message: "${lastAiMessage.slice(0, 200)}..."` : ''}

**Rules**:
- If the user asks to "find", "search", "show", "get" videos/content -> **retrieval**
- If the user asks to "tag", "delete", "add to", "remove", "update" -> **crud**
- If the user confirms a pending action (e.g., "yes", "save it", "do it") after the AI proposed a change -> **crud**
- If the user asks about "unwatched", "stats", "recommendations", "gaps" -> **exploration**
- If the user explicitly says "save study" or "create study" -> **save-study**
- If the user asks a question about the content of attached videos -> **conversation**
- If the user asks a general knowledge question -> **conversation**
- Default to **conversation** if unsure.

**Output Format**:
Return ONLY a JSON object with "type" and "confidence" (0.0-1.0).
Example: {"type": "retrieval", "confidence": 0.95}

Classification:`;
  }

  /**
   * Parse category response from AI model
   * Extracts clean category name from potentially messy output
   */
  parseCategoryResponse(response) {
    if (!response || typeof response !== 'string') {
      throw new Error('Invalid category response: empty or non-string');
    }

    let cleaned = response.trim();
    
    // Remove thinking blocks
    const thinkRegex = /<think>[\s\S]*?<\/think>\s*/gi;
    cleaned = cleaned.replace(thinkRegex, '');
    
    // Extract content after "Category:" prefix
    const categoryMatch = cleaned.match(/Category:\s*([^\n]+)/i);
    if (categoryMatch) {
      cleaned = categoryMatch[1];
    }
    
    // Clean up response
    let category = cleaned
      .replace(/<\/?[^>]+(>|$)/g, '')     // Remove XML/HTML tags
      .replace(/^["']|["']$/g, '')        // Remove quotes
      .replace(/\*\*/g, '')               // Remove markdown bold
      .replace(/^-\s*/, '')               // Remove leading dash
      .split('\n')[0]                     // Take first line only
      .trim();

    // Validate
    if (!category || category.length === 0 || /^\s+$/.test(category)) {
      throw new Error('Invalid category response: empty or whitespace-only');
    }

    if (category.length > 100) {
      throw new Error(`Category name too long: ${category.length} characters (max 100)`);
    }

    // Capitalize first letter of each word
    category = category
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');

    return category;
  }

  /**
   * Parse tags response from AI model
   * Handles both JSON array and comma-separated formats
   */
  parseTagsResponse(response, maxTags = 20) {
    if (!response || typeof response !== 'string') {
      throw new Error('Invalid tags response: empty or non-string');
    }

    let tags = [];
    
    // Remove thinking blocks
    let cleaned = response.trim();
    const thinkRegex = /<think>[\s\S]*?<\/think>\s*/gi;
    cleaned = cleaned.replace(thinkRegex, '');

    // Try parsing as JSON first
    try {
      cleaned = cleaned
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/, '')
        .replace(/```\s*$/, '')
        .replace(/^Tags:\s*/i, '');
      
      const jsonMatch = cleaned.match(/\[\s*["'][^\]]+\]/g);
      if (jsonMatch) {
        cleaned = jsonMatch[0];
      }

      const parsed = JSON.parse(cleaned);
      
      if (Array.isArray(parsed)) {
        tags = parsed.filter(tag => typeof tag === 'string' && tag.trim().length > 0);
      } else {
        throw new Error('JSON response is not an array');
      }
    } catch (jsonError) {
      // Fallback: parse as comma-separated or line-separated list
      tags = response
        .replace(/^Tags:\s*/i, '')
        .replace(/^\[|\]$/g, '')
        .replace(/["']/g, '')
        .split(/[,\n]/)
        .map(tag => tag.trim())
        .filter(tag => tag.length > 0);
    }

    // Normalize tags
    tags = tags.map(tag => {
      return tag
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .slice(0, 50);
    }).filter(tag => {
      // Filter out reasoning words and invalid tags
      const reasoningWords = [
        'think', 'okay', 'first', 'also', 'so', 'but', 'and', 'the', 
        'lets', 'ill', 'i-need', 'maybe', 'which-might', 'not-sure',
        'user-wants', 'make-sure', 'follow-that', 'see-what'
      ];
      
      if (tag.length > 40) return false;
      
      for (const word of reasoningWords) {
        if (tag === word || tag.startsWith(word + '-')) {
          return false;
        }
      }
      
      if (tag.includes('tackle-this') || 
          tag.includes('need-to') || 
          tag.includes('make-sure') ||
          tag.includes('i-') ||
          tag.includes('might-be') ||
          tag.includes('not-sure')) {
        return false;
      }
      
      return tag.length > 2;
    });

    // Remove duplicates
    tags = [...new Set(tags)];

    // Enforce max tags limit
    if (tags.length > maxTags) {
      tags = tags.slice(0, maxTags);
    }

    if (tags.length === 0) {
      throw new Error('No valid tags extracted from response');
    }

    return tags;
  }

  /**
   * Validate regeneration feedback
   * Ensures feedback is constructive and not empty
   */
  validateFeedback(feedback) {
    if (!feedback || typeof feedback !== 'string') {
      return {
        valid: false,
        error: 'Feedback must be a non-empty string',
        suggestion: 'Try: "Make this more detailed" or "Focus on technical aspects"'
      };
    }

    const trimmed = feedback.trim();
    
    if (trimmed.length < 10) {
      return {
        valid: false,
        error: 'Feedback too short (minimum 10 characters)',
        suggestion: 'Provide more context. Example: "Add more details about the implementation"'
      };
    }

    if (trimmed.length > 2000) {
      return {
        valid: false,
        error: 'Feedback too long (maximum 2000 characters)',
        suggestion: 'Keep it concise and focused on specific improvements'
      };
    }

    // Check for vague feedback
    const vaguePhrases = ['make it better', 'improve this', 'fix it', 'change it'];
    if (vaguePhrases.some(phrase => trimmed.toLowerCase() === phrase)) {
      return {
        valid: false,
        error: 'Feedback too vague',
        suggestion: 'Be specific. Example: "Include more code examples" or "Shorten to 2-3 sentences"'
      };
    }

    return {
      valid: true,
      feedback: trimmed,
      intent: this.extractFeedbackIntent(trimmed)
    };
  }

  /**
   * Extract intent from natural language feedback
   * Parses feedback to identify user's intent (expand, shorten, refocus, etc.)
   */
  extractFeedbackIntent(feedback) {
    if (!feedback || typeof feedback !== 'string') {
      return { type: 'unknown', details: null };
    }

    const lower = feedback.toLowerCase().trim();
    const scores = {};
    
    const patterns = {
      incorrect: ['wrong', 'incorrect', 'mistake', 'error', 'fix it', 'not about'],
      missing: ['missing', 'forgot', 'omitted', "didn't mention"],
      shorten: ['shorter', 'brief', 'concise', 'summarize', 'reduce', 'less', 'too long'],
      technical: ['technical', 'code', 'implementation', 'programming', 'developer', 'engineering'],
      simplify: ['simpl', 'easier', 'beginner', 'basic', 'layman', 'explain like', 'eli5'],
      business: ['business', 'roi', 'value', 'strategic', 'market', 'revenue', 'cost'],
      academic: ['academic', 'research', 'scholarly', 'evidence', 'study', 'paper'],
      refocus: ['focus on', 'focus more', 'emphasize', 'highlight', 'prioritize', 'concentrate on'],
      tone: ['tone', 'style', 'voice', 'formal', 'casual', 'professional'],
      restructure: ['reorganize', 'restructure', 'reorder', 'different structure'],
      expand: ['more', 'expand', 'elaborate', 'detail', 'deeper', 'longer', 'comprehensive'],
      add: ['add', 'include']
    };

    // Score each intent type
    for (const [intentType, keywords] of Object.entries(patterns)) {
      let score = 0;
      for (const keyword of keywords) {
        if (lower.includes(keyword)) {
          score += keyword.length;
        }
      }
      if (score > 0) {
        scores[intentType] = score;
      }
    }

    // Disambiguate "add" based on context
    if (scores.add) {
      if (scores.missing) {
        scores.missing += scores.add / 2;
      } else if (scores.expand) {
        scores.expand += scores.add / 2;
      } else if (scores.technical) {
        scores.technical += scores.add / 2;
      } else {
        delete scores.add;
      }
    }

    // Find highest scoring intent
    let bestIntent = 'refine';
    let bestScore = 0;
    
    for (const [intentType, score] of Object.entries(scores)) {
      if (intentType !== 'add' && score > bestScore) {
        bestScore = score;
        bestIntent = intentType;
      }
    }

    if (bestScore === 0) {
      return {
        type: 'refine',
        details: feedback,
        confidence: 0.5
      };
    }

    return {
      type: bestIntent,
      details: this._extractIntentDetails(feedback, bestIntent),
      confidence: Math.min(0.95, 0.6 + (bestScore / 50))
    };
  }

  /**
   * Get helpful feedback examples for users
   */
  getFeedbackExamples(fieldName) {
    const examples = {
      category: [
        'This is too broad, be more specific',
        'Choose a more technical category',
        'This should be under "Business" not "Technology"',
        'Pick a category that focuses on the learning aspect',
        'Use a more general category',
        'Create a new category for this topic'
      ],
      tags: [
        'Add more technical tags about frameworks used',
        'Include tags for difficulty level (beginner/advanced)',
        'Add domain-specific tags for the industry',
        'Remove generic tags, keep specific ones',
        'Add tags for the programming languages mentioned',
        'Include tags about the video format (tutorial, demo, etc.)'
      ]
    };

    return examples[fieldName] || [
      'Be more specific',
      'Add more detail',
      'Make it shorter',
      'Focus on different aspects'
    ];
  }

  // ==================== HELPER METHODS ====================

  /**
   * Format duration in HH:MM:SS or MM:SS
   */
  formatDuration(seconds) {
    if (!seconds) return 'Unknown duration';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    } else {
      return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
  }

  /**
   * Get version
   */
  getVersion() {
    return this.version;
  }

  /**
   * Extract specific details for intent type
   * @private
   */
  _extractIntentDetails(feedback, intentType) {
    const lower = feedback.toLowerCase();

    // Extract quoted phrases
    const quotedMatches = feedback.match(/["']([^"']+)["']/g);
    if (quotedMatches) {
      return quotedMatches.map(m => m.replace(/["']/g, ''));
    }

    // Extract topics after key phrases
    const topicMatch = lower.match(/(?:focus on|about|regarding|emphasize|include)\s+([\w\s,]+?)(?:\.|$|,)/i);
    if (topicMatch) {
      return topicMatch[1].trim();
    }

    return feedback;
  }

  /**
   * Generate intent-based guidance for AI
   * @private
   */
  _generateIntentGuidance(intent) {
    const guidance = {
      expand: 'User wants MORE detail. Increase length by 50-100%, add specific examples, elaborate on concepts.',
      shorten: 'User wants LESS detail. Reduce length by 30-50%, keep only essential information, remove tangents.',
      technical: 'User wants TECHNICAL focus. Add technical terms, mention tools/frameworks, include implementation details.',
      simplify: 'User wants SIMPLER language. Remove jargon, explain concepts clearly, assume beginner audience.',
      business: 'User wants BUSINESS focus. Emphasize value, ROI, strategic implications, market relevance.',
      academic: 'User wants ACADEMIC focus. Add research context, cite methodologies, emphasize evidence quality.',
      refocus: 'User wants DIFFERENT focus. Shift emphasis to topics mentioned in feedback.',
      missing: 'User identifies MISSING content. Add the mentioned elements explicitly.',
      incorrect: 'User identifies ERRORS. Fix the specific issues mentioned while keeping rest intact.',
      tone: 'User wants different TONE/STYLE. Adjust formality, voice, or presentation style.',
      restructure: 'User wants different STRUCTURE. Reorganize information with different flow/order.',
      refine: 'User wants GENERAL refinement. Improve quality while addressing specific points in feedback.'
    };

    return guidance[intent.type] || 'Address the user\'s specific concerns in the feedback.';
  }
}

export { PromptTemplates };
