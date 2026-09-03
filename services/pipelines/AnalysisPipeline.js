import { resolveTaskCall } from '../AIConfiguration.js';
import { CategoryRepository } from '../../models/CategoryRepository.js';
import { TagRepository } from '../../models/TagRepository.js';
import { Tag } from '../../models/Tag.js';
import { EmbeddingService } from '../EmbeddingService.js';

export default class AnalysisPipeline {
  constructor({ embeddingStore, embeddingService, videoEntryRepo, transcriptChunkRepo, aiClient, studyRepo, tagRepo }) {
    this.embeddingStore = embeddingStore;
    this.embeddingService = embeddingService;
    this.videoEntryRepo = videoEntryRepo;
    this.transcriptChunkRepo = transcriptChunkRepo;
    this.aiClient = aiClient;
    this.studyRepo = studyRepo || null;
    this.categoryRepo = new CategoryRepository();
    this.tagRepo = tagRepo || new TagRepository();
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
    const { topic, videoIds, categoryId, fuzzyMatch } = params;

    // Stage 0: Broad Retrieval (needed for fingerprint + cache lookup)
    const retrievalStage = { id: 'retrieval', label: 'Broad Retrieval', status: 'in-progress', progress: 0, details: 'Searching for relevant videos...' };
    onProgress({
      pipelineId, mode: 'analyze', depth,
      currentStage: retrievalStage,
      allStages: [retrievalStage],
      elapsedTime: Date.now() - startTime
    });

    const candidates = await this._broadRetrieval(topic, videoIds, categoryId, fuzzyMatch);

    retrievalStage.status = 'completed';
    retrievalStage.progress = 100;
    retrievalStage.details = `Found ${candidates.length} candidates`;
    onProgress({
      pipelineId, mode: 'analyze', depth,
      currentStage: retrievalStage,
      allStages: [retrievalStage],
      elapsedTime: Date.now() - startTime
    });

    if (candidates.length === 0) {
      throw new Error('NO_VIDEOS_FOUND');
    }

    // Compute fingerprint from candidates (before threshold filtering)
    const libraryFingerprint = this._computeLibraryFingerprint(candidates, depth);
    const cacheKey = this._buildCacheKey(topic, depth, libraryFingerprint);

    // Check cache
    const cachedResult = await this._getCachedResult(cacheKey);
    if (cachedResult) {
      console.log(`[AnalysisPipeline] Cache hit for key: ${cacheKey}`);
      onProgress({
        pipelineId, mode: 'analyze', depth,
        currentStage: { id: 'cache', label: 'Cache Hit', status: 'completed', progress: 100, details: 'Returning cached result' },
        allStages: [],
        elapsedTime: Date.now() - startTime
      });
      return this._resultFromCache(cachedResult);
    }

    // Cache miss — run full analysis
    let result;
    if (depth === 'quick') {
      result = await this._executeQuickDepth(topic, videoIds, categoryId, fuzzyMatch, onProgress, pipelineId, startTime, candidates);
    } else if (depth === 'deep') {
      result = await this._executeDeepDepth(topic, videoIds, categoryId, fuzzyMatch, onProgress, pipelineId, startTime, candidates);
    } else {
      result = await this._executeStandardDepth(topic, videoIds, categoryId, fuzzyMatch, onProgress, pipelineId, startTime, candidates);
    }

    // Cache the result
    await this._cacheResult(cacheKey, result, topic, depth, libraryFingerprint);

    return result;
  }

  async _executeStandardDepth(topic, videoIds, categoryId, fuzzyMatch, onProgress, pipelineId, startTime, candidates) {
    candidates = candidates || await this._broadRetrieval(topic, videoIds, categoryId, fuzzyMatch);
    const stages = [
      { id: 'retrieval', label: 'Broad Retrieval', status: 'completed', progress: 100 },
      { id: 'focused', label: 'Focused Retrieval', status: 'pending', progress: 0 },
      { id: 'synthesis', label: 'Synthesis', status: 'pending', progress: 0 },
      { id: 'tagging', label: 'Tag Generation', status: 'pending', progress: 0 }
    ];

    // Stage 2: Threshold Filtering (NO LLM call)
    const { filtered: relevantVideos, filterFallback } = this._filterByThreshold(candidates, 'standard');

    if (relevantVideos.length === 0) {
      throw new Error('NO_VIDEOS_FOUND');
    }

    // Stage 3: Focused Retrieval
    this._updateStage(stages, 'focused', 'in-progress', 0, 'Extracting key sections...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const videoSections = await this._focusedRetrieval(relevantVideos, topic);
    this._updateStage(stages, 'focused', 'completed', 100, `Extracted sections from ${videoSections.length} videos`, onProgress, pipelineId, 'analyze', 'standard', startTime);

    // Stage 4: Synthesis
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing analysis...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const content = await this._synthesizeSingle(videoSections, topic);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'standard', startTime);

    // Stage 5: Tag Generation
    this._updateStage(stages, 'tagging', 'in-progress', 0, 'Generating tags...', onProgress, pipelineId, 'analyze', 'standard', startTime);
    const tags = await this._generateTags(topic, content);
    this._updateStage(stages, 'tagging', 'completed', 100, `Generated ${tags.length} tags`, onProgress, pipelineId, 'analyze', 'standard', startTime);

    return {
      title: `Analysis: ${topic}`,
      content,
      tags,
      sources: relevantVideos.map(v => v.videoId),
      metadata: {
        llmCalls: 1 + 1 + 1, // Batch-refine + Synthesis + Tagging
        chunkCount: videoSections.reduce((acc, v) => acc + v.sections.length, 0),
        filterFallback
      }
    };
  }

  async _executeQuickDepth(topic, videoIds, categoryId, fuzzyMatch, onProgress, pipelineId, startTime, candidates) {
    candidates = candidates || await this._broadRetrieval(topic, videoIds, categoryId, fuzzyMatch);
    const stages = [
      { id: 'retrieval', label: 'Broad Retrieval', status: 'completed', progress: 100 },
      { id: 'synthesis', label: 'Synthesis', status: 'pending', progress: 0 },
      { id: 'tagging', label: 'Tag Generation', status: 'pending', progress: 0 }
    ];

    // Stage 2: Direct Synthesis (from summaries)
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing summary...', onProgress, pipelineId, 'analyze', 'quick', startTime);
    
    const context = candidates.slice(0, 5).map(c => {
      return `Video: ${c.video.title}
      Summary: ${c.video.aiInsights?.summary?.substring(0, 500) || c.video.title}`;
    }).join('\n\n');

    const prompt = `
    Topic: "${topic}"
    
    Source Material:
    ${context}
    
    Task: Write a quick summary of the topic based on these video descriptions.
    Format as Markdown.
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'quick', startTime);

    // Stage 3: Tag Generation
    this._updateStage(stages, 'tagging', 'in-progress', 0, 'Generating tags...', onProgress, pipelineId, 'analyze', 'quick', startTime);
    const tags = await this._generateTags(topic, response.content);
    this._updateStage(stages, 'tagging', 'completed', 100, `Generated ${tags.length} tags`, onProgress, pipelineId, 'analyze', 'quick', startTime);

    return {
      title: `Quick Analysis: ${topic}`,
      content: response.content,
      tags,
      sources: candidates.slice(0, 5).map(c => c.videoId),
      metadata: {
        llmCalls: 2, // Synthesis + Tagging
        chunkCount: 0
      }
    };
  }

  async _executeDeepDepth(topic, videoIds, categoryId, fuzzyMatch, onProgress, pipelineId, startTime, candidates) {
    candidates = candidates || await this._broadRetrieval(topic, videoIds, categoryId, fuzzyMatch);
    const stages = [
      { id: 'retrieval', label: 'Broad Retrieval', status: 'completed', progress: 100 },
      { id: 'focused', label: 'Focused Retrieval', status: 'pending', progress: 0 },
      { id: 'deep_retrieval', label: 'Deep Retrieval', status: 'pending', progress: 0 },
      { id: 'themes', label: 'Theme Organization', status: 'pending', progress: 0 },
      { id: 'synthesis', label: 'Multi-pass Synthesis', status: 'pending', progress: 0 },
      { id: 'tagging', label: 'Tag Generation', status: 'pending', progress: 0 }
    ];

    // Stage 2: Threshold Filtering (NO LLM call)
    const { filtered: relevantVideos, filterFallback } = this._filterByThreshold(candidates, 'deep');

    if (relevantVideos.length === 0) {
      throw new Error('NO_VIDEOS_FOUND');
    }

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
    const content = await this._synthesizeMulti(themes, topic, onProgress, pipelineId, startTime);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'deep', startTime);

    // Stage 7: Tag Generation
    this._updateStage(stages, 'tagging', 'in-progress', 0, 'Generating tags...', onProgress, pipelineId, 'analyze', 'deep', startTime);
    const tags = await this._generateTags(topic, content);
    this._updateStage(stages, 'tagging', 'completed', 100, `Generated ${tags.length} tags`, onProgress, pipelineId, 'analyze', 'deep', startTime);

    return {
      title: `Deep Analysis: ${topic}`,
      content,
      tags,
      sources: relevantVideos.map(v => v.videoId),
      metadata: {
        llmCalls: 1 + 1 + 1 + Object.keys(themes).length + 1 + 1, // batch-refine + batch-verify + theme-org + N-themes + combine + tag
        chunkCount: deepChunks.length,
        themes: Object.keys(themes),
        filterFallback
      }
    };
  }

  async _deepRetrieval(videoSections, topic) {
    // Flatten all sections and chunks
    const allItems = videoSections.flatMap(v => {
      const sections = v.sections.map(s => ({
        text: s.text,
        type: 'section',
        videoTitle: v.video.title,
        videoId: v.videoId,
        embedding: s.embedding
      }));
      const chunks = v.chunks ? v.chunks.map(c => ({
        text: c.transcriptText,
        type: 'chunk',
        videoTitle: v.video.title,
        videoId: v.videoId,
        embedding: c.embedding
      })) : [];
      return [...sections, ...chunks];
    });

    // Generate topic embedding for pre-filter
    const topicEmbedding = await this.embeddingService.generateEmbedding(topic);
    if (!topicEmbedding) {
      // Fallback: LLM-only path if embedding generation fails
      return this._deepRetrievalLLMOnly(allItems, topic);
    }
    const normalizedTopic = this.embeddingService.normalize(topicEmbedding);

    // Score items by embedding similarity (sections have embeddings; chunks may not)
    const itemsWithScore = [];
    for (const item of allItems) {
      let score = 0;
      if (item.embedding) {
        const itemEmbedding = Array.isArray(item.embedding)
          ? new Float32Array(item.embedding)
          : item.embedding;
        score = this.embeddingStore.computeSimilarity(normalizedTopic, itemEmbedding, true);
      }
      itemsWithScore.push({ ...item, score });
    }

    // Sort by score, take top-K for LLM verification
    itemsWithScore.sort((a, b) => b.score - a.score);
    const topItems = itemsWithScore.slice(0, 10);

    // Batch LLM verification on top items (1 call instead of N)
    const verificationPrompt = `
Topic: "${topic}"

For each item below, determine if it is highly relevant to the topic.

Items:
${topItems.map((item, i) => `${i+1}. [${item.type}] "${item.text.substring(0, 200)}"`).join('\n')}

Respond ONLY with JSON: { "verified": [1, 3, 5] }
(1-based indices of items that are highly relevant)
`;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const verificationResponse = await this.aiClient.generate(model, verificationPrompt, { format: 'json', thinkingMode });

    let verifiedItems = [];
    try {
      const parsed = this._parseJSON(verificationResponse.content);
      const verifiedIndices = parsed.verified || [];
      verifiedItems = verifiedIndices
        .map(idx => topItems[idx - 1])
        .filter(item => item !== undefined);
    } catch (e) {
      console.warn('Batch verification JSON parse failed, keeping top 3 by score', e);
      verifiedItems = topItems.slice(0, 3);
    }

    return verifiedItems;
  }

  /**
   * Fallback: LLM-only deep retrieval when embedding generation fails.
   * @private
   */
  async _deepRetrievalLLMOnly(allItems, topic) {
    const CHUNK_SIZE = 10;
    const verifiedItems = [];

    for (let i = 0; i < allItems.length; i += CHUNK_SIZE) {
      const chunk = allItems.slice(i, i + CHUNK_SIZE);

      const verificationPrompt = `
Topic: "${topic}"

For each item below, determine if it is highly relevant to the topic.

Items:
${chunk.map((item, idx) => `${idx+1}. [${item.type}] "${item.text.substring(0, 200)}"`).join('\n')}

Respond ONLY with JSON: { "verified": [1, 3] }
(1-based indices of items that are highly relevant)
`;

      const { model, thinkingMode } = await resolveTaskCall('analysis');
      try {
        const response = await this.aiClient.generate(model, verificationPrompt, { format: 'json', thinkingMode });
        const parsed = this._parseJSON(response.content);
        const verifiedIndices = parsed.verified || [];
        for (const idx of verifiedIndices) {
          if (chunk[idx - 1]) {
            verifiedItems.push(chunk[idx - 1]);
          }
        }
      } catch (e) {
        console.warn(`LLM-only verification failed for chunk starting at ${i}`, e);
      }
    }

    return verifiedItems;
  }

  async _organizeThemes(chunks, topic) {
    const prompt = `
    Topic: "${topic}"
    Chunks:
    ${chunks.map((c, i) => `${i+1}. ${c.text}`).join('\n')}
    
    Group these chunks into 3-5 key themes.
    Return JSON: { "Theme Name": [chunk_indices] }
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });
    try {
      const mapping = this._parseJSON(response.content);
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

  async _synthesizeMulti(themes, topic, onProgress = null, pipelineId = null, startTime = null) {
    const themeEntries = Object.entries(themes);
    const totalThemes = themeEntries.length;
    let completedThemes = 0;

    // Pass 1: Analyze each theme in parallel
    const themePromises = themeEntries.map(async ([theme, chunks]) => {
      const prompt = `
      Topic: "${topic}"
      Theme: "${theme}"
      Content:
      ${chunks.map(c => `- ${c.text} (${c.videoTitle})`).join('\n')}

      Write a detailed section about this theme.
      `;

      const { model, thinkingMode } = await resolveTaskCall('analysis');
      const response = await this.aiClient.generate(model, prompt, { thinkingMode });
      const summary = `## ${theme}\n\n${response.content}`;

      // Emit partial result on resolution
      completedThemes++;
      if (onProgress) {
        onProgress({
          pipelineId,
          mode: 'analyze',
          depth: 'deep',
          currentStage: { id: 'synthesis', label: 'Multi-pass Synthesis', status: 'in-progress', progress: Math.round((completedThemes / totalThemes) * 80), details: `Analyzed theme: ${theme}` },
          allStages: [],
          elapsedTime: startTime ? Date.now() - startTime : 0,
          partialResults: {
            themeName: theme,
            themeSummary: summary,
            completed: completedThemes,
            total: totalThemes
          }
        });
      }

      return { theme, summary };
    });

    const results = await Promise.allSettled(themePromises);

    // Collect successful analyses (order doesn't matter for combination)
    const themeAnalyses = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        themeAnalyses.push(result.value.summary);
      } else {
        console.warn('Theme analysis failed:', result.reason);
      }
    }

    // If ALL themes failed, return a fallback
    if (themeAnalyses.length === 0) {
      return `## Analysis\n\nTheme analysis failed for all ${totalThemes} themes.`;
    }

    // Pass 2: Combine (same as before)
    const prompt = `
    Topic: "${topic}"
    Sections:
    ${themeAnalyses.join('\n\n')}

    Write a cohesive introduction and conclusion to wrap these sections into a complete deep analysis.
    Return the full markdown.
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    return response.content;
  }

  async _executeCompare(params, depth, onProgress, pipelineId, startTime) {
    const { videoIds, topic } = params;

    if (!videoIds || videoIds.length < 2) {
      throw new Error('INSUFFICIENT_VIDEOS_FOR_COMPARISON');
    }

    // Hard cap at 7
    const HARD_CAP = 7;
    if (videoIds && videoIds.length > HARD_CAP) {
      throw new Error(`TOO_MANY_VIDEOS_FOR_COMPARISON: Maximum ${HARD_CAP} videos allowed. Use /analyze with videoIds for larger sets.`);
    }

    // Soft cap warning at 5
    const SOFT_CAP = 5;
    if (videoIds && videoIds.length > SOFT_CAP) {
      onProgress({
        pipelineId,
        mode: 'compare',
        depth,
        currentStage: { id: 'warning', label: 'Quality Warning', status: 'in-progress', progress: 0, details: `${videoIds.length} videos — quality may degrade` },
        allStages: [],
        elapsedTime: Date.now() - startTime,
        warning: `Using ${videoIds.length} videos (recommended: ≤${SOFT_CAP}). Comparison quality may degrade.`
      });
    }

    const stages = [
      { id: 'extract', label: 'Content Extraction', status: 'pending', progress: 0 },
      { id: 'similarity', label: 'Similarity Check', status: 'pending', progress: 0 },
      { id: 'individual', label: 'Individual Analysis', status: 'pending', progress: 0 },
      { id: 'synthesis', label: 'Comparative Synthesis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Extract Content
    this._updateStage(stages, 'extract', 'in-progress', 0, 'Extracting content from videos...', onProgress, pipelineId, 'compare', depth, startTime);
    const videoContent = await this._extractVideoContent(videoIds, topic, depth);
    this._updateStage(stages, 'extract', 'completed', 100, `Extracted content from ${videoContent.length} videos`, onProgress, pipelineId, 'compare', depth, startTime);

    // Stage 1.5: Embedding Similarity Pre-Comparison (zero LLM cost)
    this._updateStage(stages, 'similarity', 'in-progress', 0, 'Computing pairwise similarities...', onProgress, pipelineId, 'compare', depth, startTime);
    const similarities = await this._computePairwiseSimilarities(videoContent);
    const nearDuplicates = this._findNearDuplicates(similarities);
    const mostDifferent = similarities[0] || null;
    const synthesisFocus = mostDifferent
      ? `Video ${mostDifferent.i + 1} and Video ${mostDifferent.j + 1} are most different (similarity: ${mostDifferent.similarity.toFixed(2)}). Pay particular attention to their differences.`
      : null;

    if (nearDuplicates.length > 0) {
      onProgress({
        pipelineId,
        mode: 'compare',
        depth,
        currentStage: { id: 'similarity', label: 'Similarity Check', status: 'completed', progress: 100, details: `${nearDuplicates.length} near-duplicate pair(s) detected` },
        allStages: [],
        elapsedTime: Date.now() - startTime,
        warning: `Near-duplicate videos detected (similarity ≥ 0.92). The comparison may not be informative.`
      });
    }
    this._updateStage(stages, 'similarity', 'completed', 100, `${similarities.length} pair(s) scored`, onProgress, pipelineId, 'compare', depth, startTime);

    // Stage 2: Individual Analysis (batched)
    this._updateStage(stages, 'individual', 'in-progress', 0, 'Analyzing videos...', onProgress, pipelineId, 'compare', depth, startTime);
    const analyses = await this._analyzeIndividualBatch(videoContent, topic);
    this._updateStage(stages, 'individual', 'completed', 100, `Analyzed ${analyses.length} videos`, onProgress, pipelineId, 'compare', depth, startTime);

    // Stage 3: Comparative Synthesis
    this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing comparison...', onProgress, pipelineId, 'compare', depth, startTime);
    const sectionEvidence = this._formatSectionEvidence(videoContent);

    let synthesisTopic = topic;
    let topicFreeNote = null;

    if (!topic || topic.trim() === '') {
      const axes = await this._inferComparisonAxes(videoContent, similarities);
      if (axes) {
        topicFreeNote = `No explicit topic was given. Based on the content, the most significant differences between "${axes.videoA}" and "${axes.videoB}" appear to be: ${axes.axes.map(a => `"${a.titleA}" vs "${a.titleB}"`).join(', ')}. Focus the comparison on these.`;
        synthesisTopic = 'their differences and similarities';
      }
    }

    const content = await this._comparePerspectives(analyses, synthesisTopic, synthesisFocus, sectionEvidence, topicFreeNote);
    this._updateStage(stages, 'synthesis', 'completed', 100, 'Comparison complete', onProgress, pipelineId, 'compare', depth, startTime);

    return {
      title: synthesisTopic ? `Comparison: ${synthesisTopic}` : 'Comparison',
      content,
      sources: videoIds,
      metadata: {
        llmCalls: 2, // Batch individual analysis (1) + Synthesis (1)
        comparisonDimensions: null // TODO: Implement deep comparison dimensions
      }
    };
  }

  _isYoutubeId(id) {
    return typeof id === 'string' && id.length === 11 && /^[A-Za-z0-9_-]+$/.test(id);
  }

  async _resolveVideoIds(videoIds) {
    const resolved = [];
    for (const id of videoIds) {
      if (this._isYoutubeId(id)) {
        const video = await this.videoEntryRepo.findByYoutubeId(id);
        if (video) {
          resolved.push(video.videoEntryId);
        }
      } else {
        resolved.push(id);
      }
    }
    return resolved;
  }

  async _extractVideoContent(videoIds, topic, depth) {
    // Resolve youtubeIds to videoEntryIds
    const resolvedIds = await this._resolveVideoIds(videoIds);

    // Fetch videos
    const videos = await Promise.all(resolvedIds.map(id => this.videoEntryRepo.findById(id)));
    const validVideos = videos.filter(v => v);

    if (validVideos.length < resolvedIds.length) {
      const missing = resolvedIds.length - validVideos.length;
      console.warn(`[Compare] ${missing} video ID(s) not found, proceeding with ${validVideos.length}`);
    }

    if (validVideos.length < 2) {
      throw new Error('VIDEO_NOT_FOUND: Fewer than 2 valid videos found');
    }

    if (depth === 'quick') {
      // Just summaries
      return validVideos.map(v => ({
        video: v,
        content: v.aiInsights?.summary || `No summary available for "${v.title}".`
      }));
    }

    // Standard/Deep: Get sections
    // Reuse _focusedRetrieval logic but per video
    const relevantVideos = validVideos.map(v => ({ videoId: v.id, video: v }));
    const videoSections = await this._focusedRetrieval(relevantVideos, topic);
    
    return videoSections.map(vs => {
      const sectionsText = vs.sections.map(s => `[Section]: ${s.text}`).join('\n\n');
      const chunksText = vs.chunks ? vs.chunks.map(c => `[Transcript Quote]: ${c.transcriptText}`).join('\n\n') : '';

      return {
        video: vs.video,
        content: `${sectionsText}\n\n${chunksText}`,
        sections: vs.sections,
        chunks: vs.chunks
      };
    });
  }

  async _analyzeIndividual(videoContent, topic) {
    const prompt = `
    Topic: "${topic}"
    Video: "${videoContent.video.title}"
    Content:
    ${videoContent.content.substring(0, 2000)}...
    
    Analyze how this video approaches the topic. What are the key points and perspective?
    `;
    
    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    return {
      videoId: videoContent.video.title,
      videoTitle: videoContent.video.title,
      analysis: response.content
    };
  }

  async _analyzeIndividualBatch(videoContent, topic) {
    const batchPrompt = `
Topic: "${topic}"

For each video below, write a self-contained analysis of how it approaches the topic.
Analyze each video INDEPENDENTLY — do not compare them to each other yet.

${videoContent.map((vc, i) => `VIDEO ${i + 1}: "${vc.video.title}"
Summary: ${vc.video.aiInsights?.summary?.substring(0, 300) || vc.video.title}
Key sections:
${vc.sections?.slice(0, 3).map(s => `  - ${s.text?.substring(0, 150) || s.title || 'Section'}`).join('\n') || '  (no sections available)'}
`).join('\n')}

Respond ONLY with JSON:
{
  "analyses": [
    { "videoId": "video-1", "videoTitle": "Title 1", "analysis": "..." },
    { "videoId": "video-2", "videoTitle": "Title 2", "analysis": "..." }
  ]
}
`;

    const { model, thinkingMode } = await resolveTaskCall('analysis');

    try {
      const response = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });
      const parsed = this._parseJSON(response.content);
      const analyses = parsed.analyses || [];

      if (analyses.length !== videoContent.length) {
        console.warn(`Batch returned ${analyses.length} analyses for ${videoContent.length} videos — filling gaps individually`);
        for (let i = 0; i < videoContent.length; i++) {
          if (!analyses[i]) {
            const fallback = await this._analyzeIndividual(videoContent[i], topic);
            analyses[i] = { videoId: videoContent[i].video.title, videoTitle: videoContent[i].video.title, analysis: fallback.analysis };
          }
        }
      }

      return analyses;
    } catch (e) {
      console.warn('Batch individual analysis failed, falling back to serial calls', e);
      const analyses = [];
      for (const vc of videoContent) {
        const result = await this._analyzeIndividual(vc, topic);
        analyses.push({ videoId: vc.video.title, videoTitle: vc.video.title, analysis: result.analysis });
      }
      return analyses;
    }
  }

  _formatTimestamp(seconds) {
    if (!seconds && seconds !== 0) return 'unknown';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  _formatSectionEvidence(videoContent) {
    return videoContent.map((vc, i) => {
      const sections = vc.sections || [];
      const transcript = vc.video?.transcript || [];
      if (sections.length === 0) return null;

      return `VIDEO ${i + 1} ("${vc.video.title}"):\n${sections.map((s, j) => {
        const start = s.segStart != null ? transcript[s.segStart]?.start ?? 0 : (s.repStart ?? 0);
        return `  § ${s.title || `Section ${j + 1}`} (${this._formatTimestamp(start)}): ${s.text.substring(0, 200)}`;
      }).join('\n')}`;
    }).filter(Boolean).join('\n\n');
  }

  async _comparePerspectives(analyses, topic, synthesisFocus = null, sectionEvidence = null, topicFreeNote = null) {
    const dimensions = ['Depth', 'Approach', 'Assumed background', 'Target audience', 'Unique contribution', 'Consensus points', 'Points of tension'];

    const prompt = `
Topic: "${topic}"

Video Analyses:
${analyses.map(a => `### ${a.videoTitle}\n${a.analysis}`).join('\n\n')}

${sectionEvidence ? `Available Section Evidence:\n${sectionEvidence}` : ''}

Compare these video analyses on "${topic}" across these specific dimensions:
${dimensions.join(', ')}

For each dimension, cite which video(s) you're drawing from.
${synthesisFocus ? `\n${synthesisFocus}\n` : ''}
${topicFreeNote ? `\n${topicFreeNote}\n` : ''}

Respond with a Markdown report using these exact section headers:
## Overview
## Depth
## Approach
## Assumed background
## Target audience
## Unique contribution
## Consensus points
## Points of tension
## Synthesis
`;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    return response.content;
  }

  /**
   * Compute pairwise L1 embedding similarities between all comparison videos.
   * Zero LLM cost — pure dot product in JavaScript.
   * @param {Array<{video: Object}>} videos - Video content entries with .video.embedding
   * @returns {Promise<Array<{i: number, j: number, similarity: number}>>} Sorted most-different-first
   * @private
   */
  async _computePairwiseSimilarities(videos) {
    const similarities = [];
    for (let i = 0; i < videos.length; i++) {
      for (let j = i + 1; j < videos.length; j++) {
        let sim = 0;
        const embA = videos[i].video?.embedding;
        const embB = videos[j].video?.embedding;
        if (embA && embB && embA.length === embB.length) {
          const a = Array.isArray(embA) ? new Float32Array(embA) : embA;
          const b = Array.isArray(embB) ? new Float32Array(embB) : embB;
          sim = this.embeddingStore.dotProduct(a, b);
        }
        similarities.push({ i, j, similarity: sim });
      }
    }
    similarities.sort((a, b) => a.similarity - b.similarity);
    return similarities;
  }

  /**
   * Find near-duplicate video pairs by similarity threshold.
   * @param {Array<{i: number, j: number, similarity: number}>} similarities - Pairwise similarities
   * @param {number} threshold - Similarity threshold (default: 0.92)
   * @returns {Array<{i: number, j: number, similarity: number}>} Pairs above threshold
   * @private
   */
  _findNearDuplicates(similarities, threshold = 0.92) {
    return similarities.filter(s => s.similarity >= threshold);
  }

  /**
   * Infer comparison axes from embedding divergence when no topic is given.
   * Finds the most different video pair, then identifies the most divergent
   * section pairs between them.
   * @param {Array<{video: Object, sections: Array}>} videos - Video content entries
   * @param {Array<{i: number, j: number, similarity: number}>} similarities - Pairwise similarities
   * @returns {Promise<{videoA: string, videoB: string, overallSimilarity: number, axes: Array<{titleA: string, titleB: string, similarity: number}>} | null>}
   * @private
   */
  async _inferComparisonAxes(videos, similarities) {
    const mostDifferent = similarities[0];
    if (!mostDifferent) return null;

    const videoA = videos[mostDifferent.i];
    const videoB = videos[mostDifferent.j];

    const sectionSimilarities = [];
    for (const sectionA of (videoA.sections || [])) {
      for (const sectionB of (videoB.sections || [])) {
        if (sectionA.embedding && sectionB.embedding) {
          const a = Array.isArray(sectionA.embedding) ? new Float32Array(sectionA.embedding) : sectionA.embedding;
          const b = Array.isArray(sectionB.embedding) ? new Float32Array(sectionB.embedding) : sectionB.embedding;
          const sim = this.embeddingStore.dotProduct(a, b);
          sectionSimilarities.push({ sectionA, sectionB, similarity: sim });
        }
      }
    }

    sectionSimilarities.sort((a, b) => a.similarity - b.similarity);
    const topDivergent = sectionSimilarities.slice(0, 3);

    if (topDivergent.length === 0) return null;

    return {
      videoA: videoA.video.title,
      videoB: videoB.video.title,
      overallSimilarity: mostDifferent.similarity,
      axes: topDivergent.map(d => ({
        titleA: d.sectionA.title || 'Section',
        titleB: d.sectionB.title || 'Section',
        similarity: d.similarity
      }))
    };
  }

  // --- Helper Methods ---

  async _broadRetrieval(topic, videoIds, categoryId = null, fuzzyMatch = false) {
    // If categoryId is provided and no explicit videoIds, resolve category → videoIds
    if (categoryId && (!videoIds || videoIds.length === 0)) {
      let categoryIds = [categoryId];

      // Expand to semantically similar categories if fuzzy matching is enabled
      if (fuzzyMatch) {
        try {
          const similar = await this.categoryRepo.findSimilarCategories(categoryId);
          categoryIds = categoryIds.concat(similar.map(s => s.categoryId));
        } catch (e) {
          console.warn(`[AnalysisPipeline] Fuzzy category expansion failed, using exact match only:`, e);
        }
      }

      videoIds = [];
      for (const catId of categoryIds) {
        const ids = await this.videoEntryRepo.getVideoIdsByCategoryId(catId);
        videoIds = videoIds.concat(ids);
      }

      // Dedupe
      videoIds = [...new Set(videoIds)];

      if (videoIds.length === 0) {
        return [];
      }
    }

    if (videoIds && videoIds.length > 0) {
      // If explicit videoIds provided, fetch them
      const videos = await Promise.all(videoIds.map(id => this.videoEntryRepo.findById(id)));
      return videos.filter(v => v).map(v => ({ videoId: v.videoEntryId, relevance: 1.0, video: v }));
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

  /**
   * Filter candidates by embedding-score threshold.
   * @param {Array<{relevance: number}>} candidates - Broad retrieval results
   * @param {string} depth - 'quick' | 'standard' | 'deep'
   * @returns {{ filtered: Array, filterFallback: boolean }}
   * @private
   */
  _filterByThreshold(candidates, depth) {
    const thresholds = { quick: 0.70, standard: 0.65, deep: 0.58 };
    const threshold = thresholds[depth] ?? 0.65;

    const filtered = candidates.filter(c => c.relevance >= threshold);

    if (filtered.length === 0 && candidates.length > 0) {
      // Graceful degradation: keep top 5 by relevance
      const fallback = [...candidates].sort((a, b) => b.relevance - a.relevance).slice(0, 5);
      return { filtered: fallback, filterFallback: true };
    }

    return { filtered, filterFallback: false };
  }

  async _focusedRetrieval(relevantVideos, topic) {
    // 1. Batch generate all refined queries in a single LLM call
    const batchPrompt = `
Topic: "${topic}"

For each video below, write a focused search query (1-2 sentences)
that will retrieve the most relevant sections from that specific video.

Videos:
${relevantVideos.map((v, i) => `${i+1}. ${v.video.title}
   Summary: ${v.video.aiInsights?.summary?.substring(0, 300) || v.video.title}`).join('\n')}

Respond ONLY with JSON: { "queries": ["query1", "query2", ...] }
`;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const batchResponse = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

    let refinedQueries;
    try {
      const parsed = this._parseJSON(batchResponse.content);
      refinedQueries = parsed.queries || [];
    } catch (e) {
      console.warn('Batch refined query generation failed, falling back to individual calls', e);
      refinedQueries = [];
    }

    // 2. Validate count; fall back to individual calls for missing indices
    if (refinedQueries.length !== relevantVideos.length) {
      console.warn(`Batch returned ${refinedQueries.length} queries for ${relevantVideos.length} videos — filling gaps individually`);
      for (let i = 0; i < relevantVideos.length; i++) {
        if (!refinedQueries[i]) {
          const fallbackPrompt = `
Topic: "${topic}"
Video: "${relevantVideos[i].video.title}"
Summary: "${relevantVideos[i].video.aiInsights?.summary?.substring(0, 300) || relevantVideos[i].video.title}"

Generate a search query to find relevant sections about the topic.
Return ONLY the query string.
`;
          try {
            const fallbackResponse = await this.aiClient.generate(model, fallbackPrompt, { thinkingMode });
            refinedQueries[i] = fallbackResponse.content.trim();
          } catch (fallbackErr) {
            console.warn(`Fallback query generation failed for video ${i}`, fallbackErr);
            refinedQueries[i] = topic; // ultimate fallback: use topic as query
          }
        }
      }
    }

    // 3. For each video + its batched query: embed + search
    const results = [];
    for (let i = 0; i < relevantVideos.length; i++) {
      const item = relevantVideos[i];
      const refinedQuery = refinedQueries[i];

      const embedding = await this.embeddingService.generateEmbedding(refinedQuery);

      // Search Sections (Level 2) — within this video's own sections
      let topSections = [];
      if (item.video.sections && item.video.sections.length > 0) {
        const sectionsWithScore = item.video.sections.map(section => {
          let score = 0;
          if (section.embedding) {
            const sectionEmbedding = Array.isArray(section.embedding) ? new Float32Array(section.embedding) : section.embedding;
            score = this.embeddingStore.computeSimilarity(embedding, sectionEmbedding, true);
          }
          return { ...section, score };
        });
        sectionsWithScore.sort((a, b) => b.score - a.score);
        topSections = sectionsWithScore.slice(0, 3);
      }

      // Search Chunks (Level 3) — within this video's chunks
      let topChunks = [];
      try {
        const allChunks = await this.transcriptChunkRepo.getChunksByVideoId(item.videoId);
        if (allChunks && allChunks.length > 0) {
          const chunksWithEmbeddings = allChunks.filter(c => c.embedding);
          if (chunksWithEmbeddings.length > 0) {
            const chunksWithScore = chunksWithEmbeddings.map(chunk => {
              const chunkEmbedding = Array.isArray(chunk.embedding) ? new Float32Array(chunk.embedding) : chunk.embedding;
              const score = this.embeddingStore.computeSimilarity(embedding, chunkEmbedding, true);
              return { ...chunk, score };
            });
            chunksWithScore.sort((a, b) => b.score - a.score);
            topChunks = chunksWithScore.slice(0, 3);
          }
        }
      } catch (e) {
        console.warn(`Failed to fetch chunks for video ${item.videoId}`, e);
      }

      results.push({
        videoId: item.videoId,
        video: item.video,
        refinedQuery,
        sections: topSections,
        chunks: topChunks
      });
    }
    return results;
  }

  async _synthesizeSingle(videoSections, topic) {
    const context = videoSections.map(v => {
      const sectionsText = v.sections.map(s => {
        // Tolerant title read: RS artifact uses title/chapterTitle; legacy persisted entries use sectionTitle.
        const label = s.chapterTitle ?? s.title ?? s.sectionTitle ?? 'Section';
        return `- [Section] ${label}: ${s.text}`;
      }).join('\n');
      const chunksText = v.chunks.map(c => `- [Quote ${c.startTimestamp}s]: ${c.transcriptText}`).join('\n');
      
      return `Video: ${v.video.title}
      
      Relevant Sections:
      ${sectionsText}
      
      Specific Quotes (Evidence):
      ${chunksText}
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

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    return response.content;
  }

  async _executeGaps(params, depth, onProgress, pipelineId, startTime) {
    const { domain, categoryId, fuzzyMatch } = params;
    
    const stages = [
      { id: 'find', label: 'Domain Discovery', status: 'pending', progress: 0 },
      { id: 'concepts', label: 'Concept Extraction', status: 'pending', progress: 0 },
      { id: 'coverage', label: 'Coverage Analysis', status: 'pending', progress: 0 }
    ];

    // Stage 1: Find Domain Videos
    this._updateStage(stages, 'find', 'in-progress', 0, 'Finding videos in domain...', onProgress, pipelineId, 'gaps', depth, startTime);
    const domainVideos = await this._findDomainVideos(domain, categoryId, fuzzyMatch);
    this._updateStage(stages, 'find', 'completed', 100, `Found ${domainVideos.length} videos`, onProgress, pipelineId, 'gaps', depth, startTime);

    if (domainVideos.length === 0) throw new Error('NO_VIDEOS_FOUND');

    // Compute fingerprint and check cache
    const fingerprint = await this._computeGapsFingerprint(domain, domainVideos);
    const normalizedDomain = domain.toLowerCase().trim().replace(/\s+/g, '-');
    const cacheKey = `gaps::${normalizedDomain}::${depth}::${fingerprint}`;
    const cachedResult = await this._getCachedResult(cacheKey);

    if (cachedResult) {
      console.log(`[AnalysisPipeline] Gaps cache hit for key: ${cacheKey}`);
      onProgress({
        pipelineId,
        mode: 'gaps',
        depth,
        currentStage: { id: 'cache', label: 'Cache Hit', status: 'completed', progress: 100, details: 'Returning cached result' },
        allStages: [],
        elapsedTime: Date.now() - startTime
      });
      return this._resultFromGapsCache(cachedResult);
    }

    // Stage 2: Extract Concepts (batched)
    this._updateStage(stages, 'concepts', 'in-progress', 0, 'Extracting concepts...', onProgress, pipelineId, 'gaps', depth, startTime);

    // Batch extract concepts from all videos
    const allConcepts = await this._extractConceptsBatch(domainVideos, domain);

    // Flatten and cluster by embedding similarity (replaces string-based Set dedup)
    const allExtracted = allConcepts.flat();
    const uniqueConcepts = await this._clusterConcepts(allExtracted);

    // Embedding-based concept matching (replaces regex scan)
    const verifiedConcepts = await this._matchConceptsEmbeddings(uniqueConcepts, domainVideos);

    // Cross-reference against existing tag taxonomy
    const conceptsWithTagRef = await this._crossReferenceTags(verifiedConcepts);

    this._updateStage(stages, 'concepts', 'completed', 100, `Extracted ${uniqueConcepts.length} concepts`, onProgress, pipelineId, 'gaps', depth, startTime);

    // Stage 3: Analyze Coverage
    this._updateStage(stages, 'coverage', 'in-progress', 0, 'Analyzing coverage...', onProgress, pipelineId, 'gaps', depth, startTime);

    // Step 1: Generate reference curriculum
    const curriculum = await this._generateCurriculum(domain);

    // Step 2: Compare covered concepts against curriculum
    const coverage = await this._analyzeCoverage(conceptsWithTagRef, domain, curriculum);
    this._updateStage(stages, 'coverage', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'gaps', depth, startTime);

    // Step 2b: Reclassify missing concepts by checking all library videos
    const missingConcepts = coverage.missing?.concepts || [];
    const reclassifiedMissing = await this._reclassifyMissingConcepts(missingConcepts, domainVideos);
    coverage.missing.concepts = reclassifiedMissing;

    // Step 2c: Generate search links for genuinely missing concepts
    // (those NOT reclassified as "covered_elsewhere")
    const genuinelyMissing = reclassifiedMissing.filter(c => c.coverage !== 'covered_elsewhere');
    const missingWithLinks = this._generateSearchLinks(genuinelyMissing, domain);

    // Step 3: Organize concepts into hierarchy (levels + prerequisites)
    const hierarchy = await this._organizeConceptHierarchy(conceptsWithTagRef, domain);

    // Format content
    const content = `
# Knowledge Gap Analysis: ${domain}

## Well Covered Topics (${coverage.wellCovered.percentage}%)
${coverage.wellCovered.concepts.map(c => `- ${c}`).join('\n')}

## Partially Covered Topics (${coverage.partiallyCovered.percentage}%)
${coverage.partiallyCovered.concepts.map(c => `- ${c.name}: ${c.suggestion}`).join('\n')}

## Missing Topics (${coverage.missing.percentage}%)
${missingWithLinks.map(c => {
  const name = typeof c === 'string' ? c : c.concept || c.name;
  const priority = c.priority ? ` (Priority: ${c.priority})` : '';
  const link = c.searchUrl ? ` [🔗](${c.searchUrl})` : '';
  return `- ${name}${priority}${link}`;
}).join('\n')}

## Concept Hierarchy
### Foundations
${hierarchy.foundations.map(c => `- ${c}`).join('\n') || '- (none identified)'}

### Intermediate
${hierarchy.intermediate.map(c => `- ${c}`).join('\n') || '- (none identified)'}

### Advanced
${hierarchy.advanced.map(c => `- ${c}`).join('\n') || '- (none identified)'}

### Prerequisites
${hierarchy.prerequisites.map(p => `- **${p.before}** → **${p.after}**`).join('\n') || '- (none identified)'}

## Recommendations
${coverage.recommendations || 'Consider adding videos on the missing topics.'}
    `;

    const result = {
      title: `Gap Analysis: ${domain}`,
      content,
      sources: domainVideos.map(v => v.id),
      metadata: {
        llmCalls: 4, // Batch extraction + curriculum generation + coverage analysis + concept hierarchy
        coverage,
        hierarchy
      }
    };

    // Cache the result
    await this._cacheGapsResult(cacheKey, result, domain, depth, fingerprint);

    return result;
  }

  async _findDomainVideos(domain, categoryId = null, fuzzyMatch = false) {
    const embedding = await this.embeddingService.generateEmbedding(domain);
    let eligibleIds = null;
    if (categoryId) {
      const categoryRepo = this.categoryRepo;
      const categoryIds = [categoryId];
      if (fuzzyMatch) {
        try {
          const similar = await categoryRepo.findSimilarCategories(categoryId);
          categoryIds.push(...similar.map(s => s.categoryId));
        } catch (e) {
          console.warn(`[AnalysisPipeline] Fuzzy category expansion failed in _findDomainVideos:`, e);
        }
      }
      eligibleIds = [];
      for (const catId of categoryIds) {
        const ids = await this.videoEntryRepo.getVideoIdsByCategoryId(catId);
        eligibleIds.push(...ids);
      }
      eligibleIds = [...new Set(eligibleIds)];
      if (eligibleIds.length === 0) return [];
    }
    const results = await this.embeddingStore.searchSummaries(embedding, 50, { allowedIds: eligibleIds });
    
    // Filter by relevance > 0.6
    const relevantResults = results.filter(r => r.score > 0.6);
    
    const videos = await Promise.all(relevantResults.map(r => this.videoEntryRepo.findById(r.videoId)));
    return videos.filter(v => v);
  }

  async _extractConcepts(video) {
    const prompt = `
    Video: "${video.title}"
    Summary: "${video.aiInsights?.summary?.substring(0, 500) || video.title}"

    Extract 3-5 key technical concepts covered in this video.
    Return ONLY a JSON array of strings.
    Example: ["React Hooks", "State Management", "Context API"]
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });
    try {
      return this._parseJSON(response.content);
    } catch (e) {
      return [];
    }
  }

  async _extractConceptsBatch(videos, domain) {
    const batchPrompt = `
Domain: "${domain}"

For each video below, extract 3-5 key technical concepts covered in that video.
Analyze each video INDEPENDENTLY.

${videos.map((v, i) => `VIDEO ${i + 1}: "${v.title}"
Summary: ${v.aiInsights?.summary?.substring(0, 500) || v.title}`).join('\n\n')}

Respond ONLY with JSON:
{
  "concepts": [
    { "videoIndex": 0, "concepts": ["concept1", "concept2"] },
    { "videoIndex": 1, "concepts": ["concept3", "concept4"] }
  ]
}
`;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

    try {
      const parsed = this._parseJSON(response.content);
      const results = parsed.concepts || [];

      if (results.length !== videos.length) {
        console.warn(`Batch returned concepts for ${results.length} of ${videos.length} videos — filling gaps individually`);
        for (let i = 0; i < videos.length; i++) {
          if (!results.find(r => r.videoIndex === i)) {
            const fallback = await this._extractConcepts(videos[i]);
            results.push({ videoIndex: i, concepts: fallback });
          }
        }
      }

      return results.map(r => r.concepts || []);
    } catch (e) {
      console.warn('Batch concept extraction failed, falling back to serial calls', e);
      const allConcepts = [];
      for (const v of videos) {
        allConcepts.push(await this._extractConcepts(v));
      }
      return allConcepts;
    }
  }

  /**
   * Cluster concepts by embedding similarity and return canonical names.
   * Replaces string-based dedup: "gradient descent", "SGD", "stochastic optimization"
   * merge into one canonical concept.
   *
   * @param {string[]} concepts - Flat array of extracted concept strings
   * @returns {Promise<string[]>} Array of canonical concept names (one per cluster)
   * @private
   */
  async _clusterConcepts(concepts) {
    if (concepts.length === 0) return [];

    // Filter empty strings (generateEmbedding throws on empty)
    const validConcepts = concepts.filter(c => typeof c === 'string' && c.trim().length > 0);
    if (validConcepts.length === 0) return [];

    // Generate embeddings for all concepts (serial — matches background pipeline pattern)
    const conceptEmbeddings = [];
    for (const concept of validConcepts) {
      try {
        const embedding = await this.embeddingService.generateEmbedding(concept);
        conceptEmbeddings.push(embedding ? this.embeddingService.normalize(embedding) : null);
      } catch {
        conceptEmbeddings.push(null);
      }
    }

    // Cluster by similarity (greedy: seed + merge where dot product > threshold)
    const clusters = [];
    const assigned = new Set();
    const threshold = 0.88;

    for (let i = 0; i < validConcepts.length; i++) {
      if (assigned.has(i) || !conceptEmbeddings[i]) continue;

      const cluster = [validConcepts[i]];
      assigned.add(i);

      for (let j = i + 1; j < validConcepts.length; j++) {
        if (assigned.has(j) || !conceptEmbeddings[j]) continue;

        const similarity = this.embeddingStore.dotProduct(conceptEmbeddings[i], conceptEmbeddings[j]);
        if (similarity > threshold) {
          cluster.push(validConcepts[j]);
          assigned.add(j);
        }
      }

      clusters.push(cluster);
    }

    // Canonical name = shortest variant (tends to be more general: "SGD" vs "stochastic gradient descent")
    return clusters.map(cluster => cluster.sort((a, b) => a.length - b.length)[0]);
  }

  async _matchConceptsEmbeddings(concepts, domainVideos) {
    const conceptCoverage = [];

    for (const concept of concepts) {
      const conceptEmbedding = await this.embeddingService.generateEmbedding(concept);
      if (!conceptEmbedding) {
        conceptCoverage.push({ concept, coverage: 'absent', maxScore: 0, sections: [] });
        continue;
      }

      const normalizedConcept = this.embeddingService.normalize(conceptEmbedding);

      const sectionScores = [];
      for (const video of domainVideos) {
        for (const section of (video.sections || [])) {
          if (section.embedding) {
            const sectionEmbedding = Array.isArray(section.embedding)
              ? new Float32Array(section.embedding)
              : section.embedding;
            const score = this.embeddingStore.dotProduct(normalizedConcept, sectionEmbedding);
            if (score > 0.65) {
              const transcript = video.transcript || [];
              const timestamps = section.segStart != null
                ? {
                    repStart: transcript[section.segStart]?.start ?? 0,
                    repEnd: transcript[section.segEnd - 1]?.end ?? transcript[section.segEnd - 1]?.start ?? 0
                  }
                : { repStart: section.repStart ?? 0, repEnd: section.repEnd ?? 0 };

              sectionScores.push({
                videoId: video.videoEntryId,
                videoTitle: video.title,
                sectionTitle: section.title,
                score,
                repStart: timestamps.repStart,
                repEnd: timestamps.repEnd
              });
            }
          }
        }
      }

      sectionScores.sort((a, b) => b.score - a.score);
      const maxScore = sectionScores.length > 0 ? sectionScores[0].score : 0;

      const coverage = maxScore > 0.80 ? 'deeply_covered'
                     : maxScore > 0.65 ? 'mentioned'
                     : 'absent';

      conceptCoverage.push({
        concept,
        coverage,
        maxScore,
        sections: sectionScores.slice(0, 3)
      });
    }

    return conceptCoverage;
  }

  async _generateCurriculum(domain) {
    const prompt = `
List the key topics in a complete introductory-to-intermediate curriculum for "${domain}".
Organize into: foundations, core topics, advanced topics.
Be specific — name actual techniques, algorithms, concepts, not just categories.
Return JSON: { "foundations": [], "core": [], "advanced": [] }
`;

    try {
      const { model, thinkingMode } = await resolveTaskCall('analysis');
      const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });
      return this._parseJSON(response.content);
    } catch (e) {
      console.warn('Curriculum generation failed, using fallback', e);
      return { foundations: [], core: [], advanced: [] };
    }
  }

  async _analyzeCoverage(concepts, domain, curriculum) {
    const prompt = `
    Domain: "${domain}"

    Reference curriculum for ${domain}:
    ${JSON.stringify(curriculum)}

    Covered concepts (with coverage level): ${JSON.stringify(concepts)}

    Identify: wellCovered, partiallyCovered, missing — mapped to curriculum sections.

    Return JSON:
    {
      "wellCovered": { "concepts": ["c1", "c2"], "percentage": 50 },
      "partiallyCovered": { "concepts": [{"name": "c3", "suggestion": "needs more depth"}], "percentage": 30 },
      "missing": { "concepts": [{"name": "c4", "priority": "high"}], "percentage": 20 },
      "recommendations": "text"
    }
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });
    try {
      return this._parseJSON(response.content);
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

  /**
   * Organize concepts into foundations/intermediate/advanced levels
   * and identify prerequisite relationships.
   *
   * @param {Array<{concept: string, coverage: string}>} concepts - Verified concepts with coverage
   * @param {string} domain - The domain being analyzed
   * @returns {Promise<{foundations: string[], intermediate: string[], advanced: string[], prerequisites: Array<{before: string, after: string}>}>}
   * @private
   */
  async _organizeConceptHierarchy(concepts, domain) {
    const prompt = `
Given these concepts from a ${domain} library:
${concepts.map(c => c.concept || c).join(', ')}

Organize them into: core foundations, intermediate topics, advanced topics.
Also identify 3-5 prerequisite relationships (A must come before B).

Return JSON:
{
  "foundations": ["c1", "c2"],
  "intermediate": ["c3", "c4"],
  "advanced": ["c5", "c6"],
  "prerequisites": [{ "before": "c1", "after": "c3" }]
}
`;

    try {
      const { model, thinkingMode } = await resolveTaskCall('analysis');
      const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });
      return this._parseJSON(response.content);
    } catch (e) {
      console.warn('Concept hierarchy organization failed', e);
      return { foundations: [], intermediate: concepts.map(c => c.concept || c), advanced: [], prerequisites: [] };
    }
  }

  /**
   * Cross-reference concepts against the user's existing tag taxonomy.
   * Concepts matching existing tags have stronger coverage confidence.
   *
   * @param {Array<{concept: string, coverage: string}>} concepts - Verified concepts with coverage
   * @returns {Promise<Array>} Concepts with `confirmedByTag` and `matchedTag` fields added
   * @private
   */
  async _crossReferenceTags(concepts) {
    const allTags = await this.tagRepo.getAll();
    const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || ''));

    return concepts.map(concept => {
      const conceptName = typeof concept === 'string' ? concept : concept.concept;
      const normalizedConcept = Tag.normalizeName(conceptName);

      const matchingTag = tagNames.find(t =>
        t.includes(normalizedConcept) || normalizedConcept.includes(t)
      );

      return {
        ...(typeof concept === 'string' ? { concept } : concept),
        confirmedByTag: !!matchingTag,
        matchedTag: matchingTag || null
      };
    });
  }

  /**
   * Reclassify "missing" concepts by checking all library videos for near-matches.
   * Concepts covered in non-domain videos are reclassified as "covered_elsewhere".
   *
   * @param {Array<string|Object>} missingConcepts - Concepts classified as missing
   * @param {Array<Object>} domainVideos - Videos in the domain (unused, kept for signature consistency)
   * @returns {Promise<Array>} Reclassified concepts (covered_elsewhere or original)
   * @private
   */
  async _reclassifyMissingConcepts(missingConcepts, domainVideos) {
    if (missingConcepts.length === 0) return [];

    const allVideos = await this.videoEntryRepo.getAll();
    const reclassified = [];

    for (const concept of missingConcepts) {
      const conceptName = typeof concept === 'string' ? concept : concept.concept || concept.name;
      const conceptEmbedding = await this.embeddingService.generateEmbedding(conceptName);

      if (!conceptEmbedding) {
        reclassified.push(concept);
        continue;
      }

      const normalizedConcept = this.embeddingService.normalize(conceptEmbedding);

      const nearMatches = [];
      for (const video of allVideos) {
        for (const section of (video.sections || [])) {
          if (section.embedding) {
            const sectionEmbedding = Array.isArray(section.embedding)
              ? new Float32Array(section.embedding)
              : section.embedding;
            const score = this.embeddingStore.dotProduct(normalizedConcept, sectionEmbedding);
            if (score > 0.70) {
              const start = section.segStart != null
                ? (video.transcript?.[section.segStart]?.start ?? 0)
                : (section.repStart ?? 0);

              nearMatches.push({
                videoId: video.videoEntryId,
                videoTitle: video.title,
                sectionTitle: section.title,
                score,
                repStart: start
              });
            }
          }
        }
      }

      nearMatches.sort((a, b) => b.score - a.score);
      const topMatches = nearMatches.slice(0, 3);

      if (topMatches.length > 0) {
        reclassified.push({
          ...(typeof concept === 'string' ? { concept: concept, name: concept } : concept),
          coverage: 'covered_elsewhere',
          originalCoverage: typeof concept === 'string' ? 'absent' : concept.coverage,
          nearMatches: topMatches
        });
      } else {
        reclassified.push(concept);
      }
    }

    return reclassified;
  }

  /**
   * Generate YouTube search links for genuinely missing concepts.
   * For concepts that remain missing after reclassification, adds a searchUrl
   * and searchQuery so the user can find videos on the topic.
   *
   * @param {Array<string|Object>} concepts - Genuinely missing concepts
   * @param {string} domain - The domain being analyzed (for search context)
   * @returns {Array<Object>} Concepts with searchUrl and searchQuery added
   * @private
   */
  _generateSearchLinks(concepts, domain) {
    return concepts.map(concept => {
      const conceptName = typeof concept === 'string' ? concept : concept.concept || concept.name;
      const searchQuery = `${conceptName} ${domain} explained`;
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;

      return {
        ...(typeof concept === 'string' ? { concept } : concept),
        searchUrl,
        searchQuery
      };
    });
  }

  _updateStage(stages, stageId, status, progress, details, onProgress, pipelineId, mode, depth, startTime, partialResults = null) {
    const stageIndex = stages.findIndex(s => s.id === stageId);
    if (stageIndex !== -1) {
      stages[stageIndex] = { ...stages[stageIndex], status, progress, details };
      this._emitProgress(onProgress, pipelineId, mode, depth, stages[stageIndex], stages, startTime, partialResults);
    }
  }

  // Helper to emit progress
  _emitProgress(onProgress, pipelineId, mode, depth, stage, allStages, startTime, partialResults = null) {
    onProgress({
      pipelineId,
      mode,
      depth,
      currentStage: stage,
      allStages,
      elapsedTime: Date.now() - startTime,
      ...(partialResults && { partialResults })
    });
  }

  async _generateTags(topic, content) {
    const prompt = `
    Topic: "${topic}"
    Content:
    ${content.substring(0, 1000)}... (truncated)
    
    Generate 3-5 relevant tags for this analysis.
    Return ONLY a JSON array of strings.
    Example: ["Machine Learning", "Neural Networks", "Deep Learning"]
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });
    try {
      return this._parseJSON(response.content);
    } catch (e) {
      console.warn('Tag generation failed', e);
      return ['agent-result'];
    }
  }

  _parseJSON(text) {
    try {
      // Remove markdown code blocks if present
      const cleanText = text.replace(/```json\n?|\n?```/g, '').trim();
      return JSON.parse(cleanText);
    } catch (e) {
      // Try to find JSON object/array in text if parse fails
      const jsonMatch = text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      throw e;
    }
  }

  // --- Cache Methods (Task 6: Result Cache with Video-Set Fingerprinting) ---

  /**
   * Build a deterministic cache key for an analysis result.
   * @param {string} topic - Original topic string
   * @param {string} depth - 'quick' | 'standard' | 'deep'
   * @param {string} libraryFingerprint - Hash of contributing video IDs
   * @returns {string} Cache key
   * @private
   */
  _buildCacheKey(topic, depth, libraryFingerprint) {
    const normalizedTopic = topic.toLowerCase().trim().replace(/\s+/g, '-');
    return `analyze::${normalizedTopic}::${depth}::${libraryFingerprint}`;
  }

  /**
   * Compute a fingerprint for the library state that contributed to this result.
   * Hash only videos that scored above the retrieval threshold.
   * @param {Array<{videoId: string, relevance: number}>} candidates - Broad retrieval results
   * @param {string} depth - Determines the threshold
   * @returns {string} Fingerprint hash
   * @private
   */
  _computeLibraryFingerprint(candidates, depth) {
    const thresholds = { quick: 0.70, standard: 0.65, deep: 0.58 };
    const threshold = thresholds[depth] ?? 0.65;

    // Filter to videos above threshold
    const contributingVideos = candidates.filter(c => c.relevance >= threshold);

    // Build fingerprint from videoId + contentHash pairs
    const fingerprintParts = [];
    for (const video of contributingVideos) {
      const contentHash = video.video?.aiInsights?.summary
        ? EmbeddingService.hashText(video.video.aiInsights.summary)
        : 'no-summary';
      fingerprintParts.push(`${video.videoId}:${contentHash}`);
    }

    // Sort for deterministic ordering
    fingerprintParts.sort();

    // Hash the concatenated parts
    const concatenated = fingerprintParts.join('|');
    return EmbeddingService.hashText(concatenated);
  }

  /**
   * Check for cached analysis result.
   * @param {string} cacheKey - Cache key
   * @returns {Promise<Object|null>} Cached study or null
   * @private
   */
  async _getCachedResult(cacheKey) {
    try {
      if (!this.studyRepo) return null;
      const cached = await this.studyRepo.findByCacheKey(cacheKey);

      if (!cached) return null;

      // Check TTL (30 days)
      const TTL_MS = 30 * 24 * 60 * 60 * 1000;
      const age = Date.now() - cached.createdDate;
      if (age > TTL_MS) {
        console.log(`[AnalysisPipeline] Cache expired for key: ${cacheKey}`);
        return null;
      }

      return cached;
    } catch (e) {
      console.warn('[AnalysisPipeline] Cache lookup failed:', e);
      return null;
    }
  }

  /**
   * Store analysis result in cache.
   * @param {string} cacheKey - Cache key
   * @param {Object} result - Analysis result
   * @param {string} topic - Original topic
   * @param {string} depth - Analysis depth
   * @param {string} libraryFingerprint - Library fingerprint
   * @private
   */
  async _cacheResult(cacheKey, result, topic, depth, libraryFingerprint) {
    try {
      if (!this.studyRepo) return;
      await this.studyRepo.create({
        title: result.title,
        content: result.content,
        sourceVideoIds: result.sources,
        category: null,
        tags: result.tags,
        metadata: {
          type: 'analysis-cache',
          cacheKey,
          depth,
          topic,
          libraryFingerprint,
          llmCalls: result.metadata.llmCalls,
          cachedAt: Date.now()
        }
      });
      console.log(`[AnalysisPipeline] Cached result for key: ${cacheKey}`);
    } catch (e) {
      console.warn('[AnalysisPipeline] Cache store failed:', e);
    }
  }

  /**
   * Compute a fingerprint for the gaps result that includes the domain,
   * video IDs (above threshold), and tag taxonomy hash.
   * Cache invalidates when new videos are added OR when the tag taxonomy changes.
   *
   * @param {string} domain - The domain being analyzed
   * @param {Array<{videoEntryId: string}>} domainVideos - Videos above domain threshold
   * @returns {Promise<string>} Fingerprint string
   * @private
   */
  async _computeGapsFingerprint(domain, domainVideos) {
    const videoIds = domainVideos.map(v => v.videoEntryId).sort();
    const videoFingerprint = EmbeddingService.hashText(videoIds.join('|'));

    const allTags = await this.tagRepo.getAll();
    const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || t.displayName || '')).sort();
    const tagFingerprint = EmbeddingService.hashText(tagNames.join('|'));

    return `${domain}::${videoFingerprint}::${tagFingerprint}`;
  }

  /**
   * Store gaps analysis result in cache.
   * @param {string} cacheKey - Cache key
   * @param {Object} result - Gaps analysis result
   * @param {string} domain - The domain being analyzed
   * @param {string} depth - Analysis depth
   * @param {string} fingerprint - Computed fingerprint
   * @private
   */
  async _cacheGapsResult(cacheKey, result, domain, depth, fingerprint) {
    try {
      if (!this.studyRepo) return;
      await this.studyRepo.create({
        title: result.title,
        content: result.content,
        sourceVideoIds: result.sources,
        category: null,
        tags: ['gap-analysis'],
        metadata: {
          type: 'gaps-cache',
          cacheKey,
          depth,
          domain,
          fingerprint,
          cachedAt: Date.now()
        }
      });
      console.log(`[AnalysisPipeline] Cached gaps result for key: ${cacheKey}`);
    } catch (e) {
      console.warn('[AnalysisPipeline] Gaps cache store failed:', e);
    }
  }

  /**
   * Build the result object from a cached gaps study.
   * Reuses the generic cache→result converter.
   * @param {Object} cached - Cached study object
   * @returns {Object} Gaps analysis result in pipeline format
   * @private
   */
  _resultFromGapsCache(cached) {
    return {
      title: cached.title,
      content: cached.content,
      sources: cached.sourceVideoIds,
      metadata: {
        ...cached.metadata,
        fromCache: true,
        cachedAt: cached.metadata.cachedAt
      }
    };
  }
}
