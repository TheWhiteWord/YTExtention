// AIPromptTemplates.js - Converted from TypeScript (613 lines preserved)
// Direction-aware prompts for different types of video content analysis

class AIPromptTemplates {
  constructor() {
    this.version = '1.2.0';
    this.templates = this.initializeDirectionalTemplates();
    this.refinementTemplates = this.initializeRefinementTemplates();
  }

  /**
   * Generate direction-aware prompt for video analysis
   * All original logic from TypeScript version preserved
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
}

export { AIPromptTemplates };