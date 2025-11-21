
export default class TimelinePipeline {
  constructor({ embeddingStore, connectionDiscovery, videoEntryRepo, ollamaClient }) {
    this.embeddingStore = embeddingStore;
    this.connectionDiscovery = connectionDiscovery;
    this.videoEntryRepo = videoEntryRepo;
    this.ollamaClient = ollamaClient;
  }

  /**
   * Execute timeline generation pipeline
   * @param {string} topic - Topic to generate timeline for
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<object>} TimelineResult
   */
  async execute(topic, onProgress = () => {}) {
    const pipelineId = crypto.randomUUID();
    const startTime = Date.now();

    try {
      const stages = [
        { id: 'retrieval', name: 'Semantic Retrieval', status: 'pending', progress: 0 },
        { id: 'structure', name: 'Structure Detection', status: 'pending', progress: 0 },
        { id: 'path', name: 'Path Generation', status: 'pending', progress: 0 },
        { id: 'refinement', name: 'LLM Refinement', status: 'pending', progress: 0 },
        { id: 'format', name: 'Format Study', status: 'pending', progress: 0 }
      ];

      // Stage 1: Semantic Retrieval
      this._updateStage(stages, 'retrieval', 'in-progress', 0, 'Searching for relevant videos...', onProgress, pipelineId, startTime);
      const relevantVideos = await this._semanticRetrieval(topic);
      
      if (relevantVideos.length === 0) {
        return this._buildEmptyResult(topic, startTime);
      }
      
      this._updateStage(stages, 'retrieval', 'completed', 100, `Found ${relevantVideos.length} relevant videos`, onProgress, pipelineId, startTime);

      // Stage 2: Structure Detection
      this._updateStage(stages, 'structure', 'in-progress', 0, 'Building dependency graph...', onProgress, pipelineId, startTime);
      const dependencyGraph = await this._buildDependencyGraph(relevantVideos);
      this._updateStage(stages, 'structure', 'completed', 100, `Identified ${dependencyGraph.edges.length} dependencies`, onProgress, pipelineId, startTime);

      // Stage 3: Path Generation
      this._updateStage(stages, 'path', 'in-progress', 0, 'Generating learning path...', onProgress, pipelineId, startTime);
      const orderedSequence = this._generatePath(dependencyGraph, relevantVideos);
      this._updateStage(stages, 'path', 'completed', 100, 'Path generated', onProgress, pipelineId, startTime);

      // Stage 4: LLM Refinement (Optional)
      this._updateStage(stages, 'refinement', 'in-progress', 0, 'Refining with AI...', onProgress, pipelineId, startTime);
      const refinedSequence = await this._refinePath(topic, orderedSequence);
      this._updateStage(stages, 'refinement', 'completed', 100, 'Refinement complete', onProgress, pipelineId, startTime);

      // Stage 5: Format Study
      this._updateStage(stages, 'format', 'in-progress', 0, 'Formatting...', onProgress, pipelineId, startTime);
      const content = this._formatAsStudy(topic, refinedSequence);
      this._updateStage(stages, 'format', 'completed', 100, 'Complete', onProgress, pipelineId, startTime);

      return {
        type: 'timeline',
        status: 'completed',
        result: {
          title: `Learning Path: ${topic}`,
          content,
          sources: relevantVideos.map(v => v.id),
          metadata: {
            pipelineType: 'timeline',
            executionTime: Date.now() - startTime,
            parameters: { topic },
            videoCount: relevantVideos.length,
            stages: refinedSequence.stages ? Object.keys(refinedSequence.stages).length : 0
          }
        }
      };

    } catch (error) {
      console.error('TimelinePipeline error:', error);
      return {
        type: 'timeline',
        status: 'failed',
        error: {
          message: error.message,
          code: error.code || 'UNKNOWN_ERROR'
        }
      };
    }
  }

  async _semanticRetrieval(topic) {
    // 1. Generate embedding for topic
    // 2. Search summaries (topK=20)
    // 3. Filter to high relevance (score > 0.7)
    
    // Note: EmbeddingStore.search returns { item, score }
    const results = await this.embeddingStore.search(topic, {
      limit: 20,
      threshold: 0.7,
      includeMetadata: true
    });

    // Map back to full video objects
    // The search result 'item' might be a chunk or summary. 
    // Assuming EmbeddingStore searches video summaries/entries.
    // If it searches chunks, we need to deduplicate by videoId.
    
    const videoIds = new Set();
    const videos = [];

    for (const result of results) {
      const videoId = result.item.videoId || result.item.id; // Handle different result structures
      if (!videoId || videoIds.has(videoId)) continue;
      
      const video = await this.videoEntryRepo.findById(videoId);
      if (video) {
        videoIds.add(videoId);
        videos.push(video);
      }
    }

    return videos;
  }

  async _buildDependencyGraph(videos) {
    const edges = [];
    const nodes = new Set(videos.map(v => v.id));

    // For each video pair, check for sequential relationship
    // This is O(N^2), but N is small (<= 20)
    
    for (const source of videos) {
      const candidates = videos.filter(v => v.id !== source.id);
      
      // Use ConnectionDiscovery to find sequential connections
      // We only care about 'leads-to' (prerequisite) or 'follows-from'
      const connections = await this.connectionDiscovery.findSequentialConnections(source, candidates);
      
      for (const conn of connections) {
        if (conn.connectionType === 'leads-to') {
          // source -> target
          edges.push({ from: source.id, to: conn.targetVideoId, reason: conn.rationale });
        } else if (conn.connectionType === 'follows-from') {
          // target -> source
          edges.push({ from: conn.targetVideoId, to: source.id, reason: conn.rationale });
        }
      }
    }

    return { nodes: Array.from(nodes), edges };
  }

  _generatePath(graph, videos) {
    // Topological sort
    const sortedIds = this._topologicalSort(graph.nodes, graph.edges);
    
    // Group by difficulty (simple heuristic if metadata missing)
    // We'll divide into 3 stages based on sorted order
    
    const total = sortedIds.length;
    const stage1Count = Math.ceil(total * 0.3); // Foundational
    const stage2Count = Math.ceil(total * 0.4); // Core
    // Remainder is Advanced
    
    const stages = {
      foundational: [],
      core: [],
      advanced: []
    };

    const videoMap = new Map(videos.map(v => [v.id, v]));

    sortedIds.forEach((id, index) => {
      const video = videoMap.get(id);
      if (!video) return;

      let stage = 'advanced';
      if (index < stage1Count) stage = 'foundational';
      else if (index < stage1Count + stage2Count) stage = 'core';

      // Find prerequisites for this video in the graph
      const prerequisites = graph.edges
        .filter(e => e.to === id)
        .map(e => {
          const prereqVideo = videoMap.get(e.from);
          return prereqVideo ? prereqVideo.title : 'Unknown Video';
        });

      stages[stage].push({
        video,
        prerequisites
      });
    });

    return { stages, sortedIds };
  }

  _topologicalSort(nodes, edges) {
    const inDegree = new Map();
    const adj = new Map();

    nodes.forEach(node => {
      inDegree.set(node, 0);
      adj.set(node, []);
    });

    edges.forEach(edge => {
      if (adj.has(edge.from) && inDegree.has(edge.to)) {
        adj.get(edge.from).push(edge.to);
        inDegree.set(edge.to, inDegree.get(edge.to) + 1);
      }
    });

    const queue = [];
    inDegree.forEach((degree, node) => {
      if (degree === 0) queue.push(node);
    });

    const result = [];
    while (queue.length > 0) {
      const u = queue.shift();
      result.push(u);

      if (adj.has(u)) {
        adj.get(u).forEach(v => {
          inDegree.set(v, inDegree.get(v) - 1);
          if (inDegree.get(v) === 0) {
            queue.push(v);
          }
        });
      }
    }

    // If cycle detected (result.length < nodes.length), append remaining nodes
    // This is a simple fallback for cyclic dependencies
    if (result.length < nodes.length) {
      const remaining = nodes.filter(n => !result.includes(n));
      return [...result, ...remaining];
    }

    return result;
  }

  async _refinePath(topic, sequence) {
    // Optional: Use LLM to review the path
    // For now, we'll just return the generated sequence
    // In a full implementation, we would send the sequence to LLM for reordering suggestions
    
    // If we have an Ollama client, we could do a quick pass
    if (this.ollamaClient) {
      try {
        // Placeholder for LLM refinement logic
        // const prompt = `Review this learning path for ${topic}...`;
        // const response = await this.ollamaClient.generate(prompt);
        // Parse response and adjust sequence
      } catch (error) {
        console.warn('LLM refinement failed, using algorithmic path', error);
      }
    }

    return sequence;
  }

  _formatAsStudy(topic, sequence) {
    let md = `# Learning Path: ${topic}\n\n`;
    
    md += `## How to Use This Path\n`;
    md += `Start from the top and work your way down. Each section builds on previous knowledge.\n\n`;

    const formatStage = (title, items, description) => {
      if (items.length === 0) return '';
      let section = `## ${title}\n${description}\n\n`;
      
      items.forEach((item, index) => {
        section += `### ${index + 1}. ${item.video.title}\n`;
        section += `**Channel:** ${item.video.channelTitle}\n\n`;
        
        if (item.prerequisites.length > 0) {
          section += `**Prerequisites:**\n`;
          item.prerequisites.forEach(p => section += `- ${p}\n`);
          section += '\n';
        }
        
        section += `[Watch Video](https://youtube.com/watch?v=${item.video.id})\n\n`;
      });
      
      return section;
    };

    md += formatStage('Stage 1: Foundational (Start Here)', sequence.stages.foundational, 'Basic concepts and prerequisites.');
    md += formatStage('Stage 2: Core Concepts', sequence.stages.core, 'The main topics and deep dives.');
    md += formatStage('Stage 3: Advanced Topics', sequence.stages.advanced, 'Complex applications and edge cases.');

    return md;
  }

  _buildEmptyResult(topic, startTime) {
    return {
      type: 'timeline',
      status: 'completed',
      result: {
        title: `Learning Path: ${topic}`,
        content: `No relevant videos found for "${topic}". Try adding more videos to your library.`,
        sources: [],
        metadata: {
          pipelineType: 'timeline',
          executionTime: Date.now() - startTime,
          parameters: { topic },
          videoCount: 0,
          stages: 0
        }
      }
    };
  }

  _updateStage(stages, stageId, status, progress, details, onProgress, pipelineId, startTime) {
    const stageIndex = stages.findIndex(s => s.id === stageId);
    if (stageIndex !== -1) {
      stages[stageIndex] = { ...stages[stageIndex], status, progress, details };
      onProgress({
        pipelineId,
        mode: 'timeline',
        currentStage: stages[stageIndex],
        allStages: stages,
        elapsedTime: Date.now() - startTime
      });
    }
  }
}
