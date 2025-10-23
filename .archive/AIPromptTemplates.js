// AIPromptTemplates.js - Converted from TypeScript (613 lines preserved)
// Direction-aware prompts for different types of video content analysis

class AIPromptTemplates {
  constructor() {
    this.version = '2.0.0';
    this.templates = this.initializeDirectionalTemplates();
    this.refinementTemplates = this.initializeRefinementTemplates();
  }

  /**
   * Generate unified summary prompt (T053 - content-focused, no direction)
   * @param {Object} videoData - Video metadata
   * @param {Object} options - { type: 'simple'|'chapter'|'chunk', title, context }
   * @returns {string} Unified summary prompt
   */
  generateUnifiedSummaryPrompt(videoData, options = {}) {
    const { type = 'simple', title, context } = options;
    
    let prompt = `You are an expert content analyst. Create a clear, content-focused summary of this video.

`;

    // Add video context
    if (type === 'chapter' && title) {
      prompt += `**Chapter**: ${title}
`;
    } else if (type === 'chunk' && context) {
      prompt += `**Context**: ${context}
`;
    }
    
    prompt += `**Title**: ${videoData.title || 'Untitled'}
`;
    
    if (videoData.channelTitle || videoData.channel) {
      prompt += `**Channel**: ${videoData.channelTitle || videoData.channel}
`;
    }
    
    if (videoData.description) {
      const desc = videoData.filteredDescription || videoData.description;
      prompt += `**Description**: ${desc.slice(0, 400)}${desc.length > 400 ? '...' : ''}
`;
    }
    
    prompt += `
## Task: Create a Unified Summary

Focus on these aspects (adapt based on actual content):

**Core Content**: What is this video about? What's the main topic?
**Key Concepts**: Main ideas, techniques, or principles covered
**Target Audience**: Who would benefit from watching this?
**Value**: What will viewers learn or gain?
**Details**: Specific examples, tools, frameworks, or resources mentioned

**Requirements**:
- 3-5 sentences total
- Content-focused (no forced style or direction)
- Clear and concise
- Based on actual video content
- Extract key points naturally

Summary:`;

    return prompt;
  }

  /**
   * Generate direction-aware prompt for video analysis
   * @deprecated Use generateUnifiedSummaryPrompt for new summaries (T053)
   * Kept for backward compatibility with old video entries
   */
  generateDirectionalPrompt(videoData, direction = 'technical', userContext = {}) {
    const template = this.templates[direction] || this.templates.technical;
    
    // Build comprehensive context (from original TypeScript)
    const context = {
      video: this.formatVideoContext(videoData),
      user: this.formatUserContext(userContext),
      direction: direction,
      timestamp: new Date().toISOString()
    };

    // Use original template logic
    return this.buildPrompt(template, context);
  }

  /**
   * All directional templates from TypeScript version (preserved exactly)
   * @deprecated Directional templates kept for backward compatibility only
   * Use generateUnifiedSummaryPrompt() for new summaries (T053)
   */
  initializeDirectionalTemplates() {
    return {
      technical: {
        systemPrompt: `You are an expert technical analyst specializing in software development, engineering concepts, and implementation details. Focus on technical depth, code examples, methodologies, and practical implementation insights.`,
        
        userPromptTemplate: `Analyze this technical YouTube video with focus on implementation and engineering concepts:

{video.contextBlock}

## Analysis Requirements - TECHNICAL FOCUS

### 1. Technical Summary (3-4 sentences)
- Core technical concepts covered
- Implementation approaches discussed  
- Key technologies or frameworks mentioned
- Technical problem being solved

### 2. Implementation Insights (5-7 key points)
- Specific technical implementations discussed
- Code patterns, frameworks, or libraries mentioned
- Architecture decisions and trade-offs
- Performance considerations or optimizations
- Best practices or anti-patterns highlighted
- Tools and development environment details
- Debugging or troubleshooting techniques

### 3. Technical Depth Assessment
- Beginner | Intermediate | Advanced | Expert level content
- Prerequisites: What technical knowledge is assumed
- Complexity: How deep does it go into implementation

### 4. Actionable Technical Items
- Code examples or patterns to implement
- Tools or libraries to explore
- Technical skills to develop
- Follow-up implementation tasks

### 5. Developer-Focused Tags (6-8 tags)
Focus on: programming languages, frameworks, concepts, tools, methodologies

### 6. Technical Questions for Deeper Learning
- Implementation challenges to explore
- Architecture decisions to investigate
- Performance optimizations to research
- Related technical concepts to study

{user.personalization}

Prioritize technical accuracy, implementation details, and practical developer value.`,
        
        maxTokens: 1200,
        temperature: 0.3 // Lower for more precise technical content
      },

      educational: {
        systemPrompt: `You are a master educator specializing in learning design and knowledge transfer. Focus on pedagogical structure, learning objectives, and educational value for skill development.`,
        
        userPromptTemplate: `Analyze this educational YouTube video with focus on learning outcomes and pedagogical structure:

{video.contextBlock}

## Analysis Requirements - EDUCATIONAL FOCUS

### 1. Learning Summary (3-4 sentences)
- Primary learning objectives achieved
- Teaching methodology and approach used
- Target audience and skill level
- Educational value and knowledge transfer

### 2. Educational Structure Analysis (5-7 key points)
- Learning objectives clearly stated or implicit
- Conceptual progression and scaffolding
- Examples, demonstrations, and practice exercises
- Assessment opportunities or knowledge checks
- Prerequisites and foundational concepts required
- Connections to broader curriculum or learning paths
- Teaching techniques and engagement strategies

### 3. Pedagogical Assessment
- Teaching effectiveness and clarity
- Engagement level and motivation techniques
- Accessibility for different learning styles
- Pacing and information density

### 4. Learning Action Items
- Key concepts to master
- Practice exercises or projects to complete
- Supplementary resources to explore
- Skills to develop or strengthen

### 5. Educational Tags (6-8 tags)
Focus on: subjects, skills, learning levels, teaching methods, educational goals

### 6. Learning Extension Questions
- Deeper concepts to explore
- Related subjects or skills to study
- Practical applications to investigate
- Assessment methods to validate learning

{user.personalization}

Emphasize learning outcomes, skill development, and educational progression.`,
        
        maxTokens: 1200,
        temperature: 0.4
      },

      business: {
        systemPrompt: `You are a strategic business analyst specializing in organizational strategy, market dynamics, and operational excellence. Focus on business value, ROI, strategic implications, and actionable business insights.`,
        
        userPromptTemplate: `Analyze this business-focused YouTube video with emphasis on strategic value and organizational impact:

{video.contextBlock}

## Analysis Requirements - BUSINESS FOCUS

### 1. Business Summary (3-4 sentences)
- Core business problems addressed
- Strategic opportunities or challenges discussed
- Market implications and competitive landscape
- Value proposition and business outcomes

### 2. Strategic Business Insights (5-7 key points)
- Business problems solved or opportunities identified
- ROI considerations, metrics, and financial impact
- Strategic recommendations and decision frameworks
- Market trends, competitive analysis, or industry insights
- Implementation timelines, resources, and organizational requirements
- Risk factors, challenges, and mitigation strategies
- Success metrics and performance indicators

### 3. Business Impact Assessment
- Strategic importance: Low | Medium | High | Critical
- Implementation complexity and organizational readiness
- Expected timeline and resource requirements
- Stakeholder impact and change management needs

### 4. Business Action Items
- Strategic decisions to make
- Processes or systems to implement
- Metrics to track and analyze
- Stakeholder communications required

### 5. Business-Focused Tags (6-8 tags)
Focus on: strategy, operations, markets, leadership, performance, growth, efficiency

### 6. Strategic Questions for Business Development
- Market opportunities to explore
- Competitive strategies to investigate
- Operational improvements to implement
- Strategic partnerships or investments to consider

{user.personalization}

Prioritize business value creation, strategic alignment, and measurable outcomes.`,
        
        maxTokens: 1200,
        temperature: 0.4
      },

      research: {
        systemPrompt: `You are a rigorous academic researcher specializing in evidence-based analysis and scholarly investigation. Focus on methodology, evidence quality, research rigor, and academic value.`,
        
        userPromptTemplate: `Analyze this research-oriented YouTube video with focus on academic rigor and evidence-based insights:

{video.contextBlock}

## Analysis Requirements - RESEARCH FOCUS

### 1. Research Summary (3-4 sentences)
- Primary research questions or hypotheses addressed
- Methodology and investigative approach used
- Key findings and evidence quality
- Academic or scientific contribution

### 2. Research Analysis (5-7 key points)
- Research methodology and experimental design
- Evidence quality, data sources, and sample sizes
- Key findings, results, and statistical significance
- Limitations, biases, and methodological considerations
- Peer review status and academic credibility
- Connections to existing literature and research
- Implications for future research directions

### 3. Academic Rigor Assessment
- Evidence quality: Anecdotal | Observational | Experimental | Meta-analysis
- Methodological soundness and research design
- Replicability and generalizability of findings
- Citation quality and academic sourcing

### 4. Research Action Items
- Primary sources and papers to review
- Methodologies to understand or replicate
- Data sources to investigate
- Research questions to explore further

### 5. Academic Tags (6-8 tags)
Focus on: disciplines, methodologies, research areas, theories, evidence types

### 6. Research Extension Questions
- Follow-up studies to investigate
- Methodological improvements to explore
- Related research areas to examine
- Theoretical frameworks to understand

{user.personalization}

Emphasize evidence quality, methodological rigor, and academic contribution.`,
        
        maxTokens: 1200,
        temperature: 0.2 // Lowest for precise academic analysis
      },

      personal: {
        systemPrompt: `You are a personalized learning companion specializing in individual growth and practical application. Focus on personal relevance, skill development, and actionable insights tailored to individual goals and interests.`,
        
        userPromptTemplate: `Analyze this YouTube video with focus on personal growth and individual application:

{video.contextBlock}

## Analysis Requirements - PERSONAL FOCUS

### 1. Personal Relevance Summary (3-4 sentences)
- How this content relates to personal goals: {user.goals}
- Connections to existing interests: {user.interests}
- Personal growth opportunities identified
- Individual application potential

### 2. Personal Development Insights (5-7 key points)
- Skills or knowledge directly applicable to personal goals
- Mindset shifts or perspective changes offered
- Practical techniques or methods for personal implementation
- Connections to existing personal interests and projects
- Challenges or obstacles that resonate personally
- Growth opportunities for skill development
- Inspiration or motivation for personal action

### 3. Personal Application Assessment
- Immediate applicability: High | Medium | Low
- Skill level match: Below current | At current | Stretch goal
- Time investment required for implementation
- Resources needed for personal application

### 4. Personal Action Plan
- Immediate steps to take based on this content
- Skills to develop or strengthen
- Projects or experiments to try
- Habits or routines to implement

### 5. Personally-Relevant Tags (6-8 tags)
Focus on: personal interests ({user.interests}), skill areas, growth topics, application domains

### 6. Personal Growth Questions
- How can I apply this to my current projects?
- What skills do I need to develop to implement this?
- How does this change my perspective on {user.focusAreas}?
- What experiments can I try to validate these ideas?

{user.personalization}

Make everything directly relevant to personal development and individual application.`,
        
        maxTokens: 1200,
        temperature: 0.6 // Higher for more creative personal connections
      },

      creative: {
        systemPrompt: `You are a creative strategist specializing in innovation, design thinking, and creative problem-solving. Focus on creative insights, inspiration sources, and innovative applications.`,
        
        userPromptTemplate: `Analyze this YouTube video with focus on creative insights and innovative thinking:

{video.contextBlock}

## Analysis Requirements - CREATIVE FOCUS

### 1. Creative Summary (3-4 sentences)
- Creative concepts, techniques, or innovations presented
- Artistic or design principles discussed
- Innovation methodology or creative process
- Inspiration sources and creative triggers

### 2. Creative Innovation Insights (5-7 key points)
- Creative techniques or methodologies demonstrated
- Design principles and aesthetic considerations
- Innovation processes and ideation methods
- Cross-disciplinary connections and creative inspiration
- Artistic or creative tools and technologies
- Creative challenges and constraint-based thinking
- Collaboration methods and creative teamwork

### 3. Creative Impact Assessment
- Originality and innovative potential
- Cross-domain application opportunities
- Creative skill level: Beginner | Intermediate | Advanced | Master
- Inspiration value and creative stimulation

### 4. Creative Action Items
- Techniques to practice and experiment with
- Creative projects to start or enhance
- Tools or methods to explore
- Creative exercises to try

### 5. Creative Tags (6-8 tags)
Focus on: creative disciplines, techniques, tools, styles, innovation methods

### 6. Creative Exploration Questions
- How can I adapt this technique to my medium?
- What creative constraints could spark innovation?
- How might I combine this with other creative approaches?
- What experimental projects could explore these ideas?

{user.personalization}

Emphasize creative inspiration, innovative thinking, and artistic development.`,
        
        maxTokens: 1200,
        temperature: 0.7 // Highest for most creative interpretation
      }
    };
  }

  /**
   * Format video context block (all original logic)
   */
  formatVideoContext(videoData) {
    let contextBlock = `**Video**: "${videoData.title}"
**Channel**: ${videoData.channelTitle || videoData.channel}
**Duration**: ${this.formatDuration(videoData.durationSeconds || videoData.duration)}`;

    if (videoData.description) {
      contextBlock += `
**Description**: ${videoData.description.slice(0, 500)}${videoData.description.length > 500 ? '...' : ''}`;
    }

    if (videoData.transcript && videoData.transcript.length > 0) {
      contextBlock += `
**Key Content**: ${videoData.transcript.slice(0, 1000)}${videoData.transcript.length > 1000 ? '...' : ''}`;
    }

    if (videoData.tags && videoData.tags.length > 0) {
      contextBlock += `
**Tags**: ${videoData.tags.join(', ')}`;
    }

    return contextBlock;
  }

  /**
   * Format user personalization context
   */
  formatUserContext(userContext) {
    if (!userContext || Object.keys(userContext).length === 0) {
      return `
**User Context**: General analysis requested.`;
    }

    let personalization = `
**User Personalization**:`;

    if (userContext.goals && userContext.goals.length > 0) {
      personalization += `
- Personal Goals: ${userContext.goals.join(', ')}`;
    }

    if (userContext.interests && userContext.interests.length > 0) {
      personalization += `
- Interests: ${userContext.interests.join(', ')}`;
    }

    if (userContext.experienceLevel) {
      personalization += `
- Experience Level: ${userContext.experienceLevel}`;
    }

    if (userContext.focusAreas && userContext.focusAreas.length > 0) {
      personalization += `
- Focus Areas: ${userContext.focusAreas.join(', ')}`;
    }

    return personalization;
  }

  /**
   * Build final prompt with template substitution
   */
  buildPrompt(template, context) {
    let prompt = template.userPromptTemplate;

    // Replace video context
    prompt = prompt.replace('{video.contextBlock}', context.video);
    
    // Replace user personalization  
    prompt = prompt.replace('{user.personalization}', context.user);
    
    // Replace individual user context items
    prompt = prompt.replace(/{user\.(\w+)}/g, (match, key) => {
      return context.user[key] || `[${key} not specified]`;
    });

    return prompt;
  }

  /**
   * Initialize refinement templates for iterative improvement
   */
  initializeRefinementTemplates() {
    return {
      expand: `Based on this initial analysis, provide expanded insights focusing on areas the user found most interesting:

Original Analysis: {originalAnalysis}
User Interest Areas: {userInterests}
Specific Requests: {userRequests}

Provide deeper analysis in the requested areas while maintaining the {direction} focus.`,

      refocus: `Refocus this analysis toward a different direction while preserving the core insights:

Original Analysis ({originalDirection}): {originalAnalysis}
New Direction: {newDirection}
Key Points to Preserve: {preservePoints}

Reframe the insights for the new direction while maintaining accuracy.`,

      personalize: `Enhance this analysis with greater personal relevance:

Current Analysis: {originalAnalysis}
User Profile: {userProfile}
Personal Context: {personalContext}
Specific Applications: {targetApplications}

Make the insights more personally actionable and relevant.`
    };
  }

  /**
   * Generate category classification prompt
   * Returns a single category name based on video content
   */
  generateCategoryPrompt(videoData, context = {}) {
    const videoContext = this.formatVideoContext(videoData);
    const existingCategories = context.existingCategories || [];
    const previousSummary = context.summary || '';
    
    let prompt = `You are an expert content classifier. Analyze this YouTube video and select or suggest ONE most appropriate category.

${videoContext}`;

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
    const videoContext = this.formatVideoContext(videoData);
    const previousSummary = context.summary || '';
    const category = context.category || '';
    const existingTags = context.existingTags || [];
    const userTags = context.userTags || [];
    const suggestedTags = context.suggestedTags || []; // From DescriptionFilter hashtag extraction
    const maxTags = context.maxTags || 10;
    
    let prompt = `You are an expert content tagger. Analyze this YouTube video and generate relevant, specific tags.

${videoContext}`;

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
9. Use hashtags from description as hints but adapt based on actual content (hashtags may be promotional/irrelevant)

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
   * Generate AI field regeneration prompt with user feedback
   * Regenerates a specific field (summary, category, or tags) based on feedback
   */
  generateRegenerationPrompt(fieldName, videoData, currentValue, feedback, context = {}) {
    const videoContext = this.formatVideoContext(videoData);
    const summary = context.summary || '';
    const category = context.category || '';
    
    // Parse feedback to extract intent (optional enhancement)
    let intent = null;
    let intentGuidance = '';
    
    if (feedback) {
      const validation = this.validateFeedback(feedback);
      if (validation.valid && validation.intent) {
        intent = validation.intent;
        intentGuidance = this._generateIntentGuidance(intent);
      }
    }
    
    let prompt = `You are an expert content analyst. The user has requested regeneration of the "${fieldName}" field with specific feedback.

${videoContext}`;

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

    // Add intent-based guidance if available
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
    if (fieldName === 'summary') {
      prompt += `
**Output Requirements**:
- 3-5 sentences capturing the main points
- Incorporate the user's feedback (tone, focus, detail level)
- Maintain factual accuracy
- Output the summary text directly, no JSON

Improved Summary:`;
    } else if (fieldName === 'category') {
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
   * Generate intent-based guidance for AI
   * Translates user intent into specific AI instructions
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

  /**
   * Generate batch processing prompt for multiple videos
   * Optimized for sequential processing with context accumulation
   */
  generateBatchSummaryPrompt(videos, options = {}) {
    const direction = options.direction || 'technical';
    const maxVideos = Math.min(videos.length, options.maxVideos || 5);
    const videosToProcess = videos.slice(0, maxVideos);
    
    let prompt = `You are analyzing multiple related videos to extract insights. Process these ${maxVideos} videos:

`;

    videosToProcess.forEach((video, index) => {
      prompt += `## Video ${index + 1}
**Title**: ${video.title}
**Channel**: ${video.channelTitle || video.channel}
**Duration**: ${this.formatDuration(video.durationSeconds || video.duration)}
`;
      if (video.description) {
        prompt += `**Description**: ${video.description.slice(0, 200)}...
`;
      }
      prompt += `
`;
    });

    prompt += `## Task
For each video, provide:
1. Brief summary (2-3 sentences)
2. Primary category
3. 5-8 relevant tags

Focus on ${direction} aspects. Output as JSON array with this structure:
[{
  "videoIndex": 0,
  "summary": "...",
  "category": "...",
  "tags": ["tag1", "tag2", ...]
}, ...]

Batch Results:`;

    return prompt;
  }

  /**
   * Generate refinement prompt for iterative improvement
   */
  generateRefinementPrompt(originalAnalysis, refinementType, refinementContext) {
    const template = this.refinementTemplates[refinementType];
    if (!template) {
      throw new Error(`Unknown refinement type: ${refinementType}`);
    }

    let prompt = template;
    
    // Replace context variables
    Object.entries(refinementContext).forEach(([key, value]) => {
      const placeholder = `{${key}}`;
      prompt = prompt.replace(new RegExp(placeholder, 'g'), value);
    });

    return prompt;
  }

  // Helper methods (all original utility functions)
  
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

  getVersion() {
    return this.version;
  }

  getSupportedDirections() {
    return Object.keys(this.templates);
  }

  getTemplateMetadata(direction) {
    const template = this.templates[direction];
    if (!template) return null;

    return {
      direction,
      maxTokens: template.maxTokens,
      temperature: template.temperature,
      systemPrompt: template.systemPrompt.slice(0, 100) + '...',
      version: this.version
    };
  }

  /**
   * Parse category response from AI model
   * Extracts clean category name from potentially messy output
   */
  parseCategoryResponse(response) {
    if (!response || typeof response !== 'string') {
      throw new Error('Invalid category response: empty or non-string');
    }

    // First, try to extract content after thinking blocks
    let cleaned = response.trim();
    
    // Remove <think>...</think> blocks but capture what comes after
    const thinkRegex = /<think>[\s\S]*?<\/think>\s*/gi;
    cleaned = cleaned.replace(thinkRegex, '');
    
    // If there's a "Category:" prefix, extract what follows it
    const categoryMatch = cleaned.match(/Category:\s*([^\n]+)/i);
    if (categoryMatch) {
      cleaned = categoryMatch[1];
    }
    
    // Clean up response (remove markdown, extra whitespace, XML tags, etc.)
    let category = cleaned
      .replace(/<\/?[^>]+(>|$)/g, '')     // Remove any remaining XML/HTML tags
      .replace(/^["']|["']$/g, '')        // Remove surrounding quotes
      .replace(/\*\*/g, '')               // Remove markdown bold
      .replace(/^-\s*/, '')               // Remove leading dash
      .split('\n')[0]                     // Take first line only
      .trim();

    // Validate category name (check after all cleaning)
    if (!category || category.length === 0 || /^\s+$/.test(category)) {
      throw new Error('Invalid category response: empty or whitespace-only');
    }

    if (category.length > 100) {
      throw new Error(`Category name too long: ${category.length} characters (max 100)`);
    }

    // Capitalize first letter of each word for consistency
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
    
    // First, remove thinking blocks
    let cleaned = response.trim();
    const thinkRegex = /<think>[\s\S]*?<\/think>\s*/gi;
    cleaned = cleaned.replace(thinkRegex, '');

    // Try parsing as JSON first
    try {
      // Remove markdown code blocks if present
      cleaned = cleaned
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/, '')
        .replace(/```\s*$/, '')
        .replace(/^Tags:\s*/i, '');
      
      // Try to find JSON array in the response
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
        .replace(/^\[|\]$/g, '')          // Remove square brackets
        .replace(/["']/g, '')             // Remove quotes
        .split(/[,\n]/)                   // Split by comma or newline
        .map(tag => tag.trim())
        .filter(tag => tag.length > 0);
    }

    // Normalize tags (lowercase, replace spaces with hyphens)
    tags = tags.map(tag => {
      return tag
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')             // Replace spaces with hyphens
        .replace(/[^a-z0-9-]/g, '')       // Remove special characters
        .slice(0, 50);                    // Enforce max length
    }).filter(tag => {
      // Filter out empty tags, thinking tags, and common reasoning words
      const reasoningWords = [
        'think', 'okay', 'first', 'also', 'so', 'but', 'and', 'the', 
        'lets', 'ill', 'i-need', 'maybe', 'which-might', 'not-sure',
        'user-wants', 'make-sure', 'follow-that', 'see-what'
      ];
      
      // Check if tag is too long (likely reasoning, not a tag)
      if (tag.length > 40) return false;
      
      // Check if tag starts with or equals any reasoning word
      for (const word of reasoningWords) {
        if (tag === word || tag.startsWith(word + '-')) {
          return false;
        }
      }
      
      // Check if tag contains common reasoning patterns
      if (tag.includes('tackle-this') || 
          tag.includes('need-to') || 
          tag.includes('make-sure') ||
          tag.includes('i-') ||
          tag.includes('might-be') ||
          tag.includes('not-sure')) {
        return false;
      }
      
      return tag.length > 2; // Minimum length of 3 characters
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
   * Parse batch processing response
   * Extracts multiple video results from batch prompt
   */
  parseBatchResponse(response) {
    if (!response || typeof response !== 'string') {
      throw new Error('Invalid batch response: empty or non-string');
    }

    try {
      // Remove markdown code blocks
      let cleaned = response
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/, '')
        .replace(/```\s*$/, '')
        .replace(/^Batch Results:\s*/i, '');

      const results = JSON.parse(cleaned);

      if (!Array.isArray(results)) {
        throw new Error('Batch response is not an array');
      }

      if (results.length === 0) {
        throw new Error('Batch response is empty array');
      }

      // Validate each result has required fields
      return results.map((result, index) => {
        if (!result.summary || !result.category || !Array.isArray(result.tags)) {
          throw new Error(`Invalid result at index ${index}: missing required fields`);
        }

        return {
          videoIndex: result.videoIndex ?? index,
          summary: result.summary.trim(),
          category: this.parseCategoryResponse(result.category),
          tags: result.tags.map(tag => tag.toLowerCase().trim())
        };
      });
    } catch (error) {
      throw new Error(`Failed to parse batch response: ${error.message}`);
    }
  }

    /**
   * Extract intent from natural language feedback
   * Parses feedback to identify user's intent (expand, shorten, refocus, etc.)
   * @param {string} feedback - User's natural language feedback
   * @returns {Object} Parsed intent with type and details
   */
  extractFeedbackIntent(feedback) {
    if (!feedback || typeof feedback !== 'string') {
      return { type: 'unknown', details: null };
    }

    const lower = feedback.toLowerCase().trim();

    // Intent patterns with scoring (multiple keywords can match)
    const scores = {};
    
    // Define patterns with keywords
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
      add: ['add', 'include'] // Generic add - use with caution
    };

    // Score each intent type
    for (const [intentType, keywords] of Object.entries(patterns)) {
      let score = 0;
      for (const keyword of keywords) {
        if (lower.includes(keyword)) {
          // Give more weight to longer, more specific keywords
          score += keyword.length;
        }
      }
      if (score > 0) {
        scores[intentType] = score;
      }
    }

    // If we have "add" matches, check context to differentiate
    if (scores.add) {
      // If "add" appears with "missing/forgot" context words, it's "missing" intent
      if (scores.missing) {
        scores.missing += scores.add / 2;
      }
      // If "add" appears with "more/detail" words, it's "expand" intent
      else if (scores.expand) {
        scores.expand += scores.add / 2;
      }
      // If "add" with "technical/code", it's "technical" intent
      else if (scores.technical) {
        scores.technical += scores.add / 2;
      }
      // Otherwise remove "add" score (too ambiguous)
      else {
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
   * Extract specific details for intent type
   * @private
   */
  _extractIntentDetails(feedback, intentType) {
    const lower = feedback.toLowerCase();

    // Extract quoted phrases (e.g., "machine learning")
    const quotedMatches = feedback.match(/["']([^"']+)["']/g);
    if (quotedMatches) {
      return quotedMatches.map(m => m.replace(/["']/g, ''));
    }

    // Extract topics after "focus on", "about", "regarding"
    const topicMatch = lower.match(/(?:focus on|about|regarding|emphasize|include)\s+([\w\s,]+?)(?:\.|$|,)/i);
    if (topicMatch) {
      return topicMatch[1].trim();
    }

    return feedback;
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
   * Get helpful feedback examples for users
   * @param {string} fieldName - Field being regenerated (summary, category, tags)
   * @returns {Array<string>} Array of example feedback strings
   */
  getFeedbackExamples(fieldName) {
    const examples = {
      summary: [
        'Make this more detailed with specific examples',
        'Shorten to 2-3 sentences, focus on key points',
        'Add more technical details about implementation',
        'Make it less technical, explain for beginners',
        'Focus more on business value and ROI',
        'Include information about prerequisites'
      ],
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

  /**
   * Parse and enhance feedback with context
   * Adds metadata and suggestions to improve AI understanding
   * @param {string} feedback - Raw user feedback
   * @param {string} fieldName - Field being regenerated
   * @param {Object} context - Additional context (currentValue, videoData, etc.)
   * @returns {Object} Enhanced feedback object
   */
  parseFeedbackWithContext(feedback, fieldName, context = {}) {
    // Validate feedback first
    const validation = this.validateFeedback(feedback);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // Extract intent
    const intent = this.extractFeedbackIntent(feedback);

    // Build enhanced feedback object
    const enhanced = {
      original: feedback,
      intent: intent.type,
      intentDetails: intent.details,
      fieldName,
      timestamp: new Date().toISOString()
    };

    // Add context-specific enhancements
    if (context.currentValue) {
      enhanced.currentValue = context.currentValue;
      enhanced.currentLength = typeof context.currentValue === 'string' ? 
        context.currentValue.length : 
        JSON.stringify(context.currentValue).length;
    }

    if (context.videoData) {
      enhanced.videoTitle = context.videoData.title;
      enhanced.videoDuration = context.videoData.durationSeconds || context.videoData.duration;
    }

    // Add intent-specific metadata
    switch (intent.type) {
      case 'expand':
        enhanced.targetLength = 'longer';
        enhanced.detailLevel = 'high';
        break;
      case 'shorten':
        enhanced.targetLength = 'shorter';
        enhanced.detailLevel = 'low';
        break;
      case 'technical':
        enhanced.focusArea = 'technical';
        enhanced.audienceLevel = 'advanced';
        break;
      case 'simplify':
        enhanced.focusArea = 'conceptual';
        enhanced.audienceLevel = 'beginner';
        break;
      case 'business':
        enhanced.focusArea = 'business';
        enhanced.perspective = 'strategic';
        break;
    }

    return enhanced;
  }

  /**
   * Get recommended models for each prompt type
   */
  getRecommendedModels(promptType) {
    const recommendations = {
      category: {
        primary: 'qwen3:4B',
        alternatives: ['qwen3:8B', 'qwen3:14B'],
        minSize: '4B',
        reason: 'Classification task requires good reasoning'
      },
      tags: {
        primary: 'qwen3:2B',
        alternatives: ['qwen3:4B'],
        minSize: '2B',
        reason: 'Tag generation is fast, smaller models sufficient'
      },
      summary: {
        primary: 'qwen3:4B',
        alternatives: ['qwen3:8B'],
        minSize: '4B',
        reason: 'Summarization benefits from fine-tuned models'
      },
      regeneration: {
        primary: 'qwen3:4B',
        alternatives: ['qwen3:8B'],
        minSize: '4B',
        reason: 'Feedback incorporation requires reasoning ability'
      },
      batch: {
        primary: 'qwen3:8B',
        alternatives: ['qwen3:14B'],
        minSize: '8B',
        reason: 'Batch processing needs larger context window'
      },
      directional: {
        primary: 'qwen3:4B',
        alternatives: ['qwen3:8B'],
        minSize: '4B',
        reason: 'Directional analysis requires nuanced understanding'
      }
    };

    return recommendations[promptType] || recommendations.directional;
  }
}

export { AIPromptTemplates };