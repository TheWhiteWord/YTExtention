export default class ConnectionsPipeline {
  constructor({ connectionDiscovery, videoEntryRepo }) {
    this.connectionDiscovery = connectionDiscovery;
    this.videoEntryRepo = videoEntryRepo;
  }

  /**
   * Execute connections discovery pipeline
   * @param {string} videoId - Source video ID
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<object>} ConnectionsResult
   */
  async execute(videoId, onProgress = () => {}) {
    const pipelineId = crypto.randomUUID();
    const startTime = Date.now();

    try {
      const stages = [
        { id: 'load', name: 'Load Source Video', status: 'pending', progress: 0 },
        { id: 'candidates', name: 'Get Candidates', status: 'pending', progress: 0 },
        { id: 'discovery', name: 'Run Discovery', status: 'pending', progress: 0 },
        { id: 'filter', name: 'Filter & Rank', status: 'pending', progress: 0 },
        { id: 'format', name: 'Format Results', status: 'pending', progress: 0 }
      ];

      // Stage 1: Load Source Video
      this._updateStage(stages, 'load', 'in-progress', 0, 'Loading video...', onProgress, pipelineId, startTime);
      const sourceVideo = await this._loadSourceVideo(videoId);
      this._updateStage(stages, 'load', 'completed', 100, `Loaded: ${sourceVideo.title}`, onProgress, pipelineId, startTime);

      // Stage 2: Get Candidates
      this._updateStage(stages, 'candidates', 'in-progress', 0, 'Fetching candidates...', onProgress, pipelineId, startTime);
      const candidates = await this._getCandidates(videoId);
      this._updateStage(stages, 'candidates', 'completed', 100, `Found ${candidates.length} candidates`, onProgress, pipelineId, startTime);

      if (candidates.length === 0) {
        // Handle empty library case gracefully
        return this._buildEmptyResult(sourceVideo, startTime);
      }

      // Stage 3: Run Discovery Strategies
      this._updateStage(stages, 'discovery', 'in-progress', 0, 'Running analysis...', onProgress, pipelineId, startTime);
      
      // Run strategies in parallel
      // NOTE: findEmbeddingSimilarityConnections now returns {connections, candidateScores}
      const [thematic, sequential, author, complementary, embeddingResult] = await Promise.all([
        this.connectionDiscovery.findThematicConnections(sourceVideo, candidates),
        this.connectionDiscovery.findSequentialConnections(sourceVideo, candidates),
        this.connectionDiscovery.findAuthorConnections(sourceVideo, candidates),
        this.connectionDiscovery.findComplementaryConnections(sourceVideo, candidates),
        this.connectionDiscovery.findEmbeddingSimilarityConnections(sourceVideo, candidates)
      ]);

      const embedding = embeddingResult.connections || embeddingResult;
      
      const allConnections = [
        ...thematic,
        ...sequential,
        ...author,
        ...complementary,
        ...embedding
      ];
      
      this._updateStage(stages, 'discovery', 'completed', 100, `Found ${allConnections.length} raw connections`, onProgress, pipelineId, startTime);

      // Stage 4: Filter & Rank
      this._updateStage(stages, 'filter', 'in-progress', 0, 'Filtering...', onProgress, pipelineId, startTime);
      const rankedConnections = this._filterAndRank(allConnections);
      this._updateStage(stages, 'filter', 'completed', 100, `Kept ${rankedConnections.length} high-confidence connections`, onProgress, pipelineId, startTime);

      // Stage 5: Format Results
      this._updateStage(stages, 'format', 'in-progress', 0, 'Formatting...', onProgress, pipelineId, startTime);
      const connectionMap = this._groupByType(rankedConnections);
      
      // Create map for hydration
      const candidateMap = new Map(candidates.map(c => [c.id, c]));
      
      const content = this._formatMarkdown(connectionMap, sourceVideo, rankedConnections.length, candidateMap);
      this._updateStage(stages, 'format', 'completed', 100, 'Complete', onProgress, pipelineId, startTime);

      return {
        type: 'connections',
        status: 'completed',
        result: {
          title: `Connection Map for "${sourceVideo.title}"`,
          content,
          sources: [videoId],
          metadata: {
            pipelineType: 'connections',
            executionTime: Date.now() - startTime,
            parameters: { videoId },
            sourceVideo: {
              id: sourceVideo.id,
              title: sourceVideo.title,
              channelTitle: sourceVideo.channelTitle
            },
            totalConnections: rankedConnections.length,
            byType: {
              prerequisites: connectionMap.prerequisites.length,
              followUps: connectionMap.followUps.length,
              similar: connectionMap.similar.length,
              sameAuthor: connectionMap.sameAuthor.length,
              complementary: connectionMap.complementary.length
            }
          },
          connectionMap
        }
      };

    } catch (error) {
      console.error('ConnectionsPipeline error:', error);
      return {
        type: 'connections',
        status: 'failed',
        error: {
          message: error.message,
          code: error.code || 'UNKNOWN_ERROR'
        }
      };
    }
  }

  async _loadSourceVideo(videoId) {
    const video = await this.videoEntryRepo.findById(videoId);
    if (!video) throw new Error('VIDEO_NOT_FOUND');
    return video;
  }

  async _getCandidates(sourceVideoId) {
    const allVideos = await this.videoEntryRepo.getAll();
    return allVideos.filter(v => v.videoEntryId !== sourceVideoId);
  }

  _filterAndRank(connections) {
    // Filter confidence > 0.6
    const filtered = connections.filter(c => c.confidence > 0.6);
    
    // Rank by confidence * strength
    return filtered.sort((a, b) => (b.confidence * b.strength) - (a.confidence * a.strength));
  }

  _groupByType(connections) {
    const map = {
      prerequisites: [],
      followUps: [],
      similar: [],
      sameAuthor: [],
      complementary: []
    };

    connections.forEach(conn => {
      // Map internal types to output categories
      switch (conn.connectionType) {
        case 'leads-to':
          map.prerequisites.push(conn);
          break;
        case 'follows-from':
          map.followUps.push(conn);
          break;
        case 'thematic-similarity':
        case 'thematic-embedding':
          map.similar.push(conn);
          break;
        case 'same-author':
          map.sameAuthor.push(conn);
          break;
        case 'complementary':
          map.complementary.push(conn);
          break;
        default:
          map.similar.push(conn);
      }
    });

    return map;
  }

  _formatMarkdown(map, sourceVideo, totalCount, candidateMap) {
    let md = `# Connection Map for "${sourceVideo.title}"\n\n`;

    const formatSection = (title, items, description) => {
      if (items.length === 0) return '';
      let section = `## ${title} (${items.length})\n${description}\n`;
      items.slice(0, 5).forEach(item => {
        const video = candidateMap.get(item.targetVideoId);
        const videoTitle = video ? video.title : item.targetVideoId;
        
        section += `1. **${videoTitle}** (${Math.round(item.confidence * 100)}%)\n`;
        section += `   - Why: ${item.rationale}\n`;
      });
      return section + '\n';
    };

    md += formatSection('Prerequisites', map.prerequisites, 'Help you prepare for this video:');
    md += formatSection('Follow-ups', map.followUps, 'Where to go next:');
    md += formatSection('Similar Themes', map.similar, 'Related content:');
    md += formatSection('From Same Creator', map.sameAuthor, `More from ${sourceVideo.channelTitle}:`);
    md += formatSection('Complementary', map.complementary, 'Different perspectives:');

    md += `## Insights\n`;
    md += `- Total connections found: ${totalCount}\n`;
    
    return md;
  }

  _buildEmptyResult(sourceVideo, startTime) {
    return {
      type: 'connections',
      status: 'completed',
      result: {
        title: `Connection Map for "${sourceVideo.title}"`,
        content: 'No other videos in library to connect with.',
        sources: [videoId],
        metadata: {
          pipelineType: 'connections',
          executionTime: Date.now() - startTime,
          parameters: { videoId: sourceVideo.id },
          sourceVideo: { id: sourceVideo.id, title: sourceVideo.title },
          totalConnections: 0,
          byType: { prerequisites: 0, followUps: 0, similar: 0, sameAuthor: 0, complementary: 0 }
        },
        connectionMap: { prerequisites: [], followUps: [], similar: [], sameAuthor: [], complementary: [] }
      }
    };
  }

  _updateStage(stages, stageId, status, progress, details, onProgress, pipelineId, startTime) {
    const stageIndex = stages.findIndex(s => s.id === stageId);
    if (stageIndex !== -1) {
      stages[stageIndex] = { ...stages[stageIndex], status, progress, details };
      onProgress({
        pipelineId,
        mode: 'connections',
        currentStage: stages[stageIndex],
        allStages: stages,
        elapsedTime: Date.now() - startTime
      });
    }
  }
}
