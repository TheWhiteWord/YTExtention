// background.js - Service Worker for Chrome Extension
// Vanilla JavaScript - integrates ALL converted TypeScript backend services

// Static imports (allowed in module-type service workers)
import { DB_NAME, DB_SCHEMA_VERSION } from './lib/db-schema-version.js';
import { VideoEntryRepository } from './models/VideoEntryRepository.js';
import { CategoryRepository } from './models/CategoryRepository.js';
import { CollectionRepository } from './models/CollectionRepository.js';
import { TagRepository } from './models/TagRepository.js';
import { StudyRepository } from './models/StudyRepository.js';
import { AIStatusManager } from './lib/AIStatusManager.js';
import { SaveWorkflowLogger } from './lib/SaveWorkflowLogger.js';
import { SaveDataValidator } from './lib/SaveDataValidator.js';
import { PreviewDataTransformer } from './lib/PreviewDataTransformer.js';
import { EmbeddingService } from './services/EmbeddingService.js';
import { EmbeddingStore } from './services/EmbeddingStore.js';
import { TranscriptChunkRepository } from './models/TranscriptChunkRepository.js';
import { KnowledgeConnectionRepository } from './models/KnowledgeConnectionRepository.js';
import PipelineOrchestrator from './services/PipelineOrchestrator.js';
import { Summarizer, composeSummaryDirective, mergeDirectionIntoFeedback } from './services/Summarizer.js';
import { PromptTemplates } from './services/PromptTemplates.js';
import { AIClient } from './services/AIClient.js';
import { EndpointHealthMonitor } from './services/EndpointHealthMonitor.js';
import {
  getActiveProfile,
  saveActiveProfile,
  deleteCustomEndpoint,
  saveCustomEndpoint,
  listSavedEndpoints,
  resetProviderSettings,
  validateEndpointSecurity,
} from './services/ProviderProfile.js';
import { resolveTaskModel, getTimeout } from './services/AIConfiguration.js';
import { RAGService } from './services/RAGService.js';
import { ConnectionDiscovery } from './services/ConnectionDiscovery.js';
import { initConcurrencyManager, concurrencyManager } from './services/ConcurrencyManager.js';

/**
 * Session-only embedding cache for performance optimization
 * Cleared on Service Worker restart
 *
 * Architecture Note (Phase 7 - Semantic Search Foundation):
 * - Cache key: videoEntryId (string)
 * - Cache value: Float32Array[768] embedding
 * - Population: On first database read in EmbeddingStore.findSimilar()
 * - Eviction: Automatic on Service Worker restart (session-only)
 * - Memory: ~3MB for 1000 videos (768 * 4 bytes * 1000)
 * - Performance: Reduces search time from ~50-100ms to ~10-20ms on cached queries
 */
const embeddingCache = new Map(); // videoEntryId -> Float32Array

/**
 * Get embeddings from cache or database (cache-first strategy)
 * Used by EmbeddingStore.findSimilar() for performance optimization
 *
 * @param {Array<string>} videoIds - Video IDs to load embeddings for
 * @returns {Promise<Map<string, Float32Array>>} Map of videoId -> embedding
 *
 * @example
 * const embeddings = await getEmbeddingsWithCache(['video1', 'video2']);
 * for (const [id, embedding] of embeddings) {
 *   console.log(`Video ${id}: ${embedding.length} dimensions`);
 * }
 */
export async function getEmbeddingsWithCache(videoIds) {
  const result = new Map();
  const toLoad = [];

  // Check cache first
  for (const id of videoIds) {
    if (embeddingCache.has(id)) {
      result.set(id, embeddingCache.get(id));
    } else {
      toLoad.push(id);
    }
  }

  // Load missing embeddings from database
  if (toLoad.length > 0) {
    try {
      const repository = new VideoEntryRepository();
      const videos = await repository.getAll();

      if (toLoad.length > 0) {
        console.log(
          `📦 Cached ${result.size - (videoIds.length - toLoad.length)} embeddings from database (cache size: ${embeddingCache.size})`,
        );
      }
    } catch (error) {
      console.error('❌ Failed to load embeddings from database:', error);
    }
  }

  return result;
}

/**
 * Clear embedding cache (for testing or manual cache invalidation)
 * Normally cleared automatically on Service Worker restart
 */
export function clearEmbeddingCache() {
  const size = embeddingCache.size;
  embeddingCache.clear();
  console.log(`🧹 Cleared embedding cache (${size} entries)`);
}

/**
 * Get embedding cache statistics
 * @returns {{size: number, memoryEstimateMB: number}}
 */
export function getEmbeddingCacheStats() {
  const size = embeddingCache.size;
  const memoryEstimateMB = (size * (EmbeddingService.resolvedDim ?? 768) * 4) / (1024 * 1024); // Float32Array is 4 bytes per element
  return { size, memoryEstimateMB };
}

// Initialize save workflow utilities
const saveLogger = new SaveWorkflowLogger('background');
const saveValidator = new SaveDataValidator();
const saveTransformer = new PreviewDataTransformer();

function toStudySummary(study) {
  return {
    studyId: study.studyId ?? study.id,
    title: study.title,
    sourceVideoIds: Array.isArray(study.sourceVideoIds) ? study.sourceVideoIds : [],
    tags: Array.isArray(study.tags) ? study.tags : [],
    createdAt: study.createdDate ?? null,
    updatedAt: study.lastModified ?? null,
    version: study.version ?? 1,
  };
}

export class YouTubeCollectionsBackground {
  constructor() {
    // Services will be lazy loaded when needed
    this.summarizer = null;
    this.connectionDiscovery = null;
    this.videoRepo = null;
    this.collectionRepo = null;
    this.categoryRepo = null;
    this.tagRepo = null;
    this.transcriptChunkRepo = null;
    this.embeddingService = null;
    this.messaging = null;
    this.aiCoordinator = null;
    this.aiStatusManager = new AIStatusManager({
      instanceId: 'background',
      enableDomBridge: false,
      enableRuntimeBridge: true,
      autoBroadcast: true,
      autoCleanup: true,
      immediateSnapshotOnSubscribe: false,
    });
    this.activeProcessing = new Map();

    this.aiStatusManager.updateOllamaStatus({
      connected: null,
      message: 'Checking AI availability...',
    });

    console.log('🎯 YouTube Collections Background Service Worker Started!');
    this.init();
  }

  async init() {
    // Under Node (unit tests) there is no chrome runtime — skip all browser wiring so the
    // module can be imported and its methods exercised directly.
    if (typeof chrome === 'undefined' || !chrome.runtime) {
      return;
    }
    console.log('🎯 YouTube Collections loaded');

    // Set up message listeners FIRST
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse)
        .then(() => {})
        .catch((error) => {
          console.error('❌ Message handler error:', error.message);
          try {
            sendResponse({ success: false, error: error.message });
          } catch (e) {}
        });

      return true;
    });

    // Initialize repositories
    await this.initializeRepositories();

    // Set up sidepanel
    this.setupSidePanel();

    // Set up context menus
    this.setupContextMenus();

    // Keep service worker alive
    this.setupKeepAlive();

    await this.bootstrapAIStatus();

    // Initialize ConcurrencyManager with user preferences (spec 017 Task 0)
    // Local default: 4 (safe for 8GB VRAM with a 4B LLM). Cloud default: 0 (unlimited).
    try {
      const prefs = await this.getPreferences();
      initConcurrencyManager({
        maxConcurrentLLM: prefs.maxConcurrentLLM ?? 1,
        maxConcurrentEmbed: prefs.maxConcurrentEmbed ?? (prefs.isLocal ? 4 : 0),
      });
    } catch (_) {
      // Preferences unavailable — ConcurrencyManager keeps its safe defaults
    }
  }

  /**
   * Resolve the workhorse model for AI generation (spec 010: one user-configured
   * profile workhorse, no hardcoded model names). Isolated as a method so unit tests
   * can override it without mocking the provider-profile module.
   * @returns {Promise<string|null>}
   */
  async resolveModel() {
    try {
      return await resolveTaskModel();
    } catch (_) {
      return null;
    }
  }

  /**
   * Generate ONE AI field (summary | category | tags) from a source object. Shared core used by
   * both regenerateAIField (saved entry) and the unsaved-preview generate-ai-field path, so the
   * field-generation logic lives in exactly one place.
   * @param {Object} source - has transcript/chapters (summary) and aiInsights.summary (category/tags context)
   * @param {{field:string, feedback?:string, model:string, depth?:string, direction?:string|null}} opts
   *   depth/direction are the design/018 pre-save options — summary only; category/tags ignore them.
   * @returns {Promise<{partial:Object, value:any}>} partial = insight fields to persist; value = display value
   */
  async _generateSingleField(source, { field, feedback, model, depth, direction }) {
    if (field === 'summary') {
      // Regeneration strategy (spec 014):
      //  - If an assembled summary already exists (post-save entry, or pre-save UI feeding a prior
      //    preview back), refine it directly. Skips the full RS pipeline — feedback reshapes the
      //    COMPOSED prose, not the extraction; re-running would only re-produce the same class of
      //    summary at N+1 model calls and would re-touch sections[]/chapterSummaries.
      //  - Otherwise (first generation, no summary yet) run the full RS pipeline from the transcript.
      //  - feedback applies only at the end (refine); it is NEVER injected into stage-1 (would
      //    contaminate Level-2 embeddings and the faithful extraction RS bought us).
      // design/018: a `direction` option composes into the directive exactly once (idempotent
      // merge — upstream callers may already have composed the line). `depth` maps to the
      // assemble lengthTarget on the full-pipeline route only; the saved-leaves route stays
      // word-target-free per spec 014.
      const directive = direction ? mergeDirectionIntoFeedback(feedback, direction) : feedback;
      const existingSummary = source.aiInsights?.summary;
      if (existingSummary && existingSummary.trim()) {
        // Pre-save preview nests leaves under aiInsights.sections; post-save entry holds them
        // top-level (entry.sections). Read both so the primary route fires in either case.
        const savedSections = source.sections || source.aiInsights?.sections || null;
        if (savedSections && savedSections.length) {
          // Regenerate from the SAVED RS leaves — replay Step 3 (group → per-block merge → final
          // merge with feedback) WITHOUT re-running extraction. Full leaf coverage, no truncation.
          // The prior summary prose is intentionally NOT fed back in (leaves are the source of
          // truth). Leaves are not rewritten — they stay faithful to the video.
          console.log('[REGEN] Primary route: regenerating summary from saved RS leaves', {
            count: savedSections.length,
          });
          try {
            const revised = await this.summarizer.regenerateFromLeaves(
              savedSections,
              directive || '',
              source.chapters,
            );
            console.log('[REGEN] Primary route succeeded (summary regenerated from RS leaves)');
            return {
              partial: {
                summary: revised,
                summaryConfidence: source.aiInsights?.summaryConfidence ?? 0.8,
                processingStatus: 'complete',
              },
              value: revised,
            };
          } catch (leafErr) {
            // Primary route broken — log loudly and fall back to the full transcript pipeline.
            // The fallback is kept (per decision), but it is ANNOUNCED so it cannot silently mask
            // the real defect the way the unsolicited e0463a2 fallback originally did.
            console.warn(
              '[REGEN] Primary RS-leaves route FAILED — falling back to full transcript pipeline:',
              leafErr?.message || leafErr,
            );
          }
        }
        // Fallback: leaves were never persisted (e.g. entry saved before sections became
        // embedding-independent, or embeddings were down at save time), OR the primary route above
        // threw. Re-run the full RS pipeline from the transcript, which is always stored in the DB —
        // this preserves the pre-014 behaviour (regen worked as long as the transcript existed) and
        // keeps regen robust even when no leaves are available. Feedback threads through
        // generateSummary → assemble final merge.
        console.log('[REGEN] Fallback route: regenerating summary via full transcript pipeline');
      }
      // Transcript-only summary (never title-only). Throws on no transcript.
      const summaryResult = await this.summarizer.generateSummary(
        {
          ...source,
          transcript: source.transcript,
          chapters: source.chapters,
        },
        { feedback: directive || null, depth, direction },
      );
      return {
        partial: {
          summary: summaryResult.summary,
          summaryConfidence: summaryResult.summaryConfidence,
          processingStatus: 'complete',
        },
        value: summaryResult.summary,
      };
    } else if (field === 'category') {
      const existingCategories = (await this.categoryRepo.getAll()).map((c) => c.name);
      // Reuse the existing feedback-aware prompt when the user gave regeneration instructions;
      // otherwise fall back to the standard category prompt (no-feedback path unchanged).
      const categoryPrompt = feedback
        ? this.promptTemplates.generateRegenerationPrompt(
            'category',
            source,
            source.aiInsights?.suggestedCategory || source.aiInsights?.suggestedCategoryId || '',
            feedback,
            { summary: source.aiInsights?.summary || '', existingCategories },
          )
        : this.promptTemplates.generateCategoryPrompt(source, {
            summary: source.aiInsights?.summary || '',
            existingCategories,
          });
      const categoryResponse = await this.aiClient.generate(model, categoryPrompt, {
        temperature: 0.3,
      });
      const suggestedCategory = this.promptTemplates.parseCategoryResponse(
        categoryResponse.content,
      );
      return {
        partial: { suggestedCategory, processingStatus: 'complete' },
        value: suggestedCategory,
      };
    } else if (field === 'tags') {
      const existingTags = (await this.tagRepo.getAll()).map((t) => t.name);
      const tagsPrompt = feedback
        ? this.promptTemplates.generateRegenerationPrompt(
            'tags',
            source,
            source.aiInsights?.generatedTags || [],
            feedback,
            { summary: source.aiInsights?.summary || '', existingTags, maxTags: 8 },
          )
        : this.promptTemplates.generateTagsPrompt(source, {
            summary: source.aiInsights?.summary || '',
            category:
              source.aiInsights?.suggestedCategoryId || source.aiInsights?.suggestedCategory || '',
            existingTags,
            userTags: [],
            maxTags: 8,
          });
      const tagsResponse = await this.aiClient.generate(model, tagsPrompt, { temperature: 0.5 });
      const generatedTags = this.promptTemplates.parseTagsResponse(tagsResponse.content);
      return { partial: { generatedTags, processingStatus: 'complete' }, value: generatedTags };
    }
    return { partial: {}, value: null };
  }

  /**
   * Regenerate a single AI field (summary | category | tags) for a SAVED video.
   * Transcript-only for summary (never title-only; throws on no transcript). Persists the
   * result via VideoEntryRepository.updateAIInsights. Returns a response-shaped object
   * ({ success, data } or { success:false, error }) so the message handler can forward it.
   * @param {{videoEntryId:string, field:string, feedback?:string}} payload
   */
  async regenerateAIField({ videoEntryId, field, feedback }) {
    if (!videoEntryId) {
      throw new Error('Missing videoEntryId for regenerate-ai-field');
    }
    if (!field || !['summary', 'category', 'tags'].includes(field)) {
      throw new Error('Invalid field for regeneration. Must be summary, category, or tags');
    }

    console.log(`🔄 Regenerating ${field} for video ${videoEntryId}`);
    console.log(`💬 User feedback: ${feedback || '(none)'}`);

    const entry = await this.videoRepo.findById(videoEntryId);
    if (!entry) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    // Resolve the model from the active provider profile — never rely on this.summarizer.model
    // being pre-set (it defaults to null). No model configured ⇒ surface a clear failure.
    const selectedModel = await this.resolveModel();
    if (!selectedModel) {
      return {
        success: false,
        error:
          'Regeneration failed: no AI model configured. Set a provider profile / endpoint first.',
      };
    }
    this.summarizer.model = selectedModel;

    const { partial, value } = await this._generateSingleField(entry, {
      field,
      feedback,
      model: selectedModel,
    });

    const updatedEntry = await this.videoRepo.updateAIInsights(videoEntryId, partial);

    // Re-embed L1 summary if content changed (spec 015 D5).
    if (field === 'summary' && partial.summary) {
      try {
        const newHash = EmbeddingService.hashText(partial.summary);
        const oldHash = entry.contentHash;

        if (newHash !== oldHash) {
          console.log(`🔄 Summary content changed (hash mismatch), re-embedding L1`);
          const newEmbedding = await EmbeddingService.generateEmbedding(partial.summary);
          const normalized = EmbeddingService.normalize(newEmbedding);
          await this.videoRepo.update(videoEntryId, {
            embedding: normalized,
            embeddingModel: EmbeddingService.resolvedModel,
            embeddingDim: normalized.length,
            contentHash: newHash,
          });
          console.log(`✅ L1 embedding regenerated (${normalized.length} dims)`);
        } else {
          console.log(`⏭️ Summary content unchanged (hash match), skipping L1 re-embed`);
        }
      } catch (embedErr) {
        console.warn(`⚠️ L1 re-embed failed after regen:`, embedErr.message);
        // Don't fail the regeneration — embedding is enhancement
      }
    }

    console.log(`✅ ${field} regenerated successfully:`, value);

    // Invalidate connections if summary or tags changed (staleness)
    if (['summary', 'tags'].includes(field)) {
      console.log(`🔗 ${field} changed, invalidating connections for ${videoEntryId}`);
      // Fire-and-forget: don't block the regenerate response
      this._runConnectionsDiscovery(videoEntryId);
    }

    return {
      success: true,
      data: {
        videoEntryId,
        field,
        newValue: value,
        updatedEntry: {
          aiInsights: updatedEntry.aiInsights,
          uiMetadata: updatedEntry.uiMetadata,
        },
      },
    };
  }

  /**
   * Generate ONE AI field candidate for a SAVED video without persisting it.
   * Same shared generation core as regenerateAIField; the preview displays the value
   * and the later explicit save persists it. Used by targeted previews.
   * @param {{videoEntryId:string, field:string, feedback?:string}} payload
   */
  async previewRegenerateAIField({ videoEntryId, field, feedback }) {
    if (!videoEntryId) {
      throw new Error('Missing videoEntryId for preview-regenerate-ai-field');
    }
    if (!field || !['summary', 'category', 'tags'].includes(field)) {
      throw new Error('Invalid field for preview regeneration. Must be summary, category, or tags');
    }

    console.log(`🔮 Preview-regenerating ${field} for video ${videoEntryId} (not persisted)`);
    console.log(`💬 User feedback: ${feedback || '(none)'}`);

    const entry = await this.videoRepo.findById(videoEntryId);
    if (!entry) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const selectedModel = await this.resolveModel();
    if (!selectedModel) {
      return {
        success: false,
        error:
          'Regeneration failed: no AI model configured. Set a provider profile / endpoint first.',
      };
    }
    this.summarizer.model = selectedModel;

    const { partial, value } = await this._generateSingleField(entry, {
      field,
      feedback,
      model: selectedModel,
    });

    return {
      success: true,
      data: {
        videoEntryId,
        field,
        newValue: value,
        partial,
        persisted: false,
      },
    };
  }

  /**
   * Normalize the unified pre-save options payload (design/018) shared by
   * generate-preview-insights and the preview-regenerate-new-* handlers:
   *   { depth, direction, instructions }
   * - depth: 'quick' | 'standard' | 'deep'; anything else (or absent) -> 'standard'
   * - direction: non-blank string -> trimmed string, else null
   * - instructions: string -> trimmed, else ''
   * Backward compat: when the options object is absent entirely, `legacyInstructions`
   * (userContext.naturalInput, or the legacy `feedback` field) becomes the instructions.
   * @param {Object|null|undefined} options
   * @param {string} [legacyInstructions]
   * @returns {{depth:string, direction:string|null, instructions:string}}
   */
  _normalizePreviewOptions(options, legacyInstructions) {
    const raw = options && typeof options === 'object' ? options : null;
    const depth = raw && ['quick', 'standard', 'deep'].includes(raw.depth) ? raw.depth : 'standard';
    const direction =
      raw && typeof raw.direction === 'string' && raw.direction.trim()
        ? raw.direction.trim()
        : null;
    let instructions = raw && typeof raw.instructions === 'string' ? raw.instructions.trim() : '';
    if (!raw && typeof legacyInstructions === 'string') {
      instructions = legacyInstructions.trim();
    }
    return { depth, direction, instructions };
  }

  /**
   * Generate ONE AI field candidate for a NEW video without persisting it.
   * Builds an in-memory source from the extracted metadata/transcript and uses
   * the same generation core as saved previews. Used by the new-entry preview.
   * @param {{metadata: object, field: string, feedback?: string, options?: object}} payload
   */
  async previewRegenerateNewField({ metadata, field, feedback, options }) {
    if (!metadata?.youtubeId) {
      throw new Error('Missing metadata for preview-regenerate-new-field');
    }
    if (!field || !['summary', 'category', 'tags'].includes(field)) {
      throw new Error('Invalid field for new-entry preview regeneration.');
    }

    console.log(`🔮 Preview-regenerating ${field} for new video (not persisted)`);
    console.log(`💬 User feedback: ${feedback || '(none)'}`);

    // design/018 unified pre-save options. When options are absent, the legacy `feedback`
    // string is the instructions (backward compat). The composed directive (direction line
    // first, then instructions) threads into the SUMMARY only; category/tags keep the legacy
    // feedback string — never the raw pre-save guidance (same design as generate-preview-insights).
    const previewOptions = this._normalizePreviewOptions(options, feedback);
    const summaryDirective = composeSummaryDirective(previewOptions);

    const selectedModel = await this.resolveModel();
    if (!selectedModel) {
      return {
        success: false,
        error:
          'Regeneration failed: no AI model configured. Set a provider profile / endpoint first.',
      };
    }
    this.summarizer.model = selectedModel;

    const source = {
      videoEntryId: 'new-entry',
      youtubeId: metadata.youtubeId,
      title: metadata.title,
      channelTitle: metadata.channelName,
      transcript: metadata.transcript,
      chapters: metadata.chapters,
      aiInsights: {
        summary: null,
        suggestedCategory: null,
        generatedTags: [],
      },
    };

    const { value } = await this._generateSingleField(source, {
      field,
      feedback: field === 'summary' ? summaryDirective || null : feedback,
      model: selectedModel,
      depth: previewOptions.depth,
      direction: previewOptions.direction,
    });

    return {
      success: true,
      data: {
        field,
        newValue: value,
        persisted: false,
      },
    };
  }

  /**
   * Generate a full non-persisting candidate bundle for a NEW video: summary
   * first, then category and tags using the new summary. Never persists.
   * @param {{metadata: object, feedback?: string, options?: object}} payload
   */
  async previewRegenerateNewAll({ metadata, feedback, options }) {
    if (!metadata?.youtubeId) {
      throw new Error('Missing metadata for preview-regenerate-new-all');
    }

    console.log('🔮 Preview-regenerating all fields for new video (not persisted)');
    console.log(`💬 User feedback: ${feedback || '(none)'}`);

    // design/018 unified pre-save options. When options are absent, the legacy `feedback`
    // string is the instructions (backward compat). The composed directive threads into the
    // SUMMARY only; category/tags below keep the legacy feedback string (never the raw
    // pre-save guidance — same design as generate-preview-insights).
    const previewOptions = this._normalizePreviewOptions(options, feedback);
    const summaryDirective = composeSummaryDirective(previewOptions);

    const selectedModel = await this.resolveModel();
    if (!selectedModel) {
      return {
        success: false,
        error:
          'Regeneration failed: no AI model configured. Set a provider profile / endpoint first.',
      };
    }
    this.summarizer.model = selectedModel;

    const source = {
      videoEntryId: 'new-entry',
      youtubeId: metadata.youtubeId,
      title: metadata.title,
      channelTitle: metadata.channelName,
      transcript: metadata.transcript,
      chapters: metadata.chapters,
      aiInsights: {
        summary: null,
        suggestedCategory: null,
        generatedTags: [],
      },
    };

    const newValues = {};
    const errors = {};

    // Summary first — via generateSummary directly (not _generateSingleField) so the RS
    // sections[] artifact refreshes alongside the prose and travels back in newValues
    // (design/018: pre-save depth/direction/instructions thread into the generation).
    const summaryResult = await this.summarizer.generateSummary(source, {
      feedback: summaryDirective || null,
      depth: previewOptions.depth,
      direction: previewOptions.direction,
    });
    newValues.summary = summaryResult.summary;
    newValues.sections = summaryResult.sections || null;

    let working = {
      ...source,
      aiInsights: {
        ...source.aiInsights,
        summary: summaryResult.summary,
      },
    };

    try {
      const categoryResult = await this._generateSingleField(working, {
        field: 'category',
        feedback,
        model: selectedModel,
      });
      newValues.category = categoryResult.value;
      working = {
        ...working,
        aiInsights: {
          ...working.aiInsights,
          suggestedCategory: categoryResult.value,
        },
      };
    } catch (caught) {
      errors.category = caught instanceof Error ? caught.message : 'Category regeneration failed.';
    }

    try {
      const tagsResult = await this._generateSingleField(working, {
        field: 'tags',
        feedback,
        model: selectedModel,
      });
      newValues.tags = tagsResult.value;
    } catch (caught) {
      errors.tags = caught instanceof Error ? caught.message : 'Tags regeneration failed.';
    }

    return {
      success: true,
      data: {
        newValues,
        errors,
        persisted: false,
      },
    };
  }

  /**
   * Generate a full non-persisting candidate bundle for a SAVED video: summary first, then
   * category and tags using the new summary. Never persists. Used by the full preview's
   * "Regenerate all" action.
   * @param {{videoEntryId:string, feedback?:string}} payload
   */
  async previewRegenerateAll({ videoEntryId, feedback }) {
    if (!videoEntryId) {
      throw new Error('Missing videoEntryId for preview-regenerate-all');
    }

    console.log(`🔮 Preview-regenerating all fields for video ${videoEntryId} (not persisted)`);
    console.log(`💬 User feedback: ${feedback || '(none)'}`);

    const entry = await this.videoRepo.findById(videoEntryId);
    if (!entry) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const selectedModel = await this.resolveModel();
    if (!selectedModel) {
      return {
        success: false,
        error:
          'Regeneration failed: no AI model configured. Set a provider profile / endpoint first.',
      };
    }
    this.summarizer.model = selectedModel;

    const newValues = {};
    const errors = {};

    const summaryResult = await this._generateSingleField(entry, {
      field: 'summary',
      feedback,
      model: selectedModel,
    });
    newValues.summary = summaryResult.value;

    let working = {
      ...entry,
      aiInsights: {
        ...entry.aiInsights,
        summary: summaryResult.value,
        summaryConfidence:
          summaryResult.partial.summaryConfidence ?? entry.aiInsights?.summaryConfidence ?? 0.8,
        processingStatus: 'complete',
      },
    };

    try {
      const categoryResult = await this._generateSingleField(working, {
        field: 'category',
        feedback,
        model: selectedModel,
      });
      newValues.category = categoryResult.value;
      working = {
        ...working,
        aiInsights: {
          ...working.aiInsights,
          suggestedCategory: categoryResult.value,
          suggestedCategoryId: undefined,
        },
      };
    } catch (caught) {
      errors.category = caught instanceof Error ? caught.message : 'Category regeneration failed.';
    }

    try {
      const tagsResult = await this._generateSingleField(working, {
        field: 'tags',
        feedback,
        model: selectedModel,
      });
      newValues.tags = tagsResult.value;
    } catch (caught) {
      errors.tags = caught instanceof Error ? caught.message : 'Tags regeneration failed.';
    }

    return {
      success: true,
      data: {
        videoEntryId,
        newValues,
        errors,
        persisted: false,
      },
    };
  }

  /**
   * Generate a no-context AI-edit candidate for a SAVED video without persisting it.
   * Uses only the current value, title/channel, optional advisory taxonomy, and instruction.
   * @param {{videoEntryId:string, field:string, instruction?:string}} payload
   */
  async previewAiEditField({ videoEntryId, field, instruction }) {
    if (!videoEntryId) {
      throw new Error('Missing videoEntryId for preview-ai-edit-field');
    }
    if (!field || !['summary', 'category', 'tags'].includes(field)) {
      throw new Error('Invalid field for AI edit. Must be summary, category, or tags');
    }

    console.log(`✨ Preview-AI-editing ${field} for video ${videoEntryId} (not persisted)`);
    console.log(`📝 Instruction: ${instruction || '(none)'}`);

    const entry = await this.videoRepo.findById(videoEntryId);
    if (!entry) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const selectedModel = await this.resolveModel();
    if (!selectedModel) {
      return {
        success: false,
        error: 'AI edit failed: no AI model configured. Set a provider profile / endpoint first.',
      };
    }
    this.summarizer.model = selectedModel;

    const currentSummary = entry.aiInsights?.summary || '';
    let value;
    let partial;

    if (field === 'summary') {
      const prompt = this.promptTemplates.generateAiEditPrompt(
        'summary',
        entry,
        currentSummary,
        instruction,
        { summary: currentSummary },
      );
      const response = await this.aiClient.generate(selectedModel, prompt, {
        temperature: 0.4,
      });
      value = response.content.trim();
      partial = { summary: value };
    } else if (field === 'category') {
      const existingCategories = (await this.categoryRepo.getAll()).map(
        (category) => category.name,
      );
      const prompt = this.promptTemplates.generateAiEditPrompt(
        'category',
        entry,
        entry.aiInsights?.suggestedCategoryId || '',
        instruction,
        {
          summary: currentSummary,
          existingCategories,
        },
      );
      const response = await this.aiClient.generate(selectedModel, prompt, {
        temperature: 0.3,
      });
      value = this.promptTemplates.parseCategoryResponse(response.content);
      partial = { suggestedCategory: value };
    } else {
      const existingTags = (await this.tagRepo.getAll()).map((tag) => tag.name);
      const prompt = this.promptTemplates.generateAiEditPrompt(
        'tags',
        entry,
        entry.aiInsights?.generatedTags || [],
        instruction,
        {
          summary: currentSummary,
          existingTags,
        },
      );
      const response = await this.aiClient.generate(selectedModel, prompt, {
        temperature: 0.4,
      });
      value = this.promptTemplates.parseTagsResponse(response.content);
      partial = { generatedTags: value };
    }

    return {
      success: true,
      data: {
        videoEntryId,
        field,
        newValue: value,
        partial,
        persisted: false,
      },
    };
  }

  async initializeRepositories() {
    try {
      console.log('🔄 Creating repository instances...');

      // Initialize database schema first
      await this.initializeDatabase();

      // Create repository instances
      this.videoRepo = new VideoEntryRepository();
      this.collectionRepo = new CollectionRepository();
      this.categoryRepo = new CategoryRepository();
      this.tagRepo = new TagRepository();
      this.transcriptChunkRepo = new TranscriptChunkRepository();
      this.knowledgeConnectionRepo = new KnowledgeConnectionRepository();

      // Initialize Phase 008 services for multi-level embeddings
      this.embeddingService = EmbeddingService;

      // Initialize Pipeline Orchestrator (Phase 9)
      this.studyRepo = new StudyRepository();
      this.aiClient = new AIClient();
      this.ragService = new RAGService();
      this.connectionDiscovery = new ConnectionDiscovery();
      this.embeddingStore = new EmbeddingStore({ embeddingService: this.embeddingService });

      // Initialize Summarizer and PromptTemplates for extensive AI processing
      this.summarizer = new Summarizer();
      this.promptTemplates = new PromptTemplates();

      this.pipelineOrchestrator = new PipelineOrchestrator({
        embeddingStore: this.embeddingStore,
        videoEntryRepo: this.videoRepo,
        studyRepo: this.studyRepo,
        collectionRepo: this.collectionRepo,
        connectionDiscovery: this.connectionDiscovery,
        knowledgeConnectionRepo: this.knowledgeConnectionRepo,
        aiClient: this.aiClient,
        ragService: this.ragService,
        embeddingService: this.embeddingService,
        transcriptChunkRepo: this.transcriptChunkRepo,
      });

      console.log('✅ Services initialized: EmbeddingService, PipelineOrchestrator');
    } catch (error) {
      console.error('❌ Repository initialization failed:', error);
      this.videoRepo = null;
      this.collectionRepo = null;
      this.categoryRepo = null;
      this.tagRepo = null;
      this.transcriptChunkRepo = null;
      this.embeddingService = null;
    }
  }

  /**
   * Initialize database schema
   * Creates all required object stores if they don't exist
   * Handles upgrades and ensures schema consistency
   */
  async initializeDatabase() {
    return new Promise((resolve, reject) => {
      const dbName = DB_NAME;
      const version = DB_SCHEMA_VERSION;

      const request = indexedDB.open(dbName, version);

      request.onerror = () => {
        // VersionError = requested version is lower than existing. Recover by deleting.
        if (request.error?.name === 'VersionError') {
          console.warn(
            `⚠️ VersionError: requested v${version} but DB is at a higher version. Deleting stale database...`,
          );
          const deleteReq = indexedDB.deleteDatabase(dbName);
          deleteReq.onsuccess = () => {
            console.log('🗑️ Stale database deleted. Retrying...');
            // Retry once with the correct version
            const retryReq = indexedDB.open(dbName, version);
            retryReq.onsuccess = () => {
              console.log('✅ Database initialized successfully (after recovery)');
              retryReq.result.close();
              resolve();
            };
            retryReq.onerror = () => {
              console.error('❌ Database recovery failed:', retryReq.error);
              reject(retryReq.error);
            };
          };
          deleteReq.onerror = () => {
            console.error('❌ Failed to delete stale database:', deleteReq.error);
            reject(deleteReq.error);
          };
          deleteReq.onblocked = () => {
            console.warn('⚠️ Delete blocked — other connections open. Proceeding anyway...');
            resolve();
          };
          return;
        }
        console.error('❌ Database initialization failed:', request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        console.log('✅ Database initialized successfully');
        request.result.close();
        resolve();
      };

      request.onupgradeneeded = (event) => {
        console.log('🔧 Database schema upgrade needed:', event.oldVersion, '→', event.newVersion);
        const db = event.target.result;
        const oldVersion = event.oldVersion;
        const newVersion = event.newVersion;
        const transaction = event.target.transaction;

        // Create videoEntries store
        if (!db.objectStoreNames.contains('videoEntries')) {
          const store = db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
          store.createIndex('byYoutubeId', 'youtubeId', { unique: true });
          store.createIndex('byUpdatedAt', 'updatedAt');
          store.createIndex('byWatchStatus', 'watchStatus');
          store.createIndex('byCollection', 'collections', { multiEntry: true });
          store.createIndex('byProcessingStatus', 'aiInsights.processingStatus');
          store.createIndex('byBookmark', 'uiMetadata.bookmarked');
          store.createIndex('byLastViewed', 'uiMetadata.lastViewed');
          console.log('✅ VideoEntries store created');
        }

        // Create collections store
        if (!db.objectStoreNames.contains('collections')) {
          const store = db.createObjectStore('collections', { keyPath: 'collectionId' });
          store.createIndex('byName', 'name', { unique: true });
          store.createIndex('byUpdatedAt', 'updatedAt');
          store.createIndex('byParentId', 'hierarchy.parentId');
          store.createIndex('byLevel', 'hierarchy.level');
          console.log('✅ Collections store created');
        }

        // Create categories store
        if (!db.objectStoreNames.contains('categories')) {
          const store = db.createObjectStore('categories', { keyPath: 'categoryId' });
          store.createIndex('byNormalizedName', 'normalizedName', { unique: true });
          store.createIndex('byUsageCount', 'usageCount');
          store.createIndex('byCreatedAt', 'createdAt');
          store.createIndex('byCreatedBy', 'createdBy');
          console.log('✅ Categories store created');
        }

        // Create tags store
        if (!db.objectStoreNames.contains('tags')) {
          const store = db.createObjectStore('tags', { keyPath: 'tagId' });
          store.createIndex('byNormalizedName', 'normalizedName', { unique: true });
          store.createIndex('byUsageCount', 'usageCount');
          store.createIndex('byLastUsed', 'lastUsed');
          store.createIndex('byCreatedBy', 'createdBy');
          console.log('✅ Tags store created');
        }

        // Create userQueries store
        if (!db.objectStoreNames.contains('userQueries')) {
          const store = db.createObjectStore('userQueries', { keyPath: 'queryId' });
          store.createIndex('bySession', 'sessionId');
          store.createIndex('byIntent', 'intent');
          store.createIndex('byCreatedAt', 'createdAt');
          console.log('✅ UserQueries store created');
        }

        // Create knowledgeConnections store
        if (!db.objectStoreNames.contains('knowledgeConnections')) {
          const store = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
          store.createIndex('bySource', 'sourceVideoId');
          store.createIndex('byTarget', 'targetVideoId');
          store.createIndex('byStrength', 'relationship.strength');
          store.createIndex('byType', 'connectionType');
          console.log('✅ KnowledgeConnections store created');
        }

        // Create uiState store
        if (!db.objectStoreNames.contains('uiState')) {
          const store = db.createObjectStore('uiState', { keyPath: 'userId' });
          store.createIndex('byLastActive', 'lastActive');
          console.log('✅ UIState store created');
        }

        // Create preferences store
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', { keyPath: 'id' });
          console.log('✅ Preferences store created');
        }

        // Phase 8: Conversational Chat stores
        // v7→v8 migration: Add studies store, ensure all stores exist
        if (oldVersion < 8) {
          console.log(
            `🔄 Migrating v${oldVersion}→v8: Adding studies store and ensuring all stores...`,
          );
        }

        // Ensure all stores exist (idempotent - checks before creating)

        if (!db.objectStoreNames.contains('conversations')) {
          const store = db.createObjectStore('conversations', { keyPath: 'sessionId' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('lastMessageAt', 'lastMessageAt', { unique: false });
          console.log('✅ Conversations store created (Phase 8)');
        }

        if (!db.objectStoreNames.contains('messages')) {
          const store = db.createObjectStore('messages', { keyPath: 'messageId' });
          store.createIndex('sessionId', 'sessionId', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('senderType', 'senderType', { unique: false });
          console.log('✅ Messages store created (Phase 8)');
        }

        if (!db.objectStoreNames.contains('transcriptChunks')) {
          const store = db.createObjectStore('transcriptChunks', {
            keyPath: ['videoId', 'chunkNumber'],
          });
          store.createIndex('videoId', 'videoId', { unique: false });
          store.createIndex('extractionDate', 'extractionDate', { unique: false });
          console.log('✅ TranscriptChunks store created (Phase 8)');
        }

        // Create studies store (Phase 8)
        if (!db.objectStoreNames.contains('studies')) {
          const store = db.createObjectStore('studies', { keyPath: 'studyId' });
          store.createIndex('title', 'title', { unique: false });
          store.createIndex('createdDate', 'createdDate', { unique: false });
          store.createIndex('lastModified', 'lastModified', { unique: false });
          console.log('✅ Studies store created (Phase 8)');
        }

        // Phase 8: Optimization Indexes (v9)
        if (oldVersion < 9) {
          console.log('🔄 Migrating to v9: Adding optimization indexes...');

          if (transaction) {
            const store = transaction.objectStore('videoEntries');

            if (!store.indexNames.contains('byTitle')) {
              store.createIndex('byTitle', 'title');
              console.log('✅ Created byTitle index');
            }

            if (!store.indexNames.contains('byCreatedAt')) {
              store.createIndex('byCreatedAt', 'createdAt');
              console.log('✅ Created byCreatedAt index');
            }

            if (!store.indexNames.contains('byTags')) {
              store.createIndex('byTags', 'tags', { multiEntry: true });
              console.log('✅ Created byTags index');
            }
          } else {
            console.warn('⚠️ Cannot add indexes: transaction missing');
          }

          console.log('✅ Migration to v9 complete!');
        }

        console.log('✅ Database schema setup complete');
      };
    });
  }

  // OLD DATABASE METHODS REMOVED - NOW USING REPOSITORIES ONLY
  // Removed: initDatabase(), openIndexedDB(), deleteDatabase(), ensureDatabaseReady()
  // Removed: getAllFromStore(), getFromStore(), putInStore()
  // All data access now goes through VideoEntryRepository, CollectionRepository, etc.

  async handleMessage(message, sender, sendResponse) {
    try {
      const action = message?.kind || message?.action;

      if (!action) {
        sendResponse({ success: false, error: 'Message must include kind or action' });
        return;
      }

      switch (action) {
        case 'get-collections': {
          const collections = await this.getCollections();
          sendResponse({
            success: true,
            data: {
              collections: collections.map((collection) => ({
                id: collection.collectionId,
                name: collection.name,
              })),
            },
          });
          break;
        }

        case 'save-video':
          const saveResult = await this.saveVideo(message.payload);
          if (saveResult.success) {
            sendResponse({ success: true, data: { video: saveResult.entry } });
          } else {
            sendResponse({ success: false, error: saveResult.errors?.join(', ') || 'Save failed' });
          }
          break;

        case 'update-video': {
          // Update existing video entry
          const { videoEntryId, updates } = message.payload;

          if (!videoEntryId) {
            throw new Error('Missing videoEntryId for update-video');
          }

          console.log(`🔄 Updating video entry: ${videoEntryId}`);

          try {
            // Use VideoEntryRepository to update the entry
            const updatedVideo = await this.videoRepo.update(videoEntryId, {
              ...updates.metadata,
              aiInsights: updates.aiInsights,
              userInputs: updates.userInputs,
              collections: updates.userInputs?.collections || [],
              lastModified: new Date().toISOString(),
            });

            console.log(`✅ Video updated successfully:`, updatedVideo.title);

            // Invalidate connections if tags changed (staleness)
            if (updates.aiInsights?.generatedTags || updates.userInputs?.tags) {
              console.log(`🔗 Tags changed, invalidating connections for ${videoEntryId}`);
              this._runConnectionsDiscovery(videoEntryId);
            }

            sendResponse({
              success: true,
              video: updatedVideo,
            });
          } catch (error) {
            console.error(`❌ Failed to update video:`, error);
            sendResponse({
              success: false,
              error: error.message,
            });
          }
          break;
        }

        case 'create-collection':
          const collection = await this.createCollection(message.payload);
          sendResponse({
            success: true,
            data: {
              collection: {
                id: collection.collectionId,
                name: collection.name,
              },
            },
          });
          break;

        case 'get-videos':
          const videos = await this.getVideos(message.payload?.collectionId);
          // Deep clone to ensure serializable (Chrome structured cloning requirement)
          const videosResponse = {
            success: true,
            videos: JSON.parse(JSON.stringify(videos)),
          };
          sendResponse(videosResponse);
          break;

        case 'library.list': {
          const videos = await this.getVideos();
          const items = videos.map((video) => ({
            videoEntryId: video.videoEntryId ?? video.id,
            youtubeId: video.youtubeId,
            title: video.title,
            channelTitle: video.channelTitle ?? video.channelName,
            thumbnailUrl: video.thumbnailUrl ?? null,
            publishedAt: video.publishedAt ?? null,
            durationSeconds:
              typeof video.durationSeconds === 'number' ? video.durationSeconds : null,
            watchStatus: video.watchStatus ?? 'unknown',
            collections: Array.isArray(video.collections) ? video.collections : [],
          }));
          sendResponse({
            success: true,
            data: { items, total: videos.length },
          });
          break;
        }

        case 'studies.list': {
          const studies = await this.studyRepo.getAll();
          const items = await Promise.all(studies.map((study) => this.toStudySummary(study)));
          sendResponse({
            success: true,
            data: { items, total: studies.length },
          });
          break;
        }

        case 'studies.get': {
          const studyId = message.payload?.studyId;
          if (!studyId) {
            throw new Error('Missing studyId for studies.get');
          }
          const study = await this.studyRepo.get(studyId);
          if (!study) {
            sendResponse({ success: false, error: 'Study not found' });
            break;
          }
          const enriched = await this.toStudySummary(study);
          sendResponse({
            success: true,
            data: { ...study, sources: enriched.sources, sourceCount: enriched.sourceCount },
          });
          break;
        }

        case 'studies.update': {
          // Local try/catch (not the outer one) so failures answer with the
          // same { success: false, error } envelope the bridge expects.
          try {
            const studyId = message.payload?.studyId;
            if (!studyId) {
              throw new Error('Missing studyId for studies.update');
            }
            const study = await this.studyRepo.update(studyId, message.payload?.updates);
            const enriched = await this.toStudySummary(study);
            sendResponse({
              success: true,
              // Inner shape mirrors studies.get: the study fields plus sources/sourceCount.
              data: {
                study: { ...study, sources: enriched.sources, sourceCount: enriched.sourceCount },
              },
            });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'video.get': {
          const videoId = message.payload?.videoId;
          if (!videoId) {
            throw new Error('Missing videoId for video.get');
          }

          let videoDetails = await this.videoRepo.findById(videoId);
          if (!videoDetails) {
            videoDetails = await this.videoRepo.findByYoutubeId(videoId);
          }

          if (!videoDetails) {
            sendResponse({ success: false, error: 'Video not found' });
            break;
          }

          sendResponse({ success: true, data: videoDetails });
          break;
        }

        case 'get-video-details': {
          const videoId = message.payload?.videoId;
          if (!videoId) {
            throw new Error('Missing videoId for get-video-details');
          }

          // Use repository to find video by ID (handles both UUID and YouTube ID if needed)
          // Try UUID first
          let videoDetails = await this.videoRepo.findById(videoId);

          // If not found, try by YouTube ID
          if (!videoDetails) {
            videoDetails = await this.videoRepo.findByYoutubeId(videoId);
          }

          if (videoDetails) {
            sendResponse({
              success: true,
              video: JSON.parse(JSON.stringify(videoDetails)),
            });
          } else {
            sendResponse({ success: false, error: 'Video not found' });
          }
          break;
        }

        case 'search-videos':
          const searchResults = await this.searchVideos(
            message.payload?.query,
            message.payload?.filters,
          );
          sendResponse({ success: true, results: searchResults });
          break;

        case 'generate-preview-insights': {
          // Generate AI insights for preview modal before saving
          const videoMetadata = message.payload?.videoMetadata;
          const userContext = message.payload?.userContext || {};

          if (!videoMetadata) {
            throw new Error('Missing videoMetadata for generate-preview-insights');
          }

          const processingId = `preview-${videoMetadata.youtubeId}-${Date.now()}`;

          // Helper to send progress updates
          const sendProgress = (message) => {
            chrome.runtime
              .sendMessage({
                kind: 'ai-progress',
                payload: { message },
              })
              .catch(() => {}); // Ignore errors if sidepanel closed
          };

          // Check if AI endpoint is available
          try {
            sendProgress('Checking AI availability...');
            const availableModels = await this.getOllamaModels();
            if (!availableModels || availableModels.length === 0) {
              throw new Error('AI endpoint not connected or no models available');
            }

            // 1. Enrich metadata with transcript if missing
            let transcript = videoMetadata.transcript;
            if (!transcript) {
              console.log('📝 Transcript not in metadata — fetching from tab...');
              sendProgress('Fetching video transcript...');
              transcript = await this._fetchTranscriptFromTab(videoMetadata.youtubeId);
              if (transcript) {
                console.log(`✅ Fetched transcript with ${transcript.length} segments`);
                videoMetadata.transcript = transcript;
                sendProgress(`Transcript fetched (${transcript.length} segments)...`);
              } else {
                console.log(
                  '⚠️ Could not fetch transcript — summary requires a transcript, skipping summary',
                );
                sendProgress('Transcript unavailable — no summary generated');
              }
            }

            // 2. Generate Summary using Summarizer (Extensive Implementation)
            // The initial "AI guidance (optional)" field (userContext.naturalInput) is threaded into
            // the summary ONLY, via the SAME mechanism as regenerate feedback: generateSummary passes
            // it as `feedback` into assemble(), which applies it exactly once at the final merge
            // (Step 3 replay from the RS leaves). Category/tags below receive the (guidance-shaped)
            // summary as context but NEVER the raw guidance string, per design.
            // design/018: the unified pre-save options { depth, direction, instructions } compose
            // into ONE directive (direction line first, then instructions, blank-line joined,
            // empty parts omitted) passed as feedback; depth/direction also travel as options.
            // When options are absent, the legacy userContext.naturalInput is the instructions.
            console.log('🧠 Generating extensive summary...');
            sendProgress('Generating smart summary...');
            const previewOptions = this._normalizePreviewOptions(
              message.payload?.options,
              userContext.naturalInput,
            );
            const summaryDirective = composeSummaryDirective(previewOptions);
            const summaryResult = await this.summarizer.generateSummary(videoMetadata, {
              feedback: summaryDirective || null,
              depth: previewOptions.depth,
              direction: previewOptions.direction,
            });
            const summary = summaryResult.summary;
            console.log('✅ Summary generated');

            // 3. Generate Category using PromptTemplates
            console.log('🏷️ Generating category...');
            sendProgress('Analyzing category...');
            // Get existing categories for context
            const existingCategories = await this.categoryRepo.getAll();
            const categoryNames = existingCategories.map((c) => c.name);

            const categoryPrompt = this.promptTemplates.generateCategoryPrompt(videoMetadata, {
              summary: summary,
              existingCategories: categoryNames,
            });

            const categoryResponse = await this.aiClient.generate(
              this.summarizer.model,
              categoryPrompt,
              {
                temperature: 0.3,
              },
            );

            const suggestedCategoryName = this.promptTemplates.parseCategoryResponse(
              categoryResponse.content,
            );
            console.log(`✅ Category suggested: ${suggestedCategoryName}`);

            // 4. Generate Tags using PromptTemplates
            console.log('🏷️ Generating tags...');
            sendProgress('Generating relevant tags...');
            // Get existing tags for context
            const existingTags = await this.tagRepo.getAll();
            const tagNames = existingTags.map((t) => t.name);

            const tagsPrompt = this.promptTemplates.generateTagsPrompt(videoMetadata, {
              summary: summary,
              category: suggestedCategoryName,
              existingTags: tagNames,
              userTags: userContext.naturalInput ? [] : [], // Could extract from natural input
              maxTags: 8,
            });

            const tagsResponse = await this.aiClient.generate(this.summarizer.model, tagsPrompt, {
              temperature: 0.5,
            });

            const suggestedTagNames = this.promptTemplates.parseTagsResponse(tagsResponse.content);
            console.log(`✅ Tags suggested: ${suggestedTagNames.join(', ')}`);

            const insights = {
              summary: summary,
              // 014: structured RS sections[] artifact (Level-2 embeddings). Replaces the lossy
              // the faithful RS leaves through to entry.sections (embedding-independent).
              sections: summaryResult.sections || null,
              suggestedCategory: null, // ID is unknown, pass name to be handled by UI
              suggestedCategoryName: suggestedCategoryName,
              generatedTags: [], // IDs are unknown
              suggestedTagNames: suggestedTagNames,
              confidence: summaryResult.summaryConfidence || 0.8,
              processingStatus: 'complete',
              ollamaModel: this.summarizer.model,
              metadata: summaryResult.metadata,
            };

            sendResponse({
              success: true,
              data: {
                insights,
                processingId,
                transcript: transcript, // Return transcript so UI can store it
              },
            });
          } catch (error) {
            console.error('❌ Failed to generate preview insights:', error);
            sendResponse({
              success: false,
              error: error.message,
              processingId,
            });
          }
          break;
        }

        case 'get-transcript': {
          // Return the active tab's transcript segments so the sidepanel can persist them at
          // save time even if its local videoData was replaced by a re-extraction (SPA nav).
          const { youtubeId } = message.payload || {};
          if (!youtubeId) {
            sendResponse({ success: false, error: 'Missing youtubeId' });
            break;
          }
          const transcript = await this._fetchTranscriptFromTab(youtubeId);
          sendResponse({ success: !!transcript, data: { transcript } });
          break;
        }

        case 'regenerate-ai-field': {
          // Delegate to the extracted, unit-testable method.
          try {
            const result = await this.regenerateAIField(message.payload);
            sendResponse(result);
          } catch (error) {
            console.error(`❌ Failed to regenerate ${message.payload?.field}:`, error);
            sendResponse({ success: false, error: `Regeneration failed: ${error.message}` });
          }
          break;
        }

        case 'preview-regenerate-ai-field': {
          // Candidate-only regeneration for saved previews. Never persists.
          try {
            const result = await this.previewRegenerateAIField(message.payload);
            sendResponse(result);
          } catch (error) {
            console.error(`❌ Failed to preview-regenerate ${message.payload?.field}:`, error);
            sendResponse({
              success: false,
              error: `Preview regeneration failed: ${error.message}`,
            });
          }
          break;
        }

        case 'preview-regenerate-all': {
          // Candidate-only full regeneration for saved previews. Never persists.
          try {
            const result = await this.previewRegenerateAll(message.payload);
            sendResponse(result);
          } catch (error) {
            console.error(
              `❌ Failed to preview-regenerate all for ${message.payload?.videoEntryId}:`,
              error,
            );
            sendResponse({
              success: false,
              error: `Preview regeneration failed: ${error.message}`,
            });
          }
          break;
        }

        case 'preview-regenerate-new-field': {
          // Candidate-only regeneration of one field for a NEW (unsaved) video. Never persists.
          try {
            const result = await this.previewRegenerateNewField(message.payload);
            sendResponse(result);
          } catch (error) {
            console.error(`❌ Failed to preview-regenerate ${message.payload?.field}:`, error);
            sendResponse({
              success: false,
              error: `Preview regeneration failed: ${error.message}`,
            });
          }
          break;
        }

        case 'preview-regenerate-new-all': {
          // Candidate-only full regeneration for a NEW (unsaved) video. Never persists.
          try {
            const result = await this.previewRegenerateNewAll(message.payload);
            sendResponse(result);
          } catch (error) {
            console.error('❌ Failed to preview-regenerate all for new video:', error);
            sendResponse({
              success: false,
              error: `Preview regeneration failed: ${error.message}`,
            });
          }
          break;
        }

        case 'preview-ai-edit-field': {
          // Candidate-only AI edit for saved previews. Never persists.
          try {
            const result = await this.previewAiEditField(message.payload);
            sendResponse(result);
          } catch (error) {
            console.error(`❌ Failed to preview AI-edit ${message.payload?.field}:`, error);
            sendResponse({
              success: false,
              error: `Preview AI edit failed: ${error.message}`,
            });
          }
          break;
        }

        case 'preview-study-ai-edit': {
          // Candidate-only AI edit of an UNSAVED study draft: the current markdown is
          // revised in place per the user's instruction and returned to the preview.
          // Never persists — no repository is touched; the later explicit Save persists.
          // Local try/catch (studies.update style) so failures answer with the same
          // { success: false, error } envelope the bridge expects.
          try {
            const { content, instruction } = message.payload || {};
            if (typeof content !== 'string' || !content.trim()) {
              throw new Error('Missing content/instruction for preview-study-ai-edit');
            }
            if (typeof instruction !== 'string' || !instruction.trim()) {
              throw new Error('Missing content/instruction for preview-study-ai-edit');
            }

            console.log('✨ Preview-AI-editing unsaved study draft (not persisted)');
            console.log(`📝 Instruction: ${instruction.trim()}`);

            // Same model resolution path as the preview regenerate commands.
            const selectedModel = await this.resolveModel();
            if (!selectedModel) {
              sendResponse({
                success: false,
                error:
                  'AI edit failed: no AI model configured. Set a provider profile / endpoint first.',
              });
              break;
            }
            this.summarizer.model = selectedModel;

            const prompt = [
              'Revise the study markdown below according to the instruction.',
              'Return ONLY the full revised markdown — no commentary, no preamble, no code fences.',
              '',
              '--- INSTRUCTION ---',
              instruction.trim(),
              '',
              '--- CURRENT STUDY MARKDOWN ---',
              content,
              '',
              '--- END ---',
            ].join('\n');

            const response = await this.aiClient.generate(selectedModel, prompt, {
              maxTokens: 8000,
            });
            const revised = (response.content || '').trim();
            if (!revised) {
              sendResponse({ success: false, error: 'The AI returned an empty revision.' });
              break;
            }

            sendResponse({ success: true, data: { content: revised } });
          } catch (error) {
            console.error('❌ Failed to preview-study-ai-edit:', error);
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'preview-video-ai-edit': {
          // Candidate-only AI edit of an UNSAVED video draft summary: the current summary
          // markdown is revised in place per the user's instruction and returned to the
          // preview. Never persists — no repository is touched; the later explicit Save
          // persists. Local try/catch (preview-study-ai-edit style) so failures answer with
          // the same { success: false, error } envelope the bridge expects.
          try {
            const { content, instruction } = message.payload || {};
            if (typeof content !== 'string' || !content.trim()) {
              throw new Error('Missing content/instruction for preview-video-ai-edit');
            }
            if (typeof instruction !== 'string' || !instruction.trim()) {
              throw new Error('Missing content/instruction for preview-video-ai-edit');
            }

            console.log('✨ Preview-AI-editing unsaved video summary (not persisted)');
            console.log(`📝 Instruction: ${instruction.trim()}`);

            // Same model resolution path as the preview regenerate commands.
            const selectedModel = await this.resolveModel();
            if (!selectedModel) {
              sendResponse({
                success: false,
                error:
                  'AI edit failed: no AI model configured. Set a provider profile / endpoint first.',
              });
              break;
            }
            this.summarizer.model = selectedModel;

            const prompt = [
              'Revise the video summary markdown below according to the instruction.',
              'Return ONLY the full revised markdown — no commentary, no preamble, no code fences.',
              '',
              '--- INSTRUCTION ---',
              instruction.trim(),
              '',
              '--- CURRENT SUMMARY MARKDOWN ---',
              content,
              '',
              '--- END ---',
            ].join('\n');

            const response = await this.aiClient.generate(selectedModel, prompt, {
              maxTokens: 8000,
            });
            const revised = (response.content || '').trim();
            if (!revised) {
              sendResponse({ success: false, error: 'The AI returned an empty revision.' });
              break;
            }

            sendResponse({ success: true, data: { content: revised } });
          } catch (error) {
            console.error('❌ Failed to preview-video-ai-edit:', error);
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'generate-ai-field': {
          // Generate a single AI field for an UNSAVED video (preview before save). Reuses the
          // same shared core as regenerateAIField — no separate generation logic. Does NOT persist;
          // the preview displays the result and the later Save persists it.
          const { field, feedback, videoMetadata } = message.payload;

          if (!field || !['summary', 'category', 'tags'].includes(field)) {
            throw new Error('Invalid field for generation. Must be summary, category, or tags');
          }
          if (!videoMetadata) {
            throw new Error('Missing videoMetadata for generate-ai-field');
          }

          console.log(`🎨 Generating ${field} for unsaved video (preview regenerate)`);
          console.log(`💬 User feedback: ${feedback || '(none)'}`);

          try {
            const selectedModel = await this.resolveModel();
            if (!selectedModel) {
              sendResponse({
                success: false,
                error:
                  'Generation failed: no AI model configured. Set a provider profile / endpoint first.',
              });
              break;
            }
            // For summary, set the resolved model on the Summarizer (matches the proven
            // generate-preview-insights path) so the shared RS pipeline resolves it once.
            // For category/tags we pass selectedModel to aiClient.generate, identical to the
            // working preview path.
            this.summarizer.model = selectedModel;

            // Build a source object the shared core understands: transcript/chapters for summary,
            // and the current preview summary as context for category/tags.
            const source = {
              ...videoMetadata,
              transcript: videoMetadata.transcript,
              chapters: videoMetadata.chapters,
              // Mirror the preview RS leaves at top-level too, so _generateSingleField's primary
              // route (which reads source.sections) catches them for an unsaved video. The preview
              // stores leaves under aiInsights.sections; surface them here as well.
              sections: videoMetadata.aiInsights?.sections || null,
              aiInsights: {
                summary: videoMetadata.aiInsights?.summary || '',
                // Thread the preview's RS leaves forward so pre-save regeneration can ground against
                // the full extracted context (same as post-save reads from the saved entry).
                sections: videoMetadata.aiInsights?.sections || null,
                suggestedCategoryId: videoMetadata.aiInsights?.suggestedCategoryId || null,
                suggestedCategory: videoMetadata.aiInsights?.suggestedCategory || null,
              },
            };
            console.log(
              `🔍 generate-ai-field: transcript present=${!!source.transcript}, segments=${source.transcript?.length}, model=${selectedModel}`,
            );

            // Guard against a hung generation (e.g. endpoint stall) so the preview wheel can
            // never spin forever — race the generation against the profile's configured generate
            // timeout. This uses the app's own timeout policy (long for local single-GPU stacks,
            // short for cloud), so a legitimately slow LOCAL summary is NOT false-failed.
            const genTimeoutMs = getTimeout('generate');
            const withTimeout = (promise, ms, label) =>
              Promise.race([
                promise,
                new Promise((_, reject) =>
                  setTimeout(
                    () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)),
                    ms,
                  ),
                ),
              ]);

            const { value } = await withTimeout(
              this._generateSingleField(source, { field, feedback, model: selectedModel }),
              genTimeoutMs,
              `${field} generation`,
            );
            console.log(`✅ ${field} generated for preview:`, value);
            sendResponse({ success: true, newValue: value });
          } catch (error) {
            console.error(`❌ Failed to generate ${field}:`, error);
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'generate-insights': {
          const videoId = message.payload?.videoId;
          if (!videoId) {
            throw new Error('Missing videoId for generate-insights');
          }

          const processingId = message.payload?.processingId || `manual-${videoId}-${Date.now()}`;
          const options = {
            ...(message.payload?.options || {}),
            processingId,
            trigger: message.payload?.trigger || message.source || 'manual',
            source: message.source || message.kind || 'popup',
          };

          const insights = await this.generateInsightsWithConvertedServices(videoId, options);
          sendResponse({ success: true, insights, processingId });
          break;
        }

        case 'video-detected':
          await this.handleVideoDetected(message.payload);
          sendResponse({ success: true });
          break;

        case 'update-watch-progress':
          await this.updateWatchProgress(message.payload);
          sendResponse({ success: true });
          break;

        case 'get-statistics':
          const stats = await this.getStatistics();
          sendResponse({ success: true, stats });
          break;

        case 'get-tier-status':
          const tierStatus = await this.getTierStatus();
          sendResponse({ success: true, data: tierStatus });
          break;

        case 'get-preferences': {
          try {
            const preferences = await this.getPreferences();
            sendResponse({ success: true, data: preferences, preferences });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Could not load preferences.',
            });
          }
          break;
        }

        case 'save-preferences': {
          try {
            await this.savePreferences(message.payload);
            sendResponse({ success: true });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Could not save preferences.',
            });
          }
          break;
        }

        case 'get-provider-profile': {
          sendResponse({ success: true, profile: await getActiveProfile() });
          break;
        }

        case 'save-provider-profile': {
          try {
            const payload = message.payload || {};
            const sec = validateEndpointSecurity(payload.baseUrl || '', payload.apiKey || '');
            if (!sec.ok) {
              sendResponse({ success: false, error: sec.reason });
              break;
            }
            const profile = await saveActiveProfile(payload);
            // Reachability probe (non-fatal: save stands even if unreachable)
            let reachable = false;
            try {
              reachable = await new AIClient({ profile }).isAvailable();
            } catch (_) {
              reachable = false;
            }
            const endpointLabel = profile.activeEndpointId
              ? `saved endpoint ${profile.activeEndpointId}`
              : profile.preset || 'custom';
            console.log(
              `[ProviderProfile] Saved active endpoint — preset: ${profile.preset}, ` +
                `baseUrl: ${profile.baseUrl}, reachable: ${reachable ? 'yes' : 'no'}` +
                (profile.activeEndpointId ? ` (${endpointLabel})` : ''),
            );
            sendResponse({ success: true, profile, reachable });
          } catch (error) {
            console.error('[ProviderProfile] Save failed:', error.message);
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'list-provider-models': {
          try {
            const { baseUrl, apiKey } = message.payload || {};
            if (!baseUrl) throw new Error('Base URL required');
            const sec = validateEndpointSecurity(baseUrl, apiKey || '');
            if (!sec.ok) throw new Error(sec.reason);
            // Localhost origins are granted via fixed host_permissions (FR-6).
            const client = new AIClient({
              profile: {
                preset: 'custom',
                baseUrl,
                apiKey: apiKey || '',
                model: '',
                embedModel: '',
              },
            });
            const { models } = await client.listModels();
            sendResponse({ success: true, models });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'delete-saved-endpoint': {
          try {
            const deleted = await deleteCustomEndpoint(message.payload?.id);
            console.log(
              `[ProviderProfile] Deleted saved endpoint ${message.payload?.id}: ${deleted ? 'ok' : 'not found'}`,
            );
            sendResponse({ success: true, deleted });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'settings.get': {
          try {
            const [profile, endpoints] = await Promise.all([
              getActiveProfile(),
              listSavedEndpoints(),
            ]);
            sendResponse({ success: true, data: { activeProfile: profile, endpoints } });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'settings.reset': {
          try {
            await resetProviderSettings();
            const [profile, endpoints] = await Promise.all([
              getActiveProfile(),
              listSavedEndpoints(),
            ]);
            sendResponse({ success: true, data: { activeProfile: profile, endpoints } });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'settings.saveProvider': {
          try {
            const payload = message.payload || {};
            const sec = validateEndpointSecurity(payload.baseUrl || '', payload.apiKey || '');
            if (!sec.ok) {
              sendResponse({ success: false, error: sec.reason });
              break;
            }

            const endpoint = await saveCustomEndpoint({
              id: payload.id,
              name: payload.name,
              baseUrl: payload.baseUrl,
              apiKey: payload.apiKey || '',
              model: payload.model || '',
              embedModel: payload.embedModel || '',
            });
            const profile = await saveActiveProfile({
              preset: 'custom',
              baseUrl: endpoint.baseUrl,
              apiKey: endpoint.apiKey,
              model: endpoint.model,
              embedModel: endpoint.embedModel,
              activeEndpointId: endpoint.id,
            });

            let reachable = false;
            try {
              reachable = await new AIClient({ profile }).isAvailable();
            } catch (_) {
              reachable = false;
            }

            sendResponse({ success: true, data: { reachable } });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'settings.useProvider': {
          try {
            const endpoints = await listSavedEndpoints();
            const endpoint = endpoints.find((item) => item.id === message.payload?.id);
            if (!endpoint) {
              sendResponse({ success: false, error: 'Saved provider not found.' });
              break;
            }

            const profile = await saveActiveProfile({
              preset: 'custom',
              baseUrl: endpoint.baseUrl,
              apiKey: endpoint.apiKey,
              model: endpoint.model,
              embedModel: endpoint.embedModel,
              activeEndpointId: endpoint.id,
            });
            sendResponse({ success: true, data: { profile } });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'settings.deleteProvider': {
          try {
            const deleted = await deleteCustomEndpoint(message.payload?.id);
            if (deleted) {
              const profile = await getActiveProfile();
              if (profile.activeEndpointId === message.payload?.id) {
                await saveActiveProfile({
                  preset: 'custom',
                  baseUrl: '',
                  apiKey: '',
                  model: '',
                  embedModel: '',
                  activeEndpointId: null,
                });
              }
            }
            sendResponse({ success: true, data: { deleted } });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'settings.testProvider': {
          try {
            const payload = message.payload || {};
            const sec = validateEndpointSecurity(payload.baseUrl || '', payload.apiKey || '');
            if (!sec.ok) {
              sendResponse({ success: false, error: sec.reason });
              break;
            }

            const profile = {
              preset: 'custom',
              baseUrl: payload.baseUrl,
              apiKey: payload.apiKey || '',
              model: payload.model || '',
              embedModel: payload.embedModel || '',
              activeEndpointId: null,
            };
            let reachable = false;
            try {
              reachable = await new AIClient({ profile }).isAvailable();
            } catch (_) {
              reachable = false;
            }
            sendResponse({ success: true, data: { reachable } });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'export-data':
          const exportData = await this.exportData(message.payload);
          sendResponse({ success: true, data: exportData });
          break;

        case 'import-data':
          await this.importData(message.payload);
          sendResponse({ success: true });
          break;

        case 'clear-cache':
          await this.clearCache();
          sendResponse({ success: true });
          break;

        case 'ai-status-request':
          sendResponse({
            success: true,
            data: this.aiStatusManager ? this.aiStatusManager.getSnapshot() : null,
            source: 'background',
          });
          break;

        case 'ai-status-update':
          if (this.aiStatusManager) {
            this.aiStatusManager.applySnapshot(message.data || {}, {
              broadcast: false,
              source: message.source || 'ui',
            });
          }
          sendResponse({ success: true });
          break;

        case 'delete-video':
          console.log('🗑️ Deleting video:', message.payload.videoId);
          await this._deleteVideoWithCascade(message.payload.videoId);
          sendResponse({ success: true });
          break;

        case 'video.delete': {
          // Bridge kind sent by the new video entry page
          // (src/features/video/api/video.ts deleteVideoDetail); answers with
          // the { success, data: { videoId, deleted } } envelope it expects.
          const videoId = message.payload?.videoId;
          if (!videoId) {
            sendResponse({ success: false, error: 'Missing videoId for video.delete' });
            break;
          }
          try {
            const deleted = await this._deleteVideoWithCascade(videoId);
            if (deleted) {
              sendResponse({ success: true, data: { videoId, deleted } });
            } else {
              sendResponse({ success: false, error: 'Video not found' });
            }
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'get-ollama-info':
          const ollamaInfo = await this.getOllamaInfo();
          sendResponse({ success: true, info: ollamaInfo });
          break;

        case 'test-ai-processing':
          console.log('🧪 Testing AI processing manually...');
          const testVideo = {
            id: 'test_' + Date.now(),
            title: 'Test Video',
            channelTitle: 'Test Channel',
            description: 'This is a test video for AI processing',
          };
          const testResult = await this.processVideoWithAI(testVideo, {
            processingId: `diagnostic-${Date.now()}`,
            trigger: 'diagnostic',
            source: 'background',
          });
          sendResponse({ success: true, result: testResult });
          break;

        case 'test-ai-direct': {
          // Direct inference probe against the active provider profile (spec 010)
          try {
            const result = await this.aiClient.generate(await resolveTaskModel(), 'Test prompt', {
              maxTokens: 10,
            });
            console.log('✅ Direct AI test successful:', result.content?.substring(0, 100));
            sendResponse({ success: true, result: 'Direct test worked' });
          } catch (error) {
            console.error('❌ Direct AI test failed:', error);
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'get-stats':
          console.log('🔄 Getting extension statistics...');
          const statsData = await this.getStatistics();
          sendResponse({ success: true, data: statsData });
          break;

        case 'clear-data': {
          try {
            const counts = await this.clearData({
              everything: message.payload?.everything === true,
            });
            sendResponse({ success: true, data: counts });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Could not clear data.',
            });
          }
          break;
        }

        case 'draft.write': {
          // Unsaved-draft records are session-scoped. The service worker always
          // has chrome.storage.session, so writes routed through here are visible
          // to every extension context — including side-panel builds that lack
          // direct session access and would otherwise write to a different area.
          try {
            const { scope, key, value } = message.payload || {};
            if (!scope || !key || value === undefined) {
              throw new Error('Missing scope/key/value for draft.write');
            }
            await chrome.storage.session.set({ [`${scope}:${key}`]: value });
            sendResponse({ success: true });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Could not write the draft.',
            });
          }
          break;
        }

        case 'draft.read': {
          try {
            const { scope, key } = message.payload || {};
            if (!scope || !key) {
              throw new Error('Missing scope/key for draft.read');
            }
            const fullKey = `${scope}:${key}`;
            const result = await chrome.storage.session.get(fullKey);
            sendResponse({ success: true, data: { value: result[fullKey] ?? null } });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Could not read the draft.',
            });
          }
          break;
        }

        case 'refresh-connections': {
          console.log('🔄 Refreshing all connections...');
          try {
            const result = await this._refreshAllConnections();
            sendResponse({ success: true, data: result, ...result });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Could not refresh connections.',
            });
          }
          break;
        }

        case 'get-connections-status': {
          const stats = await this.knowledgeConnectionRepo.getStats();
          const preferences = await this.getPreferences();
          sendResponse({
            success: true,
            totalConnections: stats.total,
            connectedVideos: stats.connectedVideos,
            aiDiscovery: preferences.aiDiscovery !== false, // default true
          });
          break;
        }

        case 'execute-chat':
          // Handle chat execution via PipelineOrchestrator
          if (!this.pipelineOrchestrator) {
            throw new Error('PipelineOrchestrator not initialized');
          }

          const { message: userMessage, context } = message.payload;

          // Execute chat with streaming callback
          const chatResult = await this.pipelineOrchestrator.executeChat(
            userMessage,
            context,
            (chunk) => {
              // Stream chunk back to sidepanel
              chrome.runtime
                .sendMessage({
                  kind: 'chat-stream-chunk',
                  payload: { chunk },
                })
                .catch(() => {}); // Ignore if sidepanel closed
            },
          );

          // `result` keeps the legacy sidepanel consumer working; `data.result`
          // is the envelope the extension bridge reads. Additive, both in sync.
          sendResponse({ success: true, result: chatResult, data: { result: chatResult } });
          break;

        case 'execute-agent-command': {
          console.log('[background] execute-agent-command received:', message.payload?.command);
          // Handle agent command via PipelineOrchestrator
          if (!this.pipelineOrchestrator) {
            throw new Error('PipelineOrchestrator not initialized');
          }

          // Braced case: `context` is also declared by execute-chat in this
          // switch block, so this case needs its own scope.
          const { command, context } = message.payload;
          // Optional user directive (study preview Regenerate, design/018):
          // trimmed; absent/blank stays null so the pipeline params are
          // untouched for legacy callers.
          const rawInstructions = message.payload?.instructions;
          const instructions =
            typeof rawInstructions === 'string' && rawInstructions.trim() !== ''
              ? rawInstructions.trim()
              : null;

          // Execute agent command with progress callback. `context` carries the
          // thin refs from the chat context box; the orchestrator resolves them
          // server-side (design/018 phase 3). `instructions` is the optional
          // user directive that steers the analysis synthesis. Legacy callers
          // that send neither are unaffected.
          const agentResult = await this.pipelineOrchestrator.executeAgent(command, (progress) => {
            // Send progress update back to sidepanel. All original pipeline
            // fields are kept; `message`/`progress` are added for the extension
            // bridge (src/shared/bridge/extension.ts), which reads only those.
            chrome.runtime
              .sendMessage({
                kind: 'agent-progress',
                payload: {
                  ...progress,
                  message: progress?.currentStage?.label ?? progress?.message ?? 'Working',
                  progress:
                    typeof progress?.progress === 'number'
                      ? progress.progress
                      : progress?.currentStage?.index != null && progress?.allStages?.length
                        ? Math.round(((progress.currentStage.index + 1) / progress.allStages.length) * 100)
                        : undefined,
                },
              })
              .catch(() => {}); // Ignore if sidepanel closed
          }, context, instructions);

          // `result` keeps the legacy sidepanel consumer working; `data.result`
          // is the envelope the extension bridge reads. Additive, both in sync.
          sendResponse({ success: true, result: agentResult, data: { result: agentResult } });
          break;
        }

        case 'save-study':
          console.log('[background] save-study received:', message.payload?.title);
          // Handle saving study (e.g. from Agent Mode result)
          if (!this.pipelineOrchestrator) {
            throw new Error('PipelineOrchestrator not initialized');
          }

          // Convert videoEntryId UUIDs → YouTube IDs for study independence (D7).
          // Accept both forms: entry UUIDs resolve via findById; a raw youtubeId
          // (e.g. from a chat source card) is kept as-is via findByYoutubeId.
          const payload = { ...message.payload };
          if (payload.sourceVideoIds && payload.sourceVideoIds.length > 0) {
            const youtubeIds = [];
            for (const sourceId of payload.sourceVideoIds) {
              const video =
                (await this.pipelineOrchestrator.videoEntryRepo.findById(sourceId)) ??
                (await this.pipelineOrchestrator.videoEntryRepo.findByYoutubeId(sourceId));
              if (video?.youtubeId) {
                youtubeIds.push(video.youtubeId);
              } else {
                console.warn(
                  `[save-study] source id ${sourceId} not found — skipping`,
                );
              }
            }
            payload.sourceVideoIds = youtubeIds;
          }

          const studyResult = await this.pipelineOrchestrator.saveStudy(payload);
          // Keep the legacy top-level fields; add the `data` envelope the extension
          // bridge reads, and an `error` field on failure (the bridge surfaces it).
          sendResponse({
            ...studyResult,
            ...(studyResult.success ? {} : { error: studyResult.message }),
            data: { studyId: studyResult.studyId, message: studyResult.message },
          });
          break;

        case 'check-ollama-status': {
          // Universal health check: probe the ACTIVE provider profile (spec 010).
          // Works for any endpoint, not just Ollama.
          try {
            const reachable = await this.aiClient.isAvailable();
            sendResponse({
              success: true,
              connected: reachable,
              status: {
                ollama: { connected: reachable },
                summary: { state: reachable ? 'idle' : 'offline' },
              },
            });
          } catch (probeError) {
            sendResponse({ success: true, connected: false, status: null });
          }
          break;
        }

        case 'extraction-priority-1-complete':
        case 'extraction-priority-2-complete':
        case 'extraction-priority-3-complete':
          // These are informational messages from content script
          // No action needed, just acknowledge
          sendResponse({ success: true });
          break;

        case 'check-video-saved':
          const { videoId } = message.payload;
          if (!videoId) {
            sendResponse({ success: false, error: 'Missing videoId' });
            return;
          }

          try {
            const existingEntry = await this.videoRepo.findByYoutubeId(videoId);
            sendResponse({
              success: true,
              data: {
                saved: !!existingEntry,
                entryId: existingEntry ? existingEntry.videoEntryId : null,
              },
            });
          } catch (error) {
            console.error('Error checking video saved status:', error);
            sendResponse({ success: false, error: error.message });
          }
          break;

        default:
          console.log('Unknown message kind:', message.kind);
          sendResponse({ error: 'Unknown message kind' });
      }
    } catch (error) {
      console.error('❌ Error handling message:', error);
      sendResponse({ error: error.message });
    }
  }

  setupContextMenus() {
    try {
      // Check if contextMenus API is available
      if (chrome.contextMenus) {
        // Remove existing menus first to prevent duplicates
        chrome.contextMenus.removeAll(() => {
          chrome.contextMenus.create({
            id: 'save-youtube-video',
            title: 'Save to Collections',
            contexts: ['page'],
            documentUrlPatterns: ['*://www.youtube.com/watch*'],
          });
        });

        chrome.contextMenus.onClicked.addListener((info, tab) => {
          if (info.menuItemId === 'save-youtube-video') {
            // Open popup or handle saving
            chrome.action.openPopup();
          }
        });

        console.log('✅ Context menus set up successfully');
      } else {
        console.log('⚠️ contextMenus API not available - skipping context menu setup');
      }
    } catch (error) {
      console.error('❌ Error setting up context menus:', error);
    }
  }

  async saveVideo(data) {
    saveLogger.group('📊 Save Video Workflow');
    saveLogger.info('�', `Saving video: ${data.metadata?.title || data.video?.title || 'Unknown'}`);
    saveLogger.debug('📊', 'Raw save data received', data);

    try {
      // Wait for repositories to initialize if still in progress
      if (this.repositoryInitPromise) {
        saveLogger.info('⏳', 'Waiting for repository initialization...');
        try {
          await Promise.race([
            this.repositoryInitPromise,
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error('Repository init timeout')), 5000),
            ),
          ]);
          saveLogger.success('Repositories initialized');
        } catch (error) {
          saveLogger.warn('⚠️', 'Repository init timeout, attempting save anyway');
        }
      }

      // Check repository availability
      if (!this.videoRepo) {
        saveLogger.error('❌', 'VideoEntryRepository not initialized');
        throw new Error('VideoEntryRepository not available - cannot save video');
      }

      // 1. Validate input data
      saveLogger.info('🔍', 'Validating input data...');
      const inputValidation = saveValidator.validateInput(data);
      if (!inputValidation.valid) {
        saveLogger.error('❌', 'Input validation failed', inputValidation.errors);
        console.error('🔍 VALIDATION ERRORS:', inputValidation.errors);
        return { success: false, errors: inputValidation.errors };
      }
      saveLogger.success('Input validation passed');

      // 2. Transform to repository format
      saveLogger.info('🔄', 'Transforming data to v3 schema...');
      let transformed;
      try {
        transformed = saveTransformer.transform(data);
        saveLogger.debug('📊', 'Transformed data', transformed);
      } catch (error) {
        saveLogger.error('❌', 'Transformation failed', error.message);
        return { success: false, errors: [error.message] };
      }

      // 3. Validate transformation
      saveLogger.info('🔍', 'Validating transformed data...');
      const transformValidation = saveValidator.validateTransformation(transformed);
      if (!transformValidation.valid) {
        saveLogger.error('❌', 'Transformation validation failed', transformValidation.errors);
        return { success: false, errors: transformValidation.errors };
      }
      saveLogger.success('Transformation validation passed');

      // 4. Check for duplicates
      saveLogger.info('🔍', 'Checking for duplicate video...');
      const existingEntry = await this.videoRepo.findByYoutubeId(transformed.youtubeId);
      if (existingEntry) {
        saveLogger.warn('⚠️', `Duplicate video found: ${existingEntry.title}`);
        // For now, we'll update the existing entry
        // TODO: In future, prompt user for update vs cancel
        saveLogger.info('🔄', 'Updating existing entry instead of creating new one');
        transformed.videoEntryId = existingEntry.videoEntryId;
      }

      // 4b. Sections safety net: the save payload can carry a summary but no RS
      // leaves (sections null/empty) while a transcript exists — the new Svelte
      // save flow drops them. Re-derive the leaves once via the full pipeline so
      // L2 embeddings and leaf-replay regen still have their substrate. The safety
      // net itself never fails the save: warn and continue with existing sections.
      if (
        transformed.aiInsights?.summary &&
        (!Array.isArray(transformed.aiInsights.sections) ||
          transformed.aiInsights.sections.length === 0) &&
        Array.isArray(transformed.transcript) &&
        transformed.transcript.length > 0
      ) {
        try {
          console.log(
            '🛟 Save: summary present but no RS sections — re-deriving leaves via the full pipeline (safety net)',
          );
          const summaryResult = await this.summarizer.generateSummary(
            {
              youtubeId: transformed.youtubeId,
              title: transformed.title,
              channelTitle: transformed.channelTitle,
              transcript: transformed.transcript,
              chapters: transformed.chapters,
            },
            {},
          );
          if (Array.isArray(summaryResult?.sections) && summaryResult.sections.length > 0) {
            transformed.aiInsights.sections = summaryResult.sections;
            console.log(
              `🛟 Save: safety net re-derived ${summaryResult.sections.length} RS sections`,
            );
          } else {
            console.warn(
              '⚠️ Save: sections safety net returned no sections — continuing with existing sections',
            );
          }
        } catch (safetyNetError) {
          console.warn(
            `⚠️ Save: sections safety net failed (${safetyNetError.message}) — continuing with existing sections`,
          );
        }
      }

      // 5. Generate embeddings BEFORE create (Fix C: atomic save with embeddings).
      // If embedding generation fails, the save fails — the user sees the error and can retry.
      // This prevents orphaned entries without embeddings if the process dies mid-save.
      let embeddingData = null;
      if (transformed.aiInsights?.summary) {
        try {
          const summary = transformed.aiInsights.summary;
          const sections = transformed.aiInsights.sections || [];

          // Persist the raw RS leaves UNCONDITIONALLY (decoupled from embeddings).
          // Regeneration replays Step 3 from these leaves; it needs them even when
          // embeddings fail. They are persisted as part of the atomic create() below.
          console.log(`✅ Raw RS leaves saved (${sections.length}, regen source)`);

          // Generate L1 summary embedding
          const summaryEmbedding = await EmbeddingService.generateEmbedding(summary);
          // generateEmbedding returns null on failure (its contract) and records the
          // underlying cause on EmbeddingService.lastError — surface THAT cause here
          // instead of the downstream normalize(null) 'must be array' message.
          if (!summaryEmbedding) {
            throw new Error(
              `Embedding generation failed: ${EmbeddingService.lastError?.message || 'unknown cause'}`,
            );
          }
          const normalizedSummaryEmbedding = EmbeddingService.normalize(summaryEmbedding);
          const summaryHash = EmbeddingService.hashText(summary);
          console.log(
            `✅ L1 summary embedding generated (${normalizedSummaryEmbedding.length} dims)`,
          );

          // Generate L2 section embeddings (includes contentHash per section)
          const sectionEmbeddings =
            sections.length > 0 ? await EmbeddingService.generateSectionEmbeddings(sections) : [];

          // Attach embeddings to sections
          const sectionsWithEmbeddings = sections.map((section, i) => ({
            ...section,
            embedding: sectionEmbeddings[i] || undefined,
            embeddingModel: sectionEmbeddings[i] ? EmbeddingService.resolvedModel : undefined,
            embeddingDim: sectionEmbeddings[i] ? sectionEmbeddings[i].length : undefined,
            contentHash: sectionEmbeddings[i] ? EmbeddingService.hashText(section.text) : undefined,
          }));

          embeddingData = {
            embedding: normalizedSummaryEmbedding,
            embeddingModel: EmbeddingService.resolvedModel,
            embeddingDim: normalizedSummaryEmbedding.length,
            contentHash: summaryHash,
            sections: sectionsWithEmbeddings,
          };
          console.log(`✅ L1 + L2 embeddings generated (${sectionEmbeddings.length} sections)`);
        } catch (embeddingError) {
          console.error('❌ Error generating embeddings:', embeddingError);
          saveLogger.error('❌', 'Embedding generation failed', embeddingError.message);
          // The null-check above already carries the real cause with the prefix —
          // rethrow as-is so the save error doesn't double-prefix it.
          if (embeddingError.message.startsWith('Embedding generation failed:')) {
            throw embeddingError;
          }
          throw new Error(`Embedding generation failed: ${embeddingError.message}`);
        }
      }

      // 6. Save using repository with embeddings (atomic — entry has embeddings from the start)
      saveLogger.info('💾', 'Saving to database via repository...');
      const entryInput = embeddingData ? { ...transformed, ...embeddingData } : transformed;
      const entry = await this.videoRepo.create(entryInput);
      saveLogger.debug('📊', 'Saved entry', entry);

      // 7. Connection discovery (if enabled)
      const preferences = await this.getPreferences();
      const aiDiscoveryEnabled = preferences.aiDiscovery !== false; // default true

      if (aiDiscoveryEnabled) {
        saveLogger.info('🔗', 'Running connection discovery...');
        // Fire-and-forget: don't block save response
        this._runConnectionsDiscovery(entry.videoEntryId);
      }

      // 8. Validate post-save
      saveLogger.info('🔍', 'Validating saved entry...');
      const saveValidation = saveValidator.validatePostSave(entry);
      if (!saveValidation.valid) {
        saveLogger.warn('⚠️', 'Post-save validation found issues', saveValidation.issues);
        // Log issues but don't fail - entry is already saved
      } else {
        saveLogger.success('Post-save validation passed');
      }

      saveLogger.success(`Video saved successfully: ${entry.title}`, {
        videoEntryId: entry.videoEntryId,
      });
      saveLogger.groupEnd();

      // No silent post-save AI re-run. The preview already produced (or failed to produce) the
      // summary; the user sees it before saving and can use the regenerate button. The only AI
      // re-triggers are the explicit regenerate / library-analyze actions, which surface failures.

      return { success: true, entry };
    } catch (error) {
      saveLogger.error('❌', 'Save workflow failed', error.message);
      saveLogger.groupEnd();
      return { success: false, errors: [error.message] };
    }
  }

  /**
   * Run connection discovery for a video and persist results to knowledgeConnections store.
   * Fire-and-forget: doesn't block the save response.
   * @param {string} videoId - The videoEntryId to discover connections for
   */
  async _runConnectionsDiscovery(videoId) {
    try {
      const sourceVideo = await this.videoRepo.findById(videoId);
      if (!sourceVideo) return;

      const candidates = (await this.videoRepo.getAll()).filter((v) => v.videoEntryId !== videoId);

      // Invalidate old connections (including concept_bridge)
      await this.knowledgeConnectionRepo.deleteConnectionsForVideo(videoId);

      // Run discovery
      const result = await this.connectionDiscovery.discoverConnections({
        sourceVideoId: videoId,
        maxSuggestions: 10,
        minConfidence: 0.5,
      });

      // Persist
      for (const suggestion of result.suggestions) {
        const connectionData = {
          sourceVideoId: videoId,
          targetVideoId: suggestion.targetVideoId,
          connectionType: suggestion.connectionType,
          similarityScore: suggestion.confidence,
          matchingStrategy: suggestion.metadata?.discoveryStrategy || 'unknown',
          relationship: {
            strength: suggestion.strength,
            direction: 'bidirectional',
            topicOverlap: suggestion.metadata?.commonThemes || [],
          },
          analysis: {
            confidence: suggestion.confidence,
            reasoning: suggestion.rationale,
          },
        };

        // Pass through concept_bridge fields
        if (suggestion.connectionType === 'concept_bridge') {
          connectionData.sourceSectionTitle = suggestion.sourceSectionTitle;
          connectionData.targetSectionTitle = suggestion.targetSectionTitle;
          connectionData.sourceSegStart = suggestion.sourceSegStart;
          connectionData.targetSegStart = suggestion.targetSegStart;
          connectionData.metadata = suggestion.metadata;
        }

        // Pass through section evidence (for enriched connections)
        if (suggestion.sectionEvidence && suggestion.sectionEvidence.length > 0) {
          connectionData.sectionEvidence = suggestion.sectionEvidence;
        }

        await this.knowledgeConnectionRepo.create(connectionData);
      }

      console.log(`🔗 Persisted ${result.suggestions.length} connections for ${videoId}`);
    } catch (error) {
      console.error('❌ Connection discovery failed:', error);
      // Non-fatal: entry is already saved, discovery can be retried later
    }
  }

  /**
   * Refresh connections for all videos in the library.
   * Re-runs discovery for each video (useful after model swap or bug fixes).
   * @returns {Promise<{videosProcessed: number, totalConnections: number}>}
   */
  async _refreshAllConnections() {
    const videos = await this.videoRepo.getAll();
    let totalConnections = 0;

    for (const video of videos) {
      try {
        await this._runConnectionsDiscovery(video.videoEntryId);
      } catch (error) {
        console.warn(`⚠️ Failed to discover connections for ${video.videoEntryId}:`, error.message);
      }
    }

    // Get final count
    const stats = await this.knowledgeConnectionRepo.getStats();
    return {
      videosProcessed: videos.length,
      totalConnections: stats.total,
    };
  }

  // OLD DATABASE HELPER METHODS REMOVED
  // Removed: getAllFromStore(), getFromStore(), putInStore()
  // All data access now through repositories

  async toStudySummary(study) {
    const summary = toStudySummary(study);
    const sourceVideoIds = summary.sourceVideoIds;

    if (sourceVideoIds.length === 0 || !this.videoRepo) {
      return { ...summary, sources: [] };
    }

    const videos = await Promise.all(
      sourceVideoIds.map((id) => this.videoRepo.findByYoutubeId(id).catch(() => null)),
    );
    const sources = videos.filter(Boolean).map((video) => ({
      youtubeId: video.youtubeId,
      title: video.title ?? null,
      thumbnailUrl: video.thumbnailUrl ?? null,
      channelName: video.channelTitle ?? video.channelName ?? null,
      durationSeconds: video.durationSeconds ?? null,
      watchStatus: video.watchStatus ?? 'unknown',
      collectionIds: Array.isArray(video.collections) ? video.collections : [],
    }));

    return { ...summary, sources, sourceCount: sources.length || sourceVideoIds.length };
  }

  async getVideos(collectionId = null) {
    try {
      // ALWAYS use repository - no fallback to direct DB access
      if (!this.videoRepo) {
        // Wait for repositories to finish initializing (with timeout)
        if (this.repositoryInitPromise) {
          try {
            await Promise.race([
              this.repositoryInitPromise,
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Repository init timeout')), 5000),
              ),
            ]);
          } catch (error) {
            console.error('❌ Repository initialization failed:', error);
            throw new Error('VideoEntryRepository not initialized. Please reload the extension.');
          }
        }

        if (!this.videoRepo) {
          throw new Error(
            'VideoEntryRepository not initialized. Please wait for extension to fully load.',
          );
        }
      }

      console.log('📹 Getting videos using VideoEntryRepository...');

      // Use repository ONLY - it handles enrichment internally
      let videos = await this.videoRepo.getAll();

      // Filter by collection if specified (v3 schema uses collections array)
      if (collectionId) {
        videos = videos.filter(
          (video) => video.collections && video.collections.includes(collectionId),
        );
        console.log(`✅ Filtered to ${videos.length} videos in collection ${collectionId}`);
      } else {
        console.log(`✅ Loaded ${videos.length} total videos from repository`);
      }

      return videos;
    } catch (error) {
      console.error('Error getting videos:', error);
      throw error; // Don't silently return empty array - force caller to handle error
    }
  }

  /**
   * Helper to save AI insights to video entry
   * @private
   */
  async _saveInsightsToVideo(videoId, insights) {
    if (!this.videoRepo || !videoId) {
      console.warn('⚠️ Cannot save insights: missing repo or videoId');
      return;
    }

    try {
      await this.videoRepo.update(videoId, {
        aiInsights: {
          summary: insights.summary,
          summaryGeneratedAt: insights.generatedAt,
          ollamaModel: insights.model,
          processingStatus: 'complete',
          lastProcessed: new Date().toISOString(),
        },
      });
      console.log('✨ AI insights saved for video:', videoId);
    } catch (err) {
      console.warn(
        '⚠️ Could not update video entry with insights (might be a test video):',
        err.message,
      );
    }
  }

  async processVideoWithAI(videoEntry, context = {}) {
    const videoId = videoEntry?.videoEntryId || videoEntry?.id;
    const processingId = context.processingId || `video-${videoId || Date.now()}`;
    const triggerSource = context.trigger || 'manual';
    const startTime = Date.now();

    this.activeProcessing.set(processingId, { videoEntryId: videoId });

    try {
      console.log('🤖 Processing video with AI...');

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 5,
        stage: 'initializing',
        videoEntryId: videoId,
        title: videoEntry?.title,
        metadata: { trigger: triggerSource },
      });

      // Check AI endpoint availability and get available models
      const availableModels = await this.getOllamaModels();
      if (!availableModels) {
        console.log('⚠️ AI endpoint not available, skipping AI insights');
        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'offline',
          progress: 0,
          currentTask: 'connectOllama',
          message: 'AI offline. Start your AI endpoint to resume analysis.',
        });
        return null;
      }

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 20,
        currentTask: 'selectModel',
        message: `Selecting optimal model from ${availableModels.length} options.`,
      });

      console.log('🎯 Available AI models:', availableModels.map((m) => m.name).join(', '));

      // Select model from the active provider profile (spec 010: one
      // user-configured workhorse, no hardcoded Qwen/Lexi/Gemma names).
      const selectedModel = await resolveTaskModel();
      console.log('✨ Selected model:', selectedModel);
      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 30,
        currentTask: 'preparePrompt',
        message: `Preparing AI prompt for ${selectedModel}.`,
      });

      // Continue with AI processing

      // Build a transcript-only summary via the shared Summarizer (never title-only).
      // generateSummary throws (no summary) when there is no transcript — we surface that to
      // the user instead of synthesizing a hallucinated summary from title/channel.
      let insights;
      try {
        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'processing',
          progress: 45,
          currentTask: 'requestAnalysis',
          message: `Generating transcript summary from ${this.summarizer.model}.`,
        });

        const summaryResult = await this.summarizer.generateSummary(
          {
            ...videoEntry,
            transcript: videoEntry.transcript,
            chapters: videoEntry.chapters,
          },
          { feedback: context.feedback },
        );

        insights = {
          videoId: videoId,
          summary: summaryResult.summary,
          summaryConfidence: summaryResult.summaryConfidence,
          generatedAt: new Date().toISOString(),
          model: this.summarizer.model,
          modelInfo: availableModels.find((m) => m.name === this.summarizer.model),
          // 014: persist the faithful RS leaves so post-save regen replays Step 3 from them
          // (not the lossy SemanticChunker char-cut). Normalize to the shape assemble() reads
          // (chapterTitle) while keeping the artifact fields (title/text) intact. generateSummary
          // ALWAYS returns sections when it returns a summary, so this is never empty by content.
          sections: Array.isArray(summaryResult.sections)
            ? summaryResult.sections.map((s) => ({
                chapterTitle: s.chapterTitle ?? s.title ?? null,
                chapterIndex: s.chapterIndex ?? null,
                title: s.title ?? s.chapterTitle ?? null,
                text: s.text ?? '',
                entities: s.entities ?? [],
                keyPoints: s.keyPoints ?? [],
                segStart: s.segStart,
                segEnd: s.segEnd,
              }))
            : [],
        };
      } catch (summaryError) {
        const msg = `Summarization failed: ${summaryError.message}`;
        console.error('❌', msg);
        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'error',
          progress: 0,
          error: { message: summaryError.message },
          currentTask: 'summarize',
          message: msg,
        });
        // Do NOT overwrite an existing summary. The user can regenerate (which re-runs this path).
        return null;
      }

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 85,
        currentTask: 'storeResults',
        message: 'Storing AI insights...',
      });

      await this._saveInsightsToVideo(videoId, insights);
      console.log('✨ AI insights saved for:', videoEntry.title);
      console.log('📊 Summary preview:', insights.summary?.substring(0, 150) + '...');

      // Generate multi-level embeddings after summary is saved
      try {
        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'processing',
          progress: 90,
          currentTask: 'generateEmbeddings',
          message: 'Generating semantic embeddings...',
        });

        // Persist the raw RS leaves UNCONDITIONALLY (decoupled from embeddings) — same rationale
        // as the save path: regen needs these leaves even if the embedding call below fails.
        // Must go through update() (top-level entry.sections); updateAIInsights drops sections.
        const sections = insights.sections || [];
        await this.videoRepo.update(videoEntry.videoEntryId, {
          sections: sections.map((s) => ({
            ...s,
            embedding: undefined,
          })),
        });

        // One embedding pass over sections only (no summary per D0, no chunks per D0.1)
        const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(sections);

        // Attach embeddings + persist in a single update
        const sectionsWithEmbeddings = sections.map((section, i) => ({
          ...section,
          embedding: sectionEmbeddings[i],
        }));
        await this.videoRepo.update(videoEntry.videoEntryId, {
          sections: sectionsWithEmbeddings,
        });
        console.log(`✅ ${sectionEmbeddings.length} section embeddings saved`);
      } catch (embeddingError) {
        console.error('❌ Error generating embeddings:', embeddingError);
        // Don't fail the entire process for embedding errors
      }

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'complete',
        progress: 100,
        completedAt: Date.now(),
        results: {
          aiInsights: this.formatInsightsForManager(insights),
        },
        metadata: {
          trigger: triggerSource,
          durationMs: Date.now() - startTime,
          model: selectedModel,
        },
        message: 'AI analysis complete.',
      });

      // Save insights directly to video entry
      await this._saveInsightsToVideo(videoId, insights);

      return insights;
    } catch (error) {
      console.error('❌ Error processing AI insights:', error);
      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'error',
        progress: 0,
        error: { message: error.message },
        message: `AI processing failed: ${error.message}`,
      });
      throw error;
    } finally {
      this.activeProcessing.delete(processingId);
    }
  }

  formatInsightsForManager(insights) {
    if (!insights) return null;

    const formatted = {
      directionalSummaries: {},
      confidence: insights.confidence ?? 0.75,
      lastProcessed: insights.generatedAt || new Date().toISOString(),
      ollamaModel: insights.model || null,
    };

    if (insights.summary) {
      formatted.directionalSummaries.overview = insights.summary;
    }

    if (Array.isArray(insights.keyTakeaways) && insights.keyTakeaways.length > 0) {
      formatted.directionalSummaries.takeaways = insights.keyTakeaways.join('\n');
    }

    if (Array.isArray(insights.tags) && insights.tags.length > 0) {
      formatted.tags = insights.tags;
    }

    if (insights.model) {
      formatted.model = insights.model;
    }

    return formatted;
  }

  getTierLabel(tier) {
    switch (tier) {
      case 3:
        return 'Tier 3 - Conversational AI';
      case 2:
        return 'Tier 2 - AI Enhanced';
      default:
        return 'Tier 1 - Basic Features';
    }
  }

  async generateInsightsWithConvertedServices(videoId, options = {}) {
    // Simplified version - will be enhanced later with converted services
    const videoEntry = await this.getFromStore('videos', videoId);
    if (!videoEntry) {
      throw new Error(`Video ${videoId} not found`);
    }

    const processingId = options.processingId || `manual-${videoId}-${Date.now()}`;

    this.aiStatusManager?.handleProcessingUpdate({
      processingId,
      status: 'queued',
      progress: 0,
      videoEntryId: videoEntry.id,
      title: videoEntry.title,
      currentTask: 'queue',
      message: 'Preparing AI analysis request...',
    });

    return await this.processVideoWithAI(videoEntry, {
      processingId,
      trigger: options.trigger || options.source || 'manual',
      source: options.source || 'background',
    });
  }

  async searchVideos(query, filters = {}) {
    try {
      console.log('� Searching videos...');

      const allVideos = await this.getAllFromStore('videoEntries');

      if (!query) return allVideos;

      const queryLower = query.toLowerCase();
      const results = allVideos.filter(
        (video) =>
          video.title.toLowerCase().includes(queryLower) ||
          video.channelTitle.toLowerCase().includes(queryLower) ||
          video.tags.some((tag) => tag.toLowerCase().includes(queryLower)),
      );

      console.log(`📊 Found ${results.length} matching videos`);
      return results;
    } catch (error) {
      console.error('❌ Error searching videos:', error);
      throw error;
    }
  }

  async getCollections() {
    try {
      // ALWAYS use repository - no fallback to direct DB access
      if (!this.collectionRepo) {
        // Wait for repositories to finish initializing (with timeout)
        if (this.repositoryInitPromise) {
          console.log('⏳ Waiting for repository initialization...');
          try {
            await Promise.race([
              this.repositoryInitPromise,
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Repository init timeout')), 5000),
              ),
            ]);
            console.log('✅ Repository initialization complete');
          } catch (error) {
            console.error('❌ Repository initialization failed:', error);
            throw new Error('CollectionRepository not initialized. Please reload the extension.');
          }
        }

        if (!this.collectionRepo) {
          throw new Error(
            'CollectionRepository not initialized. Please wait for extension to fully load.',
          );
        }
      }

      console.log('📁 Getting collections using CollectionRepository...');

      // Use repository ONLY - it handles all logic internally
      let collections = await this.collectionRepo.getAll();

      // Ensure default collections exist
      if (collections.length === 0) {
        console.log('📦 Creating default collections...');
        await this.collectionRepo.ensureDefaultCollections();
        collections = await this.collectionRepo.getAll();
      }

      console.log(`✅ Loaded ${collections.length} collections from repository`);
      return collections;
    } catch (error) {
      console.error('❌ Error getting collections:', error);
      throw error; // Don't silently return empty array - force caller to handle error
    }
  }

  async createCollection(data) {
    try {
      // ALWAYS use repository - no fallback
      if (!this.collectionRepo) {
        throw new Error('CollectionRepository not initialized');
      }

      console.log('➕ Creating collection using CollectionRepository...');
      const collection = await this.collectionRepo.create({
        name: data.name,
        description: data.description || '',
        color: data.color || '#3B82F6',
      });
      console.log('✅ Collection created:', collection.name);
      return collection;
    } catch (error) {
      console.error('❌ Error creating collection:', error);
      throw error;
    }
  }

  async handleVideoDetected(videoData) {
    try {
      console.log('📺 Video detected:', videoData?.youtubeId || videoData?.title);
      // T025/F1: Forward SPA-navigation video changes to the side panel so it
      // re-extracts the new video. Chrome.tabs.onUpdated does NOT fire for
      // YouTube's in-page watch-page navigations, so this is the only reliable
      // signal that the displayed video changed.
      chrome.runtime
        .sendMessage({
          kind: 'video-detected',
          payload: { videoId: videoData?.youtubeId, extractionMethod: videoData?.extractionMethod },
        })
        .catch(() => {}); // Ignore if sidepanel closed
    } catch (error) {
      console.error('❌ Error handling video detection:', error);
    }
  }

  async updateWatchProgress(progressData) {
    try {
      const video = await this.videoRepo.findByYoutubeId(progressData.videoId);
      if (video) {
        await this.videoRepo.update(video.videoEntryId, {
          watchPercent: progressData.progress,
          watchStatus:
            progressData.progress < 20
              ? 'unwatched'
              : progressData.progress < 90
                ? 'in-progress'
                : 'watched',
          lastWatchedAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('❌ Watch progress update failed:', error.message);
    }
  }

  async getStatistics() {
    try {
      const videos = await this.videoRepo.getAll();
      const collections = await this.collectionRepo.getAll();
      const insights = videos.filter(
        (v) => v.aiInsights?.summary && v.aiInsights.summary.trim().length > 0,
      );

      // Get real connection count from store
      const connectionStats = await this.knowledgeConnectionRepo.getStats();
      const totalConnections = connectionStats.total || 0;

      return {
        videos: videos.length,
        collections: collections.length,
        insights: insights.length,
        connections: totalConnections,
      };
    } catch (error) {
      console.error('Error getting statistics:', error);
      throw error;
    }
  }

  async getTierStatus() {
    try {
      // Silent: EndpointHealthMonitor owns the visible status during bootstrap.
      const models = await this.getOllamaModels({ silent: true });
      const availableModels = Array.isArray(models)
        ? models.map((model) => model.name || model)
        : [];

      let currentTier = 1;
      let ollamaAvailable = false;

      if (Array.isArray(models)) {
        currentTier = 2;
        if (availableModels.length > 0) {
          currentTier = 3;
          ollamaAvailable = true;
        }
      }

      const tierLabel = this.getTierLabel(currentTier);
      this.aiStatusManager?.updateTierStatus({
        currentTier,
        tierLabel,
        ollamaAvailable,
      });

      return {
        currentTier,
        ollamaAvailable,
        availableModels,
      };
    } catch (error) {
      console.error('Error getting tier status:', error);
      this.aiStatusManager?.updateTierStatus({
        currentTier: 1,
        tierLabel: this.getTierLabel(1),
        ollamaAvailable: false,
      });
      return {
        currentTier: 1,
        ollamaAvailable: false,
        availableModels: [],
      };
    }
  }

  async getPreferences() {
    try {
      // Use repository to access database
      const db = await this.videoRepo.getDatabase();
      let preferences = await db.get('preferences', 'default');
      if (!preferences) {
        // Create default preferences
        preferences = {
          id: 'default',
          defaultDirection: 'technical',
          insightDepth: 'standard',
          defaultCollection: 'watch-later',
          connectionSensitivity: 'balanced',
          aiDiscovery: true,
          // Concurrency settings (spec 017 Task 0)
          isLocal: true,
          maxConcurrentLLM: 1,
          maxConcurrentEmbed: 0,
          healthCheckTimeout: 5000,
          createdAt: new Date().toISOString(),
        };
        await db.put('preferences', preferences);
      }
      return preferences;
    } catch (error) {
      console.error('Error getting preferences:', error);
      return {};
    }
  }

  async savePreferences(newPreferences) {
    try {
      const existing = await this.getPreferences();
      const updated = {
        ...existing,
        ...newPreferences,
        updatedAt: new Date().toISOString(),
      };
      const db = await this.videoRepo.getDatabase();
      await db.put('preferences', updated);
      console.log('✅ Preferences saved');
    } catch (error) {
      console.error('Error saving preferences:', error);
      throw error;
    }
  }

  async _clearStore(db, storeName) {
    // Defensive: the store may have disappeared since the names snapshot.
    if (!db.objectStoreNames.contains(storeName)) return;

    const transaction = db.transaction(storeName, 'readwrite');
    const request = transaction.objectStore(storeName).clear();
    // Native IndexedDB (behind the idb-compat wrapper) returns an IDBRequest;
    // the Node mock's store.clear() returns a promise.
    if (request && typeof request.then === 'function') {
      await request;
      return;
    }
    await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(request.error ?? new Error(`Could not clear ${storeName}.`));
    });
  }

  async clearData(options = {}) {
    const everything = options.everything === true;

    try {
      const videos = await this.videoRepo.getAll();
      const collections = await this.collectionRepo.getAll();
      const connectionStats = await this.knowledgeConnectionRepo.getStats();
      const studies = everything ? await this.studyRepo.getAll() : [];
      const insights = videos.filter(
        (video) => video.aiInsights?.summary && video.aiInsights.summary.trim().length > 0,
      ).length;

      // Open the DB once and clear EVERY object store present — including
      // leftovers from older schema versions the old hardcoded list missed.
      // 'preferences' and 'uiState' always survive; the study/chat stores
      // survive unless the user asked to clear everything.
      const db = await this.videoRepo.getDatabase();
      const keepStores = new Set(['preferences', 'uiState']);
      if (!everything) {
        keepStores.add('studies');
        keepStores.add('conversations');
        keepStores.add('messages');
      }
      // Snapshot the names first: the store list can change while we clear.
      const storeNames = Array.from(db.objectStoreNames);
      for (const storeName of storeNames) {
        if (keepStores.has(storeName)) continue;
        await this._clearStore(db, storeName);
      }

      // Two separate caches: the module-level session cache and
      // EmbeddingService's own static cache. Clear both so a wiped DB cannot
      // serve stale vectors. _resolvedDimensions/_resolvedModel stay — the
      // model itself is unchanged.
      clearEmbeddingCache();
      EmbeddingService.cache.clear();
      EmbeddingService.lastError = null;

      return {
        videos: videos.length,
        collections: collections.length,
        insights,
        connections: connectionStats.total || 0,
        studies: studies.length,
      };
    } catch (error) {
      console.error('Error clearing data:', error);
      throw error;
    }
  }

  async exportData(options = {}) {
    try {
      const videos = await this.videoRepo.getAll();
      const collections = await this.collectionRepo.getAll();
      const insights = videos.filter(
        (v) => v.aiInsights?.summary && v.aiInsights.summary.trim().length > 0,
      );
      const preferences = await this.getPreferences();

      return {
        metadata: {
          version: '1.0',
          exportedAt: new Date().toISOString(),
          totalVideos: videos.length,
          totalCollections: collections.length,
        },
        videos,
        collections,
        insights,
        preferences,
      };
    } catch (error) {
      console.error('Error exporting data:', error);
      throw error;
    }
  }

  async importData(importPayload) {
    try {
      const { data } = importPayload;

      if (!data || typeof data !== 'object' || !data.metadata) {
        throw new Error('Invalid import data format');
      }
      if (data.videos !== undefined && !Array.isArray(data.videos)) {
        throw new Error('Invalid import data format: videos must be a list');
      }
      if (data.collections !== undefined && !Array.isArray(data.collections)) {
        throw new Error('Invalid import data format: collections must be a list');
      }

      const db = await this.videoRepo.getDatabase();
      const videos = Array.isArray(data.videos) ? data.videos : [];
      const collections = Array.isArray(data.collections) ? data.collections : [];

      // Import collections first
      for (const collection of collections) {
        await db.put('collections', collection);
      }

      // Import videos
      for (const video of videos) {
        await db.put('videoEntries', video);
      }

      // Import insights (deprecated store, but handle if present)
      if (data.insights) {
        // Insights are now embedded in videoEntries.
        // If importing old data, we might need to migrate, but for now just ignore or log.
        console.log('⚠️ Skipping standalone insights import (now embedded in videos)');
      }

      // Import preferences
      if (data.preferences) {
        await db.put('preferences', data.preferences);
      }

      console.log('✅ Data imported successfully');
      return { videos: videos.length, collections: collections.length };
    } catch (error) {
      console.error('Error importing data:', error);
      throw error;
    }
  }

  async deleteVideoFromDB(videoId) {
    try {
      // Use repository for deletion
      if (!this.videoRepo) {
        throw new Error('VideoEntryRepository not initialized');
      }

      await this.videoRepo.delete(videoId);
      console.log('✅ Video deleted from database:', videoId);
    } catch (error) {
      console.error('Error deleting video:', error);
      throw error;
    }
  }

  /**
   * Delete a video entry with cascade cleanup, shared by the legacy
   * 'delete-video' case and the bridge 'video.delete' case.
   * VideoEntryRepository.delete already decrements tag/category usage counts
   * and removes transcript chunks; the cascade additionally removes knowledge
   * connections where this video is source or target.
   *
   * @param {string} videoId - videoEntryId to delete
   * @returns {Promise<boolean>} true when an entry was deleted, false when not found
   */
  async _deleteVideoWithCascade(videoId) {
    // Wait for repositories to finish initializing if still in progress
    if (!this.videoRepo && this.repositoryInitPromise) {
      try {
        await Promise.race([
          this.repositoryInitPromise,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Repository init timeout')), 5000),
          ),
        ]);
      } catch (error) {
        console.error('❌ Repository initialization failed:', error);
      }
    }

    if (!this.videoRepo) {
      throw new Error('VideoEntryRepository not initialized');
    }

    const deleted = await this.videoRepo.delete(videoId);

    // Cascade: remove all connections where this video is source or target
    const knowledgeConnRepo =
      this.knowledgeConnRepo || this.knowledgeConnectionRepo || new KnowledgeConnectionRepository();
    await knowledgeConnRepo.deleteConnectionsForVideo(videoId);

    return deleted;
  }

  async clearCache() {
    try {
      // Clear any cached data (for now, just log)
      console.log('🧹 Cache cleared (placeholder implementation)');

      // Could clear specific caches like:
      // - YouTube extractor cache
      // - AI processing cache
      // - Thumbnail cache
      // But preserve user data (videos, collections, etc.)
    } catch (error) {
      console.error('Error clearing cache:', error);
      throw error;
    }
  }

  async getOllamaModels(options = {}) {
    const { silent = false } = options;
    const startTime = Date.now();

    try {
      // Universal model list on the active provider profile (spec 010)
      const { models: modelList } = await this.aiClient.listModels();
      const models = modelList.map((m) => ({ name: m.id || m.name }));
      if (!silent) console.log(`✅ AI endpoint: ${models.length} models available`);

      if (!silent) {
        this.aiStatusManager?.updateOllamaStatus({
          connected: true,
          models: models.map((model) => model.name || model),
          latency: Date.now() - startTime,
          message: models.length
            ? `AI connected • ${models.length} models available.`
            : 'AI connected. No models detected.',
          raw: modelList,
        });
      }

      return models;
    } catch (error) {
      if (!silent) {
        this.aiStatusManager?.updateOllamaStatus({
          connected: false,
          message: 'AI offline',
          raw: { error: error.message },
        });
      }
      console.error('[ProviderProfile] Failed to get AI endpoint models:', error);
      return null;
    }
  }

  setupSidePanel() {
    // Open sidepanel when extension icon is clicked
    chrome.action.onClicked.addListener(async (tab) => {
      try {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        console.log('📋 Side panel opened');
      } catch (error) {
        console.error('Failed to open side panel:', error);
      }
    });

    // Enable sidepanel for all tabs
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete') {
        try {
          await chrome.sidePanel.setOptions({
            tabId,
            enabled: true,
          });
        } catch (error) {
          console.log('SidePanel API not available or already configured');
        }
      }
    });
  }

  setupKeepAlive() {
    // Keep service worker alive (every 30 seconds)
    chrome.alarms.create('keepAlive', { periodInMinutes: 0.5 });

    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === 'keepAlive') {
        this.getPreferences().catch(() => {});
      }
    });

    // Handle service worker events
    chrome.runtime.onStartup.addListener(() => {
      // Service worker started
    });

    chrome.runtime.onInstalled.addListener(() => {
      // Extension installed/updated
    });

    // Keep worker alive (silent heartbeat)
    setInterval(() => {}, 25000);
  }

  async bootstrapAIStatus() {
    try {
      await this.getTierStatus();
    } catch (error) {
      console.error('Failed to bootstrap AI status:', error);
    }
    // Amendment P7: single endpoint-agnostic health monitor.
    // EndpointHealthMonitor (formerly OllamaAvailabilityService) probes the
    // ACTIVE provider profile via aiClient.listModels and emits connected/
    // disconnected with retry/backoff; it drives the dot indicator directly.
    if (this._healthMonitor) {
      try {
        this._healthMonitor.stop();
      } catch (_) {}
    }
    this._healthMonitor = new EndpointHealthMonitor();
    this._healthMonitor.addEventListener('connected', () => {
      this.aiStatusManager?.updateOllamaStatus({ connected: true, message: 'AI online' });
    });
    this._healthMonitor.addEventListener('disconnected', () => {
      this.aiStatusManager?.updateOllamaStatus({ connected: false, message: 'AI offline' });
    });
    // When the health monitor reports busy (concurrency queue), show "AI busy" instead of probing
    this._healthMonitor.addEventListener('busy', (event) => {
      this.aiStatusManager?.updateOllamaStatus({
        connected: true,
        message: `AI busy (queue: ${event?.data?.queue ?? 0})`,
      });
    });
    this._healthMonitor.start().catch((error) => {
      console.error('[HealthMonitor] start failed:', error);
    });
  }

  formatBytes(bytes) {
    if (!bytes) return 'unknown size';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + ' ' + sizes[i];
  }

  async getOllamaInfo() {
    try {
      const models = await this.getOllamaModels();
      if (!models) {
        return {
          available: false,
          error: 'AI endpoint not reachable — check Settings → AI Connection',
        };
      }

      const selectedModel = models[0]?.name || null;

      // Categorize models
      const categories = {
        summarization: [],
        general: [],
        code: [],
        embedding: [],
        other: [],
      };

      models.forEach((model) => {
        const name = model.name.toLowerCase();
        if (name.includes('embed')) {
          categories.embedding.push(model);
        } else if (name.includes('summariz') || name.includes('summary')) {
          categories.summarization.push(model);
        } else if (name.includes('code') || name.includes('instruct')) {
          categories.code.push(model);
        } else if (name.includes('llama') || name.includes('mistral') || name.includes('phi')) {
          categories.general.push(model);
        } else {
          categories.other.push(model);
        }
      });

      return {
        available: true,
        selectedModel,
        totalModels: models.length,
        categories,
        allModels: models.map((m) => ({
          name: m.name,
          size: m.size ? this.formatBytes(m.size) : 'unknown',
          modified: m.modified_at,
        })),
      };
    } catch (error) {
      return {
        available: false,
        error: error.message,
      };
    }
  }

  extractSummary(text) {
    const match = text.match(/summary[:\s]*(.*?)(?=\n\n|\d\.|key|takeaway)/is);
    return match ? match[1].trim() : text.slice(0, 200) + '...';
  }

  extractTakeaways(text) {
    const matches = text.match(/(?:takeaway|key.*point)[\s\S]*?(\n[-•*].*?)(?=\n\n|\d\.)/gi);
    if (matches) {
      return matches[0]
        .split(/\n[-•*]/)
        .slice(1)
        .map((t) => t.trim())
        .filter((t) => t);
    }
    return [];
  }

  extractTags(text) {
    const match = text.match(/tag[s]?[:\s]*(.*?)(?=\n\n|\d\.|question)/is);
    if (match) {
      return match[1]
        .split(/[,\n]/)
        .map((t) => t.trim().replace(/^[-•*]\s*/, ''))
        .filter((t) => t);
    }
    return [];
  }

  extractQuestions(text) {
    const matches = text.match(/question[\s\S]*?(\n[-•*].*?)(?=\n\n|$)/gi);
    if (matches) {
      return matches[0]
        .split(/\n[-•*]/)
        .slice(1)
        .map((q) => q.trim())
        .filter((q) => q);
    }
    return [];
  }

  /**
   * Helper to fetch transcript from active tab if missing
   * @private
   */
  async _fetchTranscriptFromTab(videoId) {
    // Phase 1 (spec 011): fetch transcript from the canonical caption source via the
    // content script, IN-PAGE. The SW cannot call YouTube's InnerTube/timedtext
    // endpoints (403 — SW fetch lacks page session context), so we ask the content
    // script on the active YouTube tab to do it. No DOM transcript-panel scraping.
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs[0];
      if (!activeTab || !activeTab.url || !activeTab.url.includes(videoId)) {
        return null;
      }
      const response = await new Promise((resolve) => {
        chrome.tabs.sendMessage(
          activeTab.id,
          { kind: 'fetch-transcript-inpage', payload: { videoId } },
          (resp) => {
            if (chrome.runtime.lastError)
              resolve({ success: false, error: chrome.runtime.lastError.message });
            else resolve(resp || { success: false });
          },
        );
      });
      if (
        response &&
        response.success &&
        response.data &&
        response.data.segments &&
        response.data.segments.length > 0
      ) {
        // Callers expect `videoMetadata.transcript` = array of {start,end,text}.
        return response.data.segments;
      }
      return null;
    } catch (error) {
      console.warn(
        'Transcript fetch failed (no fallback — summaries require a transcript):',
        error.message,
      );
      return null;
    }
  }

  // WI2 decision 4 — re-index sweep. Re-embeds every stored section that needs it:
  //   - no embedding at all (failed/missing from save)
  //   - embeddingDim !== current resolvedDim (dimension changed)
  //   - embeddingModel !== current resolvedModel (model changed)
  // The button is always available in Settings; this runs the repair.
  // Non-blocking (awaits each video sequentially but yields between them).
  async reindexEmbeddings(onProgress) {
    const videos = await this.videoRepo.getAll();
    const total = videos.length;
    let processed = 0;
    const resolvedDim = EmbeddingService.resolvedDim;
    const resolvedModel = EmbeddingService.resolvedModel;

    for (const video of videos) {
      if (!video.sections || !Array.isArray(video.sections) || video.sections.length === 0) {
        processed++;
        if (onProgress) onProgress({ processed, total });
        continue;
      }

      // Identify sections needing re-index
      const needsReindex = video.sections.map((s) => {
        if (!s.embedding) return true;
        if (resolvedDim !== null && s.embeddingDim !== resolvedDim) return true;
        if (resolvedModel !== null && s.embeddingModel !== resolvedModel) return true;
        // Content changed since last embed — re-embed even if model matches.
        if (s.contentHash && s.text) {
          const currentHash = EmbeddingService.hashText(s.text);
          if (currentHash !== s.contentHash) return true;
        }
        return false;
      });

      // Check L1 summary embedding — re-embed if summary text changed.
      if (video.embedding && video.aiInsights?.summary) {
        const currentSummaryHash = EmbeddingService.hashText(video.aiInsights.summary);
        if (currentSummaryHash !== video.contentHash) {
          try {
            const newEmbedding = await EmbeddingService.generateEmbedding(video.aiInsights.summary);
            const normalized = EmbeddingService.normalize(newEmbedding);
            await this.videoRepo.update(video.videoEntryId, {
              embedding: normalized,
              embeddingModel: EmbeddingService.resolvedModel,
              embeddingDim: normalized.length,
              contentHash: currentSummaryHash,
            });
            console.log(`✅ L1 re-embedded for video ${video.videoEntryId} (content changed)`);
          } catch (e) {
            console.warn(`⚠️ L1 re-embed failed for ${video.videoEntryId}:`, e.message);
          }
        }
      }

      if (!needsReindex.some(Boolean)) {
        processed++;
        if (onProgress) onProgress({ processed, total });
        continue;
      }

      // Re-embed the raw RS leaves (sections without embeddings) via the unified pipeline.
      // Strip embeddings so generateSectionEmbeddings re-embeds from .text.
      const sectionsToReembed = video.sections.map((s, i) =>
        needsReindex[i] ? { ...s, embedding: undefined } : s,
      );

      try {
        const sectionEmbeddings =
          await EmbeddingService.generateSectionEmbeddings(sectionsToReembed);
        const sectionsWithEmbeddings = video.sections.map((section, i) => {
          if (!needsReindex[i]) return section;
          return {
            ...section,
            embedding: sectionEmbeddings[i],
            embeddingModel: EmbeddingService.resolvedModel,
            embeddingDim: sectionEmbeddings[i].length,
            contentHash: EmbeddingService.hashText(section.text),
          };
        });
        await this.videoRepo.update(video.videoEntryId, { sections: sectionsWithEmbeddings });
      } catch (embeddingError) {
        console.error(`❌ Re-index failed for video ${video.videoEntryId}:`, embeddingError);
        // Don't throw — continue sweeping other videos
      }

      processed++;
      if (onProgress) onProgress({ processed, total });
    }

    // Clear the re-index flag after a successful sweep
    try {
      const { clearReindexFlag } = await import('./services/ProviderProfile.js');
      await clearReindexFlag();
    } catch (e) {
      console.warn('Failed to clear re-index flag:', e);
    }

    return { processed, total };
  }
}

// Initialize background service
new YouTubeCollectionsBackground();

// Expose embedding-related utilities globally for Service Worker console access
// This allows manual testing via chrome://extensions/ Service Worker inspector
globalThis.EmbeddingService = EmbeddingService;
globalThis.EmbeddingStore = EmbeddingStore;
globalThis.getEmbeddingCacheStats = getEmbeddingCacheStats;
globalThis.clearEmbeddingCache = clearEmbeddingCache;
globalThis.getEmbeddingsWithCache = getEmbeddingsWithCache;
