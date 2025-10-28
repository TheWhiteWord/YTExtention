# Research: Agentic Knowledge Synthesis System

**Feature**: 008-agentic-knowledge-synthesis  
**Date**: 2025-10-28  
**Status**: Complete

## Overview
This document consolidates research findings for implementing multi-level embeddings, tool-calling agents, and study document management in the YouTube Knowledge Shelf extension.

---

## R1: Semantic Section Chunking Strategies

### Decision
Use heuristic-based chunking with paragraph detection + character limits + YouTube chapter leverage

### Rationale
- **Performance**: LLM-based semantic chunking adds 30-60s per video save (unacceptable)
- **Data availability**: YouTube chapters provide natural section boundaries when available
- **Balance**: Paragraph breaks (`\n\n`) + 2000-char target balances granularity vs. storage
- **Quality**: Section title generation via LLM acceptable (one-time cost at save time)

### Implementation Pattern
```javascript
class SemanticChunker {
  static chunkSummary(summary, youtubeChapters = []) {
    // Priority 1: Use YouTube chapters if available
    if (youtubeChapters.length > 0) {
      return this.chunkByChapters(summary, youtubeChapters);
    }
    // Priority 2: Heuristic chunking
    return this.chunkByParagraphs(summary, 2000);
  }
  
  static chunkByParagraphs(text, targetChars) {
    const paragraphs = text.split(/\n\n+/);
    const sections = [];
    let currentSection = '';
    
    for (const para of paragraphs) {
      if (currentSection.length + para.length > targetChars * 1.25) {
        sections.push(currentSection);
        currentSection = para;
      } else {
        currentSection += (currentSection ? '\n\n' : '') + para;
      }
    }
    if (currentSection) sections.push(currentSection);
    return sections;
  }
  
  static async generateSectionTitle(sectionText, llmClient) {
    const prompt = `Generate a 3-5 word descriptive title for this section:\n\n${sectionText.slice(0, 500)}`;
    return await llmClient.generate(prompt, { maxTokens: 10 });
  }
}
```

### Alternatives Considered
- **Manual prompt engineering**: Previously used approach with 200+ lines of JSON parsing code
- **Custom tool format**: Would lock into non-standard implementation
- **Structured output only**: Less reliable than native tool calling support

### References
- [Ollama Tool Support](https://ollama.com/blog/tool-support) - Official announcement (July 2024)
- [Ollama API Documentation](https://github.com/ollama/ollama/blob/main/docs/api.md) - `/api/chat` endpoint with `tools` parameter
- [Ollama Tool Models](https://ollama.com/search?c=tool) - Models with tool calling support (Qwen2.5, Llama 3.1, Mistral Nemo, etc.)
- OpenAI Function Calling API - Format reference for tool definitions

---

## R2: Tool-Calling Implementation for Ollama

### Decision
Use Ollama's native tool calling API (added July 2024, v0.1.38+) with OpenAI-compatible tool definitions

### Rationale
- **Native support**: Ollama added official tool calling API in July 2024 via `/api/chat` endpoint
- **OpenAI compatibility**: Tool definitions follow standard JSON Schema format for easy migration
- **Model optimization**: Models like Qwen2.5 have built-in Hermes-style tool support in tokenizer config
- **Reliability**: Structured `tool_calls` responses eliminate manual JSON parsing (200+ lines saved)
- **Performance**: Models fine-tuned specifically for tool calling perform better than prompt engineering

### Implementation Pattern
```javascript
class ToolCallingAgent {
  constructor() {
    // OpenAI-compatible tool definitions (JSON Schema format)
    this.tools = [
      {
        type: "function",
        function: {
          name: "semantic_search",
          description: "Search video library by semantic similarity to find relevant videos",
          parameters: {
            type: "object",
            properties: {
              query: { type: "string", description: "Search query" },
              topK: { type: "number", description: "Number of results" },
              level: { type: "string", enum: ["summary", "section", "chunk"] }
            },
            required: ["query"]
          }
        }
      },
      {
        type: "function",
        function: {
          name: "get_detailed_chunks",
          description: "Get precise transcript chunks for specific videos and topic",
          parameters: {
            type: "object",
            properties: {
              videoIds: { type: "array", items: { type: "string" } },
              topic: { type: "string" },
              topK: { type: "number" }
            },
            required: ["videoIds", "topic"]
          }
        }
      }
    };
  }
  
  async executeQuery(userQuery, modelTier = 3) {
    let messages = [
      { role: 'user', content: userQuery }
    ];
    
    // Use native Ollama tool calling API
    let response = await OllamaAPIClient.chat(
      this.getModelForTier(modelTier),
      messages,
      { tools: this.tools }
    );
    
    // Handle tool calls from model
    if (response.message.tool_calls && response.message.tool_calls.length > 0) {
      const toolCall = response.message.tool_calls[0]; // Execute first tool call
      const result = await this.executeTool(
        toolCall.function.name,
        toolCall.function.arguments
      );
      
      // Add tool result to conversation
      messages.push(response.message);
      messages.push({
        role: 'tool',
        content: JSON.stringify(result)
      });
      
      // Get final synthesized response
      response = await OllamaAPIClient.chat(
        this.getModelForTier(modelTier),
        messages
      );
    }
    
    return response.message.content;
  }
  
  async executeTool(toolName, params) {
    switch (toolName) {
      case 'semantic_search':
        return await EmbeddingStore.search(params.query, params.topK || 5, params.level || 'summary');
      case 'get_detailed_chunks':
        return await TranscriptChunkRepository.searchByTopic(params.videoIds, params.topic, params.topK || 10);
      case 'compare_perspectives':
        return await RAGService.compareAcrossVideos(params.topic, params.videoIds);
      case 'create_study':
        return await StudyRepository.create(params);
      case 'append_to_study':
        return await StudyRepository.append(params.studyId, params.content, params.sourceVideoIds);
      default:
        throw new Error(`Unknown tool: ${toolName}`);
    }
  }
}
```

### Alternatives Considered
- **Manual prompt engineering**: Previously used approach with 200+ lines of JSON parsing code
- **Custom tool format**: Would lock into non-standard implementation  
- **Structured output only**: Less reliable than native tool calling support
- **Cloud-based APIs (OpenAI/Anthropic)**: Violates privacy constraint (local-first requirement)

### Testing Strategy
- Contract tests for OpenAI-compatible tool format (JSON Schema validation)
- Integration tests for tool execution with real Ollama models
- Manual validation with complex queries ("Compare power theories across videos")

### References
- [Ollama Tool Support](https://ollama.com/blog/tool-support) - Official announcement (July 2024)
- [Ollama API Documentation](https://github.com/ollama/ollama/blob/main/docs/api.md) - `/api/chat` endpoint with `tools` parameter
- [Ollama Tool Models](https://ollama.com/search?c=tool) - Models with tool calling support (Qwen2.5, Llama 3.1, Mistral Nemo, etc.)
- OpenAI Function Calling API - Format reference for tool definitions

---

## R3: Multi-Level Embedding Storage Schema

### Decision
Extend VideoEntry with `sections` array (denormalized), extend TranscriptChunk with `embedding` field

### Rationale
- **Clean slate principle**: Drop IndexedDB v3, rebuild as v4 (no migrations needed per constitution)
- **Performance**: Denormalized sections avoid joins during retrieval
- **Storage efficiency**: 14MB for 100 videos acceptable (<50MB limit)
- **Schema versioning**: Use IndexedDB version number to trigger schema updates

### Schema v4
```javascript
// Database: YouTubeCollections, version 4

// VideoEntry store
const videoEntryStore = db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
videoEntryStore.createIndex('title', 'title', { unique: false });
videoEntryStore.createIndex('channelTitle', 'channelTitle', { unique: false });

// VideoEntry schema:
{
  youtubeId: 'abc123',
  title: 'Video Title',
  channelTitle: 'Channel Name',
  description: '...',
  summary: '15000 character summary...',
  embedding: Float32Array[768],  // Summary embedding (first 8K chars)
  sections: [  // NEW in v8
    {
      sectionNumber: 0,
      sectionTitle: 'Introduction',
      text: '2000 character section text...',
      embedding: Float32Array[768],
      startChar: 0,
      endChar: 2000
    },
    // ... 5-10 sections per video
  ],
  youtubeChapters: [  // NEW: Store original chapter data
    { title: 'Intro', startSeconds: 0 },
    { title: 'Main Topic', startSeconds: 120 }
  ],
  savedDate: 1698765432000,
  lastModified: 1698765432000
}

// TranscriptChunk store (existing, extended)
const transcriptStore = db.createObjectStore('transcriptChunks', { 
  keyPath: ['videoId', 'chunkNumber'] 
});
transcriptStore.createIndex('videoId', 'videoId', { unique: false });

// TranscriptChunk schema:
{
  videoId: 'abc123',
  chunkNumber: 0,
  transcriptText: '500 character chunk...',
  startTimestamp: 0,
  endTimestamp: 30,
  embedding: Float32Array[768]  // NEW in v8
}

// Study store (NEW in v8)
const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
studyStore.createIndex('title', 'title', { unique: false });
studyStore.createIndex('createdDate', 'createdDate', { unique: false });

// Study schema:
{
  studyId: 'uuid-v4',
  title: 'Power Dynamics Synthesis',
  content: '# Markdown content...',
  sourceVideoIds: ['abc123', 'def456'],
  tags: ['philosophy', 'society'],
  createdDate: 1698765432000,
  lastModified: 1698765432000,
  version: 1,
  changeHistory: [
    {
      timestamp: 1698765432000,
      operation: 'create',
      contentLength: 5000,
      videosAdded: ['abc123', 'def456']
    }
  ]
}
```

### Storage Calculation
- **Per video**: 1 summary (768 floats) + 7 sections (7×768) + 40 chunks (40×768) = 36,864 floats = ~147KB
- **100 videos**: 14.7MB (well under 50MB limit)
- **Studies**: ~10KB per study × 100 = 1MB (negligible)

### Migration Approach
```javascript
// lib/idb-compat.js - Schema upgrade
async function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);  // v7 → v8
    
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      
      // Drop v7 stores if upgrading
      if (event.oldVersion < 8) {
        if (db.objectStoreNames.contains('videoEntries')) {
          db.deleteObjectStore('videoEntries');
        }
        if (db.objectStoreNames.contains('transcriptChunks')) {
          db.deleteObjectStore('transcriptChunks');
        }
      }
      
      // Create v8 stores
      const videoStore = db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
      videoStore.createIndex('title', 'title', { unique: false });
      
      const transcriptStore = db.createObjectStore('transcriptChunks', { 
        keyPath: ['videoId', 'chunkNumber'] 
      });
      transcriptStore.createIndex('videoId', 'videoId', { unique: false });
      
      const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
      studyStore.createIndex('title', 'title', { unique: false });
    };
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
```

### Alternatives Considered
- **Separate section store**: Requires joins, slower retrieval
- **Maintain v3 compatibility**: Violates clean slate principle, adds code bloat
- **Store embeddings separately**: Complicates retrieval, no benefit

---

## R4: Model Tier Selection Algorithm

### Decision
Use fast classification model (Depth 1: Qwen3:4B) to analyze query intent and route to appropriate tier

### Rationale
- **Speed**: 4B model classifies in <1s (no perceived delay)
- **Accuracy**: Query features (length, keywords, complexity) are clear indicators
- **Cost**: Classification uses minimal VRAM (already loaded)
- **Transparency**: User sees which tier is active

### Classification Logic
```javascript
class AdaptiveRetrieval {
  async classifyQuery(userQuery) {
    const prompt = `Classify this user query into one category:
- SIMPLE_LOOKUP: List videos about topic (e.g., "What videos discuss X?")
- CONCEPTUAL_OVERVIEW: Explain specific concept (e.g., "What is gerontocracy?")
- SYNTHESIS: Compare across videos or create study (e.g., "Compare power theories")

Query: "${userQuery}"
Respond with only the category name.`;
    
    const response = await OllamaAPIClient.generate({
      model: 'qwen3:4b',
      prompt,
      options: { temperature: 0, num_predict: 5 }
    });
    
    const category = response.trim().toUpperCase();
    return this.mapCategoryToTier(category);
  }
  
  mapCategoryToTier(category) {
    switch(category) {
      case 'SIMPLE_LOOKUP':
        return { tier: 1, retrievalLevel: 'summary', model: 'qwen3:4b' };
      case 'CONCEPTUAL_OVERVIEW':
        return { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' };
      case 'SYNTHESIS':
        return { tier: 3, retrievalLevel: 'chunk', model: 'qwen3:14B' };
      default:
        return { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' };
    }
  }
  
  async executeWithAdaptiveDepth(userQuery, forceTier = null) {
    const { tier, retrievalLevel, model } = forceTier 
      ? { tier: forceTier, retrievalLevel: this.getLevelForTier(forceTier), model: this.getModelForTier(forceTier) }
      : await this.classifyQuery(userQuery);
    
    // Ensure model loaded
    await ModelTierManager.ensureModelLoaded(tier);
    
    // Execute retrieval at appropriate level
    const results = await EmbeddingStore.search(userQuery, 10, retrievalLevel);
    
    // Generate response with appropriate model
    const response = await this.generateResponse(userQuery, results, model);
    
    // Unload Depth 3 if used
    if (tier === 3) {
      await ModelTierManager.unloadModel(3);
    }
    
    return { response, tier, model };
  }
}
```

### Heuristic Fallback
For offline scenarios or classification failures:
```javascript
classifyQueryHeuristic(query) {
  const words = query.toLowerCase().split(/\s+/);
  const synthKeywords = ['compare', 'synthesize', 'create study', 'across videos', 'how do videos'];
  const listKeywords = ['what videos', 'which videos', 'find videos', 'list'];
  
  if (synthKeywords.some(kw => query.toLowerCase().includes(kw))) {
    return { tier: 3, retrievalLevel: 'chunk' };
  }
  if (listKeywords.some(kw => query.toLowerCase().includes(kw))) {
    return { tier: 1, retrievalLevel: 'summary' };
  }
  return { tier: 2, retrievalLevel: 'section' };  // Default to middle tier
}
```

### Alternatives Considered
- **Keyword regex only**: Too brittle, misses nuanced queries
- **Always Depth 3**: Wastes compute, violates tiered principle
- **Manual user selection**: Adds friction, not automatic

---

## R5: Study Document Storage & Rendering

### Decision
Store studies as markdown strings in IndexedDB, render with marked.js lightweight parser

### Rationale
- **Format**: Markdown is human-readable, portable, and standard
- **Library size**: marked.js is 20KB minified (acceptable for extension)
- **Storage**: IndexedDB handles large text easily (10MB+ per study)
- **Export**: Markdown → `.md` file download trivial

### Implementation
```javascript
// models/StudyRepository.js
class StudyRepository {
  static async create({ title, content, sourceVideoIds, tags }) {
    const study = {
      studyId: crypto.randomUUID(),
      title,
      content,
      sourceVideoIds,
      tags,
      createdDate: Date.now(),
      lastModified: Date.now(),
      version: 1,
      changeHistory: [{
        timestamp: Date.now(),
        operation: 'create',
        contentLength: content.length,
        videosAdded: sourceVideoIds
      }]
    };
    
    const db = await IDBCompat.openDatabase();
    const tx = db.transaction(['studies'], 'readwrite');
    await tx.objectStore('studies').add(study);
    
    return study.studyId;
  }
  
  static async append(studyId, additionalContent, newVideoIds = []) {
    const db = await IDBCompat.openDatabase();
    const tx = db.transaction(['studies'], 'readwrite');
    const store = tx.objectStore('studies');
    
    const study = await store.get(studyId);
    if (!study) throw new Error('Study not found');
    
    study.content += '\n\n' + additionalContent;
    study.sourceVideoIds = [...new Set([...study.sourceVideoIds, ...newVideoIds])];
    study.lastModified = Date.now();
    study.version++;
    study.changeHistory.push({
      timestamp: Date.now(),
      operation: 'append',
      contentLength: additionalContent.length,
      videosAdded: newVideoIds
    });
    
    await store.put(study);
    return study;
  }
  
  static async export(studyId) {
    const study = await this.get(studyId);
    const markdown = this.formatForExport(study);
    
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${study.title.replace(/\s+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }
  
  static formatForExport(study) {
    const header = `# ${study.title}

*Created*: ${new Date(study.createdDate).toLocaleDateString()}
*Last Modified*: ${new Date(study.lastModified).toLocaleDateString()}
*Version*: ${study.version}

## Sources

${study.sourceVideoIds.map(id => `- [Video ${id}](https://youtube.com/watch?v=${id})`).join('\n')}

---

`;
    return header + study.content;
  }
}

// lib/StudyViewer.js
class StudyViewer {
  constructor(containerElement) {
    this.container = containerElement;
  }
  
  async render(studyId) {
    const study = await StudyRepository.get(studyId);
    
    // Render markdown
    const html = marked.parse(study.content);
    this.container.innerHTML = `
      <div class="study-header">
        <h1>${study.title}</h1>
        <div class="study-meta">
          <span>Version ${study.version}</span>
          <span>Last modified: ${new Date(study.lastModified).toLocaleDateString()}</span>
        </div>
        <button id="export-study">Export as Markdown</button>
      </div>
      <div class="study-content">${html}</div>
    `;
    
    // Attach export handler
    document.getElementById('export-study').addEventListener('click', () => {
      StudyRepository.export(studyId);
    });
  }
}
```

### Markdown Library Selection
- **marked.js**: 20KB, fast, well-maintained
- **markdown-it**: 40KB, more features (not needed)
- **showdown**: 35KB, older, slower

### Alternatives Considered
- **Rich text editor** (Quill, TinyMCE): Too heavy (100KB+), not export-friendly
- **Plain text**: Loses formatting, harder to read
- **HTML storage**: XSS risk, not portable

---

## R6: VRAM Management & Lazy Loading

### Decision
Keep Depth 1 (4B) loaded always, lazy-load Depth 2/3 on-demand, unload Depth 3 after query completion

### Rationale
- **Constraint**: 16GB VRAM total, must fit Depth 1 (3GB) + Depth 2 (5GB) + Depth 3 (9GB) with headroom
- **Usage pattern**: Depth 1 used constantly (embeddings, classification), Depth 2/3 rarely
- **Ollama API**: Supports model loading/unloading via keep-alive parameter

### Implementation
```javascript
// services/ModelTierManager.js
class ModelTierManager {
  constructor() {
    this.loadedModels = new Set(['qwen3:4b']);  // Depth 1 always loaded
    this.modelConfig = {
      1: { name: 'qwen3:4b', vram: 3 },
      2: { name: 'qwen3:8B', vram: 5 },
      3: { name: 'qwen3:14B', vram: 9 }
    };
  }
  
  async ensureModelLoaded(tier) {
    const config = this.modelConfig[tier];
    if (!this.loadedModels.has(config.name)) {
      console.log(`Loading ${config.name} (${config.vram}GB VRAM)...`);
      await OllamaAPIClient.loadModel(config.name);
      this.loadedModels.add(config.name);
    }
    return config.name;
  }
  
  async unloadModel(tier) {
    const config = this.modelConfig[tier];
    if (tier === 3 && this.loadedModels.has(config.name)) {
      console.log(`Unloading ${config.name} to free VRAM...`);
      await OllamaAPIClient.unloadModel(config.name);
      this.loadedModels.delete(config.name);
    }
  }
  
  async getLoadedModels() {
    // Query Ollama for currently loaded models
    const response = await fetch('http://127.0.0.1:11434/api/ps');
    const data = await response.json();
    return data.models || [];
  }
}

// services/OllamaAPIClient.js - Model loading
class OllamaAPIClient {
  static async loadModel(modelName) {
    await this.generate({
      model: modelName,
      prompt: '',  // Empty prompt to trigger load
      options: { num_predict: 1 }
    });
  }
  
  static async unloadModel(modelName) {
    await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName,
        keep_alive: 0  // Unload immediately
      })
    });
  }
}
```

### VRAM Monitoring
```javascript
class VRAMMonitor {
  static async getCurrentUsage() {
    const response = await fetch('http://127.0.0.1:11434/api/ps');
    const data = await response.json();
    
    return {
      total: 16,  // GB (from system)
      used: data.models.reduce((sum, m) => sum + (m.size_vram / 1e9), 0),
      models: data.models.map(m => ({
        name: m.name,
        vram: (m.size_vram / 1e9).toFixed(2) + 'GB'
      }))
    };
  }
}
```

### Alternatives Considered
- **Keep all models loaded**: Exceeds 16GB VRAM (3+5+9=17GB), causes OOM
- **Unload all between queries**: Adds 15s per query (too slow)
- **Smaller quantization**: Reduces quality below acceptable threshold

### Testing
Manual performance tests will validate:
- Model load time (Depth 2: <5s, Depth 3: <15s)
- VRAM usage matches predictions (±0.5GB tolerance)
- Unload completes successfully without memory leaks

---

## R7: Cosine Similarity Optimization for Multi-Level Retrieval

### Decision
Pre-normalize embeddings at save time, use dot product for similarity (equivalent to cosine for unit vectors)

### Rationale
- **Math**: For normalized vectors, cosine(A,B) = dot(A,B) / (||A|| × ||B||) = dot(A,B)
- **Performance**: Dot product is 768 multiplications + 767 additions (~1µs on modern CPU)
- **Scale**: 4800 sections × 768 dims = 3.7M ops ≈ 10ms (acceptable for Depth 2 queries)
- **Storage**: Float32Array (typed array) is faster than regular arrays

### Implementation
```javascript
// services/EmbeddingService.js - Normalization at save time
class EmbeddingService {
  static normalize(embedding) {
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val**2, 0));
    return new Float32Array(embedding.map(val => val / norm));
  }
  
  static async generateAndNormalize(text, model = ''embeddinggemma'') {
    const rawEmbedding = await OllamaAPIClient.embed(text, model);
    return this.normalize(rawEmbedding);
  }
}

// services/EmbeddingStore.js - Retrieval with dot product
class EmbeddingStore {
  static dotProduct(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }
  
  static async searchSummaries(queryEmbedding, topK = 5) {
    const db = await IDBCompat.openDatabase();
    const tx = db.transaction(['videoEntries'], 'readonly');
    const store = tx.objectStore('videoEntries');
    
    const allVideos = await store.getAll();
    const scored = allVideos.map(video => ({
      youtubeId: video.youtubeId,
      title: video.title,
      score: this.dotProduct(queryEmbedding, video.embedding)
    }));
    
    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
  }
  
  static async searchSections(queryEmbedding, topK = 10) {
    const db = await IDBCompat.openDatabase();
    const tx = db.transaction(['videoEntries'], 'readonly');
    const store = tx.objectStore('videoEntries');
    
    const allVideos = await store.getAll();
    const allSections = allVideos.flatMap(video => 
      video.sections.map(section => ({
        videoId: video.youtubeId,
        videoTitle: video.title,
        ...section,
        score: this.dotProduct(queryEmbedding, section.embedding)
      }))
    );
    
    return allSections.sort((a, b) => b.score - a.score).slice(0, topK);
  }
  
  static async searchChunks(queryEmbedding, topK = 15) {
    const db = await IDBCompat.openDatabase();
    const tx = db.transaction(['transcriptChunks'], 'readonly');
    const store = tx.objectStore('transcriptChunks');
    
    const allChunks = await store.getAll();
    const scored = allChunks.map(chunk => ({
      ...chunk,
      score: this.dotProduct(queryEmbedding, chunk.embedding)
    }));
    
    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
  }
}
```

### Performance Benchmarks (estimated)
- **Summary search** (100 videos): 100 × 768 = 76,800 ops ≈ 2ms
- **Section search** (700 sections): 700 × 768 = 537,600 ops ≈ 5ms
- **Chunk search** (4000 chunks): 4000 × 768 = 3,072,000 ops ≈ 10ms

### Alternatives Considered
- **Vector database** (Chroma, FAISS): Too heavy for extension, requires external service, violates local-first
- **Approximate nearest neighbor** (HNSW, Annoy): Unnecessary for <10K vectors, adds complexity
- **Server-side indexing**: Violates local-first principle, requires backend

### Testing
- Unit tests for normalization (verify ||embedding|| = 1.0)
- Performance tests for 100/500/1000 video retrieval
- Accuracy tests comparing dot product vs. full cosine calculation

---

## Summary of Decisions

| Area | Decision | Key Rationale |
|------|----------|---------------|
| Section Chunking | Heuristic (paragraphs + YouTube chapters) | Fast, leverages existing data, good enough |
| Tool-Calling | Native Ollama API (OpenAI-compatible) | Official support since July 2024, eliminates manual parsing |
| Storage Schema | v7 → v8 direct replacement, denormalized sections | Clean slate principle, no migrations needed |
| Model Selection | LLM classification (4B) → tier routing | <1s overhead, accurate, transparent |
| Study Storage | Markdown in IndexedDB + marked.js | Portable, readable, lightweight (20KB) |
| VRAM Management | Depth 1 always loaded, 2/3 on-demand | Fits 16GB constraint, balances speed vs. memory |
| Similarity Search | Normalized embeddings + dot product | 10ms for 4000 chunks, simple, fast |

---

## Open Questions (None)
All research questions resolved. Ready for Phase 1 design.

---

## References
- [Ollama API Documentation](https://github.com/ollama/ollama/blob/main/docs/api.md)
- [Qwen2.5 Model Card](https://huggingface.co/Qwen/Qwen2.5)
- [IndexedDB API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- [marked.js Documentation](https://marked.js.org/)
- [YouTube Data API v3 (Chapters)](https://developers.google.com/youtube/v3/docs/videos)
- [LangChain Text Splitters](https://js.langchain.com/docs/modules/data_connection/document_transformers/)
