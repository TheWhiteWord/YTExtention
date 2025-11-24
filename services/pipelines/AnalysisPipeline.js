export default class AnalysisPipeline {
  constructor({ embeddingStore, embeddingService, videoEntryRepo, transcriptChunkRepo, ollamaClient }) {
    this.embeddingStore = embeddingStore;
    this.embeddingService = embeddingService;
    this.videoEntryRepo = videoEntryRepo;
    this.transcriptChunkRepo = transcriptChunkRepo;
    this.ollamaClient = ollamaClient;
  }

  /**
   * Execute analysis pipeline
   * @param {string} mode - "analyze" | "compare" | "gaps"
   * @param {object} params - Mode-specific parameters
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<object>} AnalysisResult
   */
  async execute(mode, params, onProgress = () => {}) {
    const pipelineId = crypto.randomUUID();
    const startTime = Date.now();
    const depth = params.depth || 'standard';

    try {
      let result;
      switch (mode) {
        case 'analyze':
          result = await this._executeAnalyze(params, depth, onProgress, pipelineId, startTime);
          break;
        case 'compare':
          result = await this._executeCompare(params, depth, onProgress, pipelineId, startTime);
          break;
        case 'gaps':
          result = await this._executeGaps(params, depth, onProgress, pipelineId, startTime);
          break;
        default:
          throw new Error(`Unknown mode: ${mode}`);
      }

      return {
        type: mode === 'analyze' ? 'analysis' : mode === 'compare' ? 'comparison' : 'gaps',
        status: 'completed',
        result: {
          ...result,
          metadata: {
            ...result.metadata,
            pipelineType: mode,
            depth,
            executionTime: Date.now() - startTime,
            parameters: params
          }
        }
      };
    } catch (error) {
      console.error(`AnalysisPipeline error (${mode}):`, error);
      return {
        type: mode,
        status: 'failed',
        error: {
          message: error.message,
          code: error.code || 'UNKNOWN_ERROR'
        }
      };
    }
  }

  async _executeAnalyze(params, depth, onProgress, pipelineId, startTime) {
    const { topic, videoIds } = params;
    
    if (depth === 'quick') {
      return this._executeQuickDepth(topic, videoIds, onProgress, pipelineId, startTime);
    } else if (depth === 'deep') {
      return this._executeDeepDepth(topic, videoIds, onProgress, pipelineId, startTime);
    } else {
      return this._executeStandardDepth(topic, videoIds, onProgress, pipelineId, startTime);
    }
  }

  async _executeStandardDepth(topic, videoIds, onProgress, pipelineId, startTime) {
    const stages = [
      { id: 'retrieval', name: 'Broad Retrieval', status: 'pending', progress: 0 },
      { id: 'filtering', name: 'Relevance Filtering', status: 'pending', progress: 0 },
      { id: 'focused', name: 'Focused Retrieval', status: 'pending', progress: 0 },
      { id: 'synthesis', name: 'Synthesis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Broad Retrieval
    this._updateStage(stages, 'retrieval', 'in-progress', 0, 'Searching for relevant videos...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const candidates = await this._broadRetrieval(topic, videoIds);
    this._updateStage(stages, 'retrieval', 'completed', 100, `Found ${candidates.length} candidates`, onProgress, pipelineId, 'analyze', 'standard', startTime);

    if (candidates.length === 0) {
      throw new Error('NO_VIDEOS_FOUND');
    }

    // Stage 2: LLM Filtering
    this._updateStage(stages, 'filtering', 'in-progress', 0, 'Filtering for relevance...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const relevantVideos = await this._filterRelevant(candidates, topic);
    this._updateStage(stages, 'filtering', 'completed', 100, `Kept ${relevantVideos.length} relevant videos`, onProgress, pipelineId, 'analyze', 'standard', startTime);

    if (relevantVideos.length === 0) {
      throw new Error('NO_RELEVANT_VIDEOS_AFTER_FILTER');
    }

    // Stage 3: Focused Retrieval
    this._updateStage(stages, 'focused', 'in-progress', 0, 'Extracting key sections...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const videoSections = await this._focusedRetrieval(relevantVideos, topic);
    this._updateStage(stages, 'focused', 'completed', 100, `Extracted sections from ${videoSections.length} videos`, onProgress, pipelineId, 'analyze', 'standard', startTime);

    // Stage 4: Synthesis
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing analysis...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const content = await this._synthesizeSingle(videoSections, topic);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'standard', startTime);

    return {
      title: `Analysis: ${topic}`,
      content,
      sources: relevantVideos.map(v => v.videoId),
      metadata: {
        llmCalls: 1 + relevantVideos.length + 1, // Filter + Refine per video + Synthesis
        chunkCount: videoSections.reduce((acc, v) => acc + v.sections.length, 0)
      }
    };
  }

  async _executeQuickDepth(topic, videoIds, onProgress, pipelineId, startTime) {
    const stages = [
      { id: 'retrieval', name: 'Broad Retrieval', status: 'pending', progress: 0 },
      { id: 'synthesis', name: 'Synthesis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Broad Retrieval
    this._updateStage(stages, 'retrieval', 'in-progress', 0, 'Searching for relevant videos...', onProgress, pipelineId, 'analyze', 'quick', startTime);
    const candidates = await this._broadRetrieval(topic, videoIds);
    this._updateStage(stages, 'retrieval', 'completed', 100, `Found ${candidates.length} candidates`, onProgress, pipelineId, 'analyze', 'quick', startTime);

    if (candidates.length === 0) {
      throw new Error('NO_VIDEOS_FOUND');
    }

    // Stage 2: Direct Synthesis (from summaries)
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing summary...', onProgress, pipelineId, 'analyze', 'quick', startTime);
    
    const context = candidates.slice(0, 5).map(c => {
      return `Video: ${c.video.title}
      Summary: ${c.video.description?.substring(0, 500)}...`;
    }).join('\n\n');

    const prompt = `
    Topic: "${topic}"
    
    Source Material:
    ${context}
    
    Task: Write a quick summary of the topic based on these video descriptions.
    Format as Markdown.
    `;

    const response = await this.ollamaClient.generate(prompt);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'quick', startTime);

    return {
      title: `Quick Analysis: ${topic}`,
      content: response.response,
      sources: candidates.slice(0, 5).map(c => c.videoId),
      metadata: {
        llmCalls: 1,
        chunkCount: 0
      }
    };
  }

  async _executeDeepDepth(topic, videoIds, onProgress, pipelineId, startTime) {
    const stages = [
      { id: 'retrieval', name: 'Broad Retrieval', status: 'pending', progress: 0 },
      { id: 'filtering', name: 'Relevance Filtering', status: 'pending', progress: 0 },
      { id: 'focused', name: 'Focused Retrieval', status: 'pending', progress: 0 },
      { id: 'deep_retrieval', name: 'Deep Retrieval', status: 'pending', progress: 0 },
      { id: 'themes', name: 'Theme Organization', status: 'pending', progress: 0 },
      { id: 'synthesis', name: 'Multi-pass Synthesis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Broad Retrieval
    this._updateStage(stages, 'retrieval', 'in-progress', 0, 'Searching...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const candidates = await this._broadRetrieval(topic, videoIds);
    this._updateStage(stages, 'retrieval', 'completed', 100, `Found ${candidates.length} candidates`, onProgress, pipelineId, 'analyze', 'deep', startTime);

    if (candidates.length === 0) throw new Error('NO_VIDEOS_FOUND');

    // Stage 2: LLM Filtering
    this._updateStage(stages, 'filtering', 'in-progress', 0, 'Filtering...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const relevantVideos = await this._filterRelevant(candidates, topic);
    this._updateStage(stages, 'filtering', 'completed', 100, `Kept ${relevantVideos.length} videos`, onProgress, pipelineId, 'analyze', 'deep', startTime);

    if (relevantVideos.length === 0) throw new Error('NO_RELEVANT_VIDEOS_AFTER_FILTER');

    // Stage 3: Focused Retrieval
    this._updateStage(stages, 'focused', 'in-progress', 0, 'Extracting sections...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const videoSections = await this._focusedRetrieval(relevantVideos, topic);
    this._updateStage(stages, 'focused', 'completed', 100, `Extracted sections`, onProgress, pipelineId, 'analyze', 'deep', startTime);

    // Stage 4: Deep Retrieval (Chunk Level)
    this._updateStage(stages, 'deep_retrieval', 'in-progress', 0, 'Deep diving into chunks...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const deepChunks = await this._deepRetrieval(videoSections, topic);
    this._updateStage(stages, 'deep_retrieval', 'completed', 100, `Found ${deepChunks.length} key chunks`, onProgress, pipelineId, 'analyze', 'deep', startTime);

    // Stage 5: Theme Organization
    this._updateStage(stages, 'themes', 'in-progress', 0, 'Organizing themes...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const themes = await this._organizeThemes(deepChunks, topic);
    this._updateStage(stages, 'themes', 'completed', 100, `Identified ${Object.keys(themes).length} themes`, onProgress, pipelineId, 'analyze', 'deep', startTime);

    // Stage 6: Multi-pass Synthesis
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing deep analysis...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const content = await this._synthesizeMulti(themes, topic);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'deep', startTime);

    return {
      title: `Deep Analysis: ${topic}`,
      content,
      sources: relevantVideos.map(v => v.videoId),
      metadata: {
        llmCalls: 30, // Estimate
        chunkCount: deepChunks.length,
        themes: Object.keys(themes)
      }
    };
  }

  async _deepRetrieval(videoSections, topic) {
    // Flatten all sections and verify relevance with LLM
    // In a real implementation, we'd search for more chunks around these sections
    // For now, we'll just use the sections we have but verify them individually
    
    const allChunks = videoSections.flatMap(v => v.sections.map(s => ({ ...s, videoTitle: v.video.title })));
    
    // Parallel verification (simulated batching)
    const verifiedChunks = await Promise.all(allChunks.map(async (chunk) => {
      const prompt = `
      Topic: "${topic}"
      Chunk: "${chunk.text}"
      
      Is this chunk highly relevant to the topic? Answer YES or NO.
      `;
      const response = await this.ollamaClient.generate(prompt);
      return response.response.toLowerCase().includes('yes') ? chunk : null;
    }));

    return verifiedChunks.filter(c => c !== null);
  }

  async _organizeThemes(chunks, topic) {
    const prompt = `
    Topic: "${topic}"
    Chunks:
    ${chunks.map((c, i) => `${i+1}. ${c.text}`).join('\n')}
    
    Group these chunks into 3-5 key themes.
    Return JSON: { "Theme Name": [chunk_indices] }
    `;

    const response = await this.ollamaClient.generate(prompt, { format: 'json' });
    try {
      const mapping = JSON.parse(response.response);
      const themes = {};
      for (const [theme, indices] of Object.entries(mapping)) {
        themes[theme] = indices.map(i => chunks[i-1]).filter(c => c);
      }
      return themes;
    } catch (e) {
      console.warn('Theme organization failed, using default', e);
      return { "General": chunks };
    }
  }

  async _synthesizeMulti(themes, topic) {
    // Pass 1: Analyze each theme
    const themeAnalyses = await Promise.all(Object.entries(themes).map(async ([theme, chunks]) => {
      const prompt = `
      Topic: "${topic}"
      Theme: "${theme}"
      Content:
      ${chunks.map(c => `- ${c.text} (${c.videoTitle})`).join('\n')}
      
      Write a detailed section about this theme.
      `;
      const response = await this.ollamaClient.generate(prompt);
      return `## ${theme}\n\n${response.response}`;
    }));

    // Pass 2: Combine
    const prompt = `
    Topic: "${topic}"
    Sections:
    ${themeAnalyses.join('\n\n')}
    
    Write a cohesive introduction and conclusion to wrap these sections into a complete deep analysis.
    Return the full markdown.
    `;
    
    const response = await this.ollamaClient.generate(prompt);
    return response.response;
  }

  async _executeCompare(params, depth, onProgress, pipelineId, startTime) {
    const { videoIds, topic } = params;
    
    if (!videoIds || videoIds.length < 2) {
      throw new Error('INSUFFICIENT_VIDEOS_FOR_COMPARISON');
    }

    const stages = [
      { id: 'extract', name: 'Content Extraction', status: 'pending', progress: 0 },
      { id: 'individual', name: 'Individual Analysis', status: 'pending', progress: 0 },
      { id: 'synthesis', name: 'Comparative Synthesis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Extract Content
    this._updateStage(stages, 'extract', 'in-progress', 0, 'Extracting content from videos...', onProgress, pipelineId, 'compare', depth, startTime);
    const videoContent = await this._extractVideoContent(videoIds, topic, depth);
    this._updateStage(stages, 'extract', 'completed', 100, `Extracted content from ${videoContent.length} videos`, onProgress, pipelineId, 'compare', depth, startTime);

    // Stage 2: Individual Analysis
    this._updateStage(stages, 'individual', 'in-progress', 0, 'Analyzing each video...', onProgress, pipelineId, 'compare', depth, startTime);
    const analyses = await Promise.all(videoContent.map(vc => this._analyzeIndividual(vc, topic)));
    this._updateStage(stages, 'individual', 'completed', 100, 'Individual analyses complete', onProgress, pipelineId, 'compare', depth, startTime);

    // Stage 3: Comparative Synthesis
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing comparison...', onProgress, pipelineId, 'compare', depth, startTime);
    const content = await this._comparePerspectives(analyses, topic);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Comparison complete', onProgress, pipelineId, 'compare', depth, startTime);

    return {
      title: `Comparison: ${topic}`,
      content,
      sources: videoIds,
      metadata: {
        llmCalls: videoIds.length + 1, // Individual + Synthesis
        comparisonDimensions: null // TODO: Implement deep comparison dimensions
      }
    };
  }

  async _extractVideoContent(videoIds, topic, depth) {
    // Fetch videos
    const videos = await Promise.all(videoIds.map(id => this.videoEntryRepo.findById(id)));
    const validVideos = videos.filter(v => v);

    if (depth === 'quick') {
      // Just summaries
      return validVideos.map(v => ({
        video: v,
        content: v.description || 'No description available.'
      }));
    }

    // Standard/Deep: Get sections
    // Reuse _focusedRetrieval logic but per video
    const relevantVideos = validVideos.map(v => ({ videoId: v.id, video: v }));
    const videoSections = await this._focusedRetrieval(relevantVideos, topic);
    
    return videoSections.map(vs => ({
      video: vs.video,
      content: vs.sections.map(s => s.text).join('\n\n')
    }));
  }

  async _analyzeIndividual(videoContent, topic) {
    const prompt = `
    Topic: "${topic}"
    Video: "${videoContent.video.title}"
    Content:
    ${videoContent.content.substring(0, 2000)}...
    
    Analyze how this video approaches the topic. What are the key points and perspective?
    `;
    
    const response = await this.ollamaClient.generate(prompt);
    return {
      videoTitle: videoContent.video.title,
      analysis: response.response
    };
  }

  async _comparePerspectives(analyses, topic) {
    const prompt = `
    Topic: "${topic}"
    
    Perspectives:
    ${analyses.map(a => `### ${a.videoTitle}\n${a.analysis}`).join('\n\n')}
    
    Compare these perspectives.
    Create a markdown report with:
    1. Overview
    2. Similarities
    3. Differences
    4. Synthesis
    `;
    
    const response = await this.ollamaClient.generate(prompt);
    return response.response;
  }

  // --- Helper Methods ---

  async _broadRetrieval(topic, videoIds) {
    if (videoIds && videoIds.length > 0) {
      // If explicit videoIds provided, fetch them
      const videos = await Promise.all(videoIds.map(id => this.videoEntryRepo.findById(id)));
      return videos.filter(v => v).map(v => ({ videoId: v.id, relevance: 1.0, video: v }));
    }

    // Semantic search
    const embedding = await this.embeddingService.generateEmbedding(topic);
    // Assuming embeddingStore.searchSummaries returns { videoId, score, metadata }
    const results = await this.embeddingStore.searchSummaries(embedding, 10);
    
    // Hydrate with video data
    const candidates = await Promise.all(results.map(async r => {
      const video = await this.videoEntryRepo.findById(r.videoId);
      return video ? { videoId: r.videoId, relevance: r.score, video } : null;
    }));

    return candidates.filter(c => c !== null);
  }

  async _filterRelevant(candidates, topic) {
    // Batch filter with LLM
    const prompt = `
    Topic: "${topic}"
    
    Candidates:
    ${candidates.map((c, i) => `${i+1}. ${c.video.title} (ID: ${c.videoId})
       Summary: ${c.video.description?.substring(0, 200)}...`).join('\n')}
    
    Task: Identify which of these videos are truly relevant to the topic.
    Return ONLY a JSON array of indices (1-based) of relevant videos.
    Example: [1, 3, 5]
    `;

    const response = await this.ollamaClient.generate(prompt, { format: 'json' });
    try {
      const indices = JSON.parse(response.response);
      return indices.map(i => candidates[i-1]).filter(c => c);
    } catch (e) {
      console.warn('Failed to parse LLM filter response, keeping top 5', e);
      return candidates.slice(0, 5);
    }
  }

  async _focusedRetrieval(relevantVideos, topic) {
    // For each video, refine query and search sections
    return Promise.all(relevantVideos.map(async (item) => {
      // 1. Refine query (optional, or just use topic)
      // For standard depth, we might just search chunks with the topic embedding
      // But the spec says "Refine query for this video"
      
      const refinePrompt = `
      Topic: "${topic}"
      Video: "${item.video.title}"
      Summary: "${item.video.description?.substring(0, 300)}..."
      
      Task: Generate a specific search query to find the most relevant sections in this video about the topic.
      Return ONLY the query string.
      `;
      
      const refinedQueryResponse = await this.ollamaClient.generate(refinePrompt);
      const refinedQuery = refinedQueryResponse.response.trim();
      
      const embedding = await this.embeddingService.generateEmbedding(refinedQuery);
      // Search chunks for this video
      const chunks = await this.transcriptChunkRepo.searchByEmbedding(embedding, {
        videoId: item.videoId,
        limit: 3
      });

      return {
        videoId: item.videoId,
        video: item.video,
        refinedQuery,
        sections: chunks
      };
    }));
  }

  async _synthesizeSingle(videoSections, topic) {
    const context = videoSections.map(v => {
      return `Video: ${v.video.title}
      Relevant Sections:
      ${v.sections.map(s => `- [${s.startTime}s]: ${s.text}`).join('\n')}
      `;
    }).join('\n\n');

    const prompt = `
    Topic: "${topic}"
    
    Source Material:
    ${context}
    
    Task: Write a comprehensive analysis of the topic based ONLY on the source material.
    Include citations like (Video Title, timestamp).
    Format as Markdown.
    `;

    const response = await this.ollamaClient.generate(prompt);
    return response.response;
  }

  async _executeGaps(params, depth, onProgress, pipelineId, startTime) {
    const { domain } = params;
    
    const stages = [
      { id: 'find', name: 'Domain Discovery', status: 'pending', progress: 0 },
      { id: 'concepts', name: 'Concept Extraction', status: 'pending', progress: 0 },
      { id: 'coverage', name: 'Coverage Analysis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Find Domain Videos
    this._updateStage(stages, 'find', 'in-progress', 0, 'Finding videos in domain...', onProgress, pipelineId, 'gaps', depth, startTime);
    const domainVideos = await this._findDomainVideos(domain);
    this._updateStage(stages, 'find', 'completed', 100, `Found ${domainVideos.length} videos`, onProgress, pipelineId, 'gaps', depth, startTime);

    if (domainVideos.length === 0) throw new Error('NO_VIDEOS_FOUND');

    // Stage 2: Extract Concepts
    this._updateStage(stages, 'concepts', 'in-progress', 0, 'Extracting concepts...', onProgress, pipelineId, 'gaps', depth, startTime);
    const allConcepts = await Promise.all(domainVideos.map(v => this._extractConcepts(v)));
    const uniqueConcepts = [...new Set(allConcepts.flat())];
    this._updateStage(stages, 'concepts', 'completed', 100, `Extracted ${uniqueConcepts.length} concepts`, onProgress, pipelineId, 'gaps', depth, startTime);

    // Stage 3: Analyze Coverage
    this._updateStage(stages, 'coverage', 'in-progress', 0, 'Analyzing coverage...', onProgress, pipelineId, 'gaps', depth, startTime);
    const coverage = await this._analyzeCoverage(uniqueConcepts, domain);
    this._updateStage(stages, 'coverage', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'gaps', depth, startTime);

    // Format content
    const content = `
# Knowledge Gap Analysis: ${domain}

## Well Covered Topics (${coverage.wellCovered.percentage}%)
${coverage.wellCovered.concepts.map(c => `- ${c}`).join('\n')}

## Partially Covered Topics (${coverage.partiallyCovered.percentage}%)
${coverage.partiallyCovered.concepts.map(c => `- ${c.name}: ${c.suggestion}`).join('\n')}

## Missing Topics (${coverage.missing.percentage}%)
${coverage.missing.concepts.map(c => `- ${c.name} (Priority: ${c.priority})`).join('\n')}

## Recommendations
${coverage.recommendations || 'Consider adding videos on the missing topics.'}
    `;

    return {
      title: `Gap Analysis: ${domain}`,
      content,
      sources: domainVideos.map(v => v.id),
      metadata: {
        llmCalls: domainVideos.length + 1,
        coverage
      }
    };
  }

  async _findDomainVideos(domain) {
    const embedding = await this.embeddingService.generateEmbedding(domain);
    const results = await this.embeddingStore.searchSummaries(embedding, 50);
    
    // Filter by relevance > 0.6
    const relevantResults = results.filter(r => r.score > 0.6);
    
    const videos = await Promise.all(relevantResults.map(r => this.videoEntryRepo.findById(r.videoId)));
    return videos.filter(v => v);
  }

  async _extractConcepts(video) {
    const prompt = `
    Video: "${video.title}"
    Summary: "${video.description?.substring(0, 500)}..."
    
    Extract 3-5 key technical concepts covered in this video.
    Return ONLY a JSON array of strings.
    Example: ["React Hooks", "State Management", "Context API"]
    `;

    const response = await this.ollamaClient.generate(prompt, { format: 'json' });
    try {
      return JSON.parse(response.response);
    } catch (e) {
      return [];
    }
  }

  async _analyzeCoverage(concepts, domain) {
    const prompt = `
    Domain: "${domain}"
    Covered Concepts:
    ${concepts.join(', ')}
    
    Compare these covered concepts to a typical complete curriculum for "${domain}".
    Identify what is well covered, partially covered, and missing.
    
    Return JSON:
    {
      "wellCovered": { "concepts": ["c1", "c2"], "percentage": 50 },
      "partiallyCovered": { "concepts": [{"name": "c3", "suggestion": "needs more depth"}], "percentage": 30 },
      "missing": { "concepts": [{"name": "c4", "priority": "high"}], "percentage": 20 },
      "recommendations": "text"
    }
    `;

    const response = await this.ollamaClient.generate(prompt, { format: 'json' });
    try {
      return JSON.parse(response.response);
    } catch (e) {
      console.error('Coverage analysis failed', e);
      return {
        wellCovered: { concepts: concepts, percentage: 100 },
        partiallyCovered: { concepts: [], percentage: 0 },
        missing: { concepts: [], percentage: 0 },
        recommendations: "Analysis failed."
      };
    }
  }

  _updateStage(stages, stageId, status, progress, details, onProgress, pipelineId, mode, depth, startTime) {
    const stageIndex = stages.findIndex(s => s.id === stageId);
    if (stageIndex !== -1) {
      stages[stageIndex] = { ...stages[stageIndex], status, progress, details };
      this._emitProgress(onProgress, pipelineId, mode, depth, stages[stageIndex], stages, startTime);
    }
  }

  // Helper to emit progress
  _emitProgress(onProgress, pipelineId, mode, depth, stage, allStages, startTime) {
    onProgress({
      pipelineId,
      mode,
      depth,
      currentStage: stage,
      allStages,
      elapsedTime: Date.now() - startTime
    });
  }
}
