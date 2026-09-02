# Task 1: Pipeline Skeleton + Semantic Alignment + Markdown Parsing

> **Spec**: `specs/017-advanced-ai-pipelines/brief-refine-study.md`
> **Section**: Phase 1 — Step 1 (Semantic Alignment), Pipeline Design
> **Depends on**: None — foundational new pipeline
> **Blocks**: Tasks 2-4

---

## Goal

Create the `RefineStudyPipeline.js` file, add the `executeRefine` entry point to `PipelineOrchestrator`, implement the semantic alignment matrix (zero LLM calls), and implement the Markdown section parsing utility. This gives us a working foundation that can load a study, compute alignment between new videos and existing study sections, and identify where new content belongs — all without LLM calls.

---

## Current State Analysis

### No `RefineStudyPipeline` Exists

Confirmed: `services/pipelines/` contains only `AnalysisPipeline.js`, `ConnectionsPipeline.js`, `TimelinePipeline.js`, `ChatPipeline.js`. The refine pipeline must be created from scratch.

### No `executeRefine` on `PipelineOrchestrator`

`PipelineOrchestrator.executeAgent()` handles `analyze`, `compare`, `gaps`, `connections`. No `refine-study` case exists. A new `executeRefine(studyId, videoIds, onProgress)` method is needed.

### `getChunksInRange` Doesn't Exist

The brief assumes:
```javascript
const sourceChunks = await TranscriptChunkRepo.getChunksInRange(
  newVideo.videoEntryId, sourceSection.repStart, sourceSection.repEnd
);
```

Only `getChunksByVideoId(videoId)` exists. A new repository method is needed to filter chunks by timestamp range.

### `parseMarkdownSections` Doesn't Exist

The brief assumes a utility to split study Markdown into sections by `##` headers. This must be created.

### What Exists

- `StudyRepository.get(studyId)` — loads study with `content`, `embedding`, `metadata`
- `VideoEntryRepository.findById(videoId)` — loads video with `embedding`, `sections[]`
- `EmbeddingService.generateEmbedding(text)` — embeds study sections on-the-fly
- `EmbeddingStore.dotProduct(a, b)` — computes similarity
- `StudyRepository.update(studyId, updates)` — updates study in-place (increments version, appends changeHistory, regenerates embedding)

---

## Target State

### New Files

| File | Purpose |
|------|---------|
| `services/pipelines/RefineStudyPipeline.js` | New pipeline class |

---

## Files to Touch

| File | Action |
|------|--------|
| `services/PipelineOrchestrator.js` | Add `executeRefine()` method + `refineStudyPipeline` initialization |
| `models/TranscriptChunkRepository.js` | Add `getChunksInRange(videoId, startTimestamp, endTimestamp)` |
| `services/pipelines/RefineStudyPipeline.js` | New pipeline class (created) |

---

## Step-by-Step Implementation

### Step 1: Add `getChunksInRange` to `TranscriptChunkRepository`

- File: `models/TranscriptChunkRepository.js`
- Add after `getChunksByVideoId` (after line 180):

```javascript
/**
 * Get transcript chunks within a timestamp range.
 * Used by RefineStudyPipeline to extract source material for a specific section.
 * @param {string} videoId - Internal videoEntryId
 * @param {number} startTimestamp - Start time in seconds (inclusive)
 * @param {number} endTimestamp - End time in seconds (exclusive)
 * @returns {Promise<Array>} Chunks sorted by chunkNumber
 */
async getChunksInRange(videoId, startTimestamp, endTimestamp) {
  if (!videoId || typeof videoId !== 'string') {
    throw this._createError('getChunksInRange', 'videoId is required');
  }
  if (typeof startTimestamp !== 'number' || typeof endTimestamp !== 'number') {
    throw this._createError('getChunksInRange', 'startTimestamp and endTimestamp must be numbers');
  }

  try {
    const allChunks = await this.getChunksByVideoId(videoId);
    const filtered = allChunks.filter(c =>
      c.startTimestamp >= startTimestamp && c.startTimestamp < endTimestamp
    );
    this._log('getChunksInRange', `Found ${filtered.length} chunks in range [${startTimestamp}, ${endTimestamp}) for video ${videoId}`);
    return filtered;
  } catch (error) {
    this._handleError('getChunksInRange', error, { videoId, startTimestamp, endTimestamp });
  }
}
```

### Step 3: Create `RefineStudyPipeline.js`

- File: `services/pipelines/RefineStudyPipeline.js` (new)
- Structure:

```javascript
import { resolveTaskCall } from '../AIConfiguration.js';

export default class RefineStudyPipeline {
  constructor({ studyRepo, embeddingStore, embeddingService, videoEntryRepo, transcriptChunkRepo, aiClient }) {
    this.studyRepo = studyRepo;
    this.embeddingStore = embeddingStore;
    this.embeddingService = embeddingService;
    this.videoEntryRepo = videoEntryRepo;
    this.transcriptChunkRepo = transcriptChunkRepo;
    this.aiClient = aiClient;
  }

  /**
   * Parse study Markdown into sections by ## headers.
   * Handles user-editable content with inconsistent structure.
   * @param {string} content - Study Markdown content
   * @returns<Array<{ title: string, text: string, level: number, startLine: number }>>
   */
  _parseMarkdownSections(content) {
    if (!content) return [{ title: "__full__", text: content, startLine: 0 }];

    const lines = content.split("\n");
    const sections = [];
    let current = { title: "__preamble__", text: "", startLine: 0 };

    lines.forEach((line, i) => {
      if (line.startsWith("## ")) {
        if (current.text.trim()) sections.push(current);
        current = { title: line.replace("## ", "").trim(), text: "", startLine: i };
      } else {
        current.text += line + "\n";
      }
    });
    if (current.text.trim()) sections.push(current);

    // Fallback: if no ## headers found, treat whole content as one section
    if (sections.length === 0 || (sections.length === 1 && sections[0].title === "__preamble__")) {
      return [{ title: "__full__", text: content, startLine: 0 }];
    }
    return sections;
  }

  /**
   * Get or compute section embeddings with lazy caching in metadata.
   * @private
   */
  async _getSectionEmbeddings(study) {
    const contentHash = this.embeddingService.hashText(study.content);
    const useCache = study.metadata?.sectionEmbeddingsHash === contentHash
                  && study.metadata?.sectionEmbeddings?.length > 0;

    if (useCache) {
      return study.metadata.sectionEmbeddings.map(e => new Float32Array(e));
    }

    // Compute embeddings
    const sections = this._parseMarkdownSections(study.content);
    const embeddings = [];
    for (const section of sections) {
      const embedding = await this.embeddingService.generateEmbedding(section.text);
      embeddings.push(embedding ? this.embeddingService.normalize(embedding) : null);
    }

    // Cache in metadata (store as plain arrays for IndexedDB compatibility)
    await this.studyRepo.update(study.studyId, {
      metadata: {
        ...study.metadata,
        sectionEmbeddings: embeddings.map(e => e ? Array.from(e) : null),
        sectionEmbeddingsHash: contentHash
      }
    });

    return embeddings;
  }
}
```

  /**
   * Execute refine-study pipeline (Phase 1: Analysis)
   * @param {string} studyId - UUID of existing study
   * @param {string[]} videoIds - Array of 1-2 videoEntryIds
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<{ proposals: Array, alignmentMatrix: Array }>}
   */
  async execute(studyId, videoIds, onProgress = () => {}) {
    const pipelineId = crypto.randomUUID();
    const startTime = Date.now();

    try {
      // 1. Load study + videos
      const study = await this.studyRepo.get(studyId);
      if (!study) throw new Error(`Study not found: ${studyId}`);

      const videos = await Promise.all(videoIds.map(id => this.videoEntryRepo.findById(id)));
      const validVideos = videos.filter(v => v);
      if (validVideos.length === 0) throw new Error('No valid videos found');

      // 2. Semantic alignment (0 LLM calls)
      const alignment = await this._computeSemanticAlignment(study, validVideos, onProgress, pipelineId, startTime);

      // 3. Proposal generation (1-2 LLM calls) — Task 2
      const proposals = []; // placeholder for Task 2

      return {
        status: 'completed',
        pipelineId,
        result: {
          studyId,
          proposals,
          alignmentMatrix: alignment.alignmentMatrix,
          studyVideoSimilarities: alignment.studyVideoSimilarities,
          metadata: {
            pipelineType: 'refine-study',
            executionTime: Date.now() - startTime,
            studyVersion: study.version,
            videosProcessed: validVideos.length
          }
        }
      };
    } catch (error) {
      console.error('[RefineStudyPipeline] Error:', error);
      return {
        status: 'failed',
        error: { message: error.message, code: error.code || 'REFINE_ERROR' }
      };
    }
  }

  /**
   * Parse study Markdown into sections by ## headers.
   * @param {string} content - Study Markdown content
   * @returns<Array<{ title: string, text: string, level: number, startIndex: number, endIndex: number }>>
   */
  _parseMarkdownSections(content) {
    if (!content) return [];

    const lines = content.split('\n');
    const sections = [];
    let currentSection = null;
    let sectionStart = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const headerMatch = line.match(/^(#{2,3})\s+(.+)$/);

      if (headerMatch) {
        // Save previous section
        if (currentSection) {
          currentSection.endIndex = i - 1;
          sections.push(currentSection);
        }

        currentSection = {
          title: headerMatch[2].trim(),
          text: '',
          level: headerMatch[1].length,
          startIndex: i,
          endIndex: lines.length - 1
        };
        sectionStart = i + 1;
      } else if (currentSection) {
        currentSection.text += line + '\n';
      }
    }

    // Save last section
    if (currentSection) {
      sections.push(currentSection);
    }

    // Trim section text
    for (const section of sections) {
      section.text = section.text.trim();
    }

    return sections;
  }

  /**
   * Compute semantic alignment between study and new videos.
   * Zero LLM calls — pure embedding dot products.
   * @private
   */
  async _computeSemanticAlignment(study, videos, onProgress, pipelineId, startTime) {
    // Parse study into sections
    const studySections = this._parseMarkdownSections(study.content);

    // Embed study sections on-the-fly
    const studySectionEmbeddings = [];
    for (const section of studySections) {
      const embedding = await this.embeddingService.generateEmbedding(section.text);
      studySectionEmbeddings.push(embedding ? this.embeddingService.normalize(embedding) : null);
    }

    // Study-level similarity (study embedding vs each video's L1 embedding)
    const studyVideoSimilarities = videos.map(video => {
      let sim = 0;
      if (study.embedding && video.embedding && study.embedding.length === video.embedding.length) {
        const a = Array.isArray(study.embedding) ? new Float32Array(study.embedding) : study.embedding;
        const b = Array.isArray(video.embedding) ? new Float32Array(video.embedding) : video.embedding;
        sim = this.embeddingStore.dotProduct(a, b);
      }
      return { videoId: video.videoEntryId, videoTitle: video.title, similarity: sim };
    });

    // Cross-score: each video section vs each study section
    const alignmentMatrix = [];
    for (const video of videos) {
      for (const videoSection of (video.sections || [])) {
        if (!videoSection.embedding) continue;

        const videoSectionEmbedding = Array.isArray(videoSection.embedding)
          ? new Float32Array(videoSection.embedding)
          : videoSection.embedding;

        for (let si = 0; si < studySections.length; si++) {
          const studySectionEmbedding = studySectionEmbeddings[si];
          if (!studySectionEmbedding) continue;

          const score = this.embeddingStore.dotProduct(videoSectionEmbedding, studySectionEmbedding);

          alignmentMatrix.push({
            videoId: video.videoEntryId,
            videoTitle: video.title,
            videoSectionTitle: videoSection.title,
            videoSectionRepStart: videoSection.repStart,
            studySectionTitle: studySections[si].title,
            studySectionIndex: si,
            score
          });
        }
      }
    }

    // Sort by score descending (best matches first)
    alignmentMatrix.sort((a, b) => b.score - a.score);

    // Emit progress
    onProgress({
      pipelineId,
      mode: 'refine-study',
      currentStage: { id: 'alignment', label: 'Semantic Alignment', status: 'completed', progress: 100, details: `Computed ${alignmentMatrix.length} alignments` },
      allStages: [],
      elapsedTime: Date.now() - startTime
    });

    return { alignmentMatrix, studyVideoSimilarities, studySections };
  }
}
```

### Step 3: Add `executeRefine` to `PipelineOrchestrator`

- File: `services/PipelineOrchestrator.js`
- Add `refineStudyPipeline` initialization in constructor (after `this.analysisPipeline = ...`):

```javascript
this.refineStudyPipeline = new RefineStudyPipeline({
  studyRepo: this.studyRepo,
  embeddingStore: this.embeddingStore,
  embeddingService: this.embeddingService,
  videoEntryRepo: this.videoEntryRepo,
  transcriptChunkRepo: this.transcriptChunkRepo,
  aiClient: this.aiClient
});
```

- Add import at top:
```javascript
import RefineStudyPipeline from './pipelines/RefineStudyPipeline.js';
```

- Add `executeRefine` method (after `executeAgent`):

```javascript
/**
 * Execute Refine Study pipeline
 * @param {string} studyId - UUID of existing study
 * @param {string[]} videoIds - Array of 1-2 videoEntryIds
 * @param {Function} onProgress - Progress callback
 * @returns {Promise<Object>} RefineResult
 */
async executeRefine(studyId, videoIds, onProgress) {
  if (!studyId || !videoIds || videoIds.length === 0) {
    return {
      status: 'failed',
      error: { code: 'MISSING_PARAMETERS', message: 'studyId and at least one videoId are required', recoverable: true }
    };
  }
  if (videoIds.length > 2) {
    return {
      status: 'failed',
      error: { code: 'TOO_MANY_VIDEOS', message: 'Maximum 2 videos allowed for refinement', recoverable: true }
    };
  }
  return this.refineStudyPipeline.execute(studyId, videoIds, onProgress);
}
```

---

## Legacy Code to Remove

None — this is a new pipeline.

---

## Parallel Actions

None — foundational task.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/RefineStudyPipeline.test.js` | Pipeline instantiation, study loading, alignment computation |
| `tests/integration/RefineStudyPipeline.test.js` | Markdown section parsing (various header formats) |
| `tests/integration/RefineStudyPipeline.test.js` | Semantic alignment scoring |
| `tests/integration/TranscriptChunkRepository.test.js` | `getChunksInRange` filters correctly |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/RefineStudyPipeline.js` — syntax OK
2. `node --check services/PipelineOrchestrator.js` — syntax OK
3. `node --check models/TranscriptChunkRepository.js` — syntax OK
4. `timeout 180 npm run test` — all suites green
5. Manual: Pipeline loads study + videos, computes alignment matrix without LLM calls
6. Manual: Markdown parser correctly splits `##` headers

---

## Checklist

- [ ] `getChunksInRange` added to `TranscriptChunkRepository`
- [ ] `RefineStudyPipeline.js` created with constructor
- [ ] `_parseMarkdownSections` splits study content by `##` headers
- [ ] `_computeSemanticAlignment` computes study-video and section-section similarities
- [ ] Alignment matrix sorted by score descending
- [ ] `executeRefine` added to `PipelineOrchestrator`
- [ ] `refineStudyPipeline` initialized in orchestrator constructor
- [ ] Input validation (1-2 videos, study must exist)
- [ ] New test: pipeline instantiation
- [ ] New test: Markdown section parsing
- [ ] New test: semantic alignment scoring
- [ ] New test: `getChunksInRange`
- [ ] `node --check` on all modified files passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 2 (Proposal Generation)**: Uses the alignment matrix from `_computeSemanticAlignment` to generate LLM proposals.
- **Task 3 (Execution)**: Uses `getChunksInRange` to extract source material for approved proposals.
- **Task 4 (Study Update)**: Uses `StudyRepository.update()` to persist changes.

---

## Design Decisions

### Why embed study sections on-the-fly?

The brief's Open Question #3 asks: "Cache section embeddings in `metadata` or regenerate each run?" Regeneration is simpler and studies change infrequently. Caching adds complexity (cache invalidation on update). For v1, regeneration is preferred. If performance becomes an issue, caching can be added later.

### Why `_parseMarkdownSections` handles `##` and `###`?

Studies are user-editable, so structure may be inconsistent. Handling both `##` and `###` headers makes the parser more robust. The `level` field distinguishes them for downstream use.

### Why sort alignment matrix by score descending?

The brief's proposal generation uses the top 10 alignments (`alignmentMatrix.slice(0, 10)`). Sorting descending ensures the best matches are surfaced first, limiting the LLM context to the most relevant alignments.
