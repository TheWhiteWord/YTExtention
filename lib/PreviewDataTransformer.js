/**
 * PreviewDataTransformer - Transform PreviewModal output to VideoEntryRepository input
 * 
 * Handles the conversion between preview modal's data structure (with old field names)
 * and the v3 schema format expected by VideoEntryRepository.create().
 * 
 * Key transformations:
 * - Rename fields: duration → durationSeconds, id → youtubeId
 * - Add missing v3 fields: directionalSummaries, ollamaModel, promptVersion, errorMessage
 * - Handle offline AI mode: Create offline aiInsights structure
 * - Preserve user inputs: collections, tags, notes
 * 
 * @example
 * const transformer = new PreviewDataTransformer();
 * const repoInput = transformer.transform(previewData);
 * // repoInput now matches repository-input.schema.json
 */

export class PreviewDataTransformer {
  /**
   * Transform PreviewModal data to VideoEntryRepository input format
   * @param {Object} previewData - Data from PreviewModal.getData()
   * @returns {Object} Repository input matching v3 schema
   * @throws {Error} If required fields missing
   */
  transform(previewData) {
    // Validate required fields
    if (!previewData?.metadata?.youtubeId) {
      throw new Error('Missing required field: metadata.youtubeId');
    }

    if (!previewData?.userInputs?.collections || !Array.isArray(previewData.userInputs.collections)) {
      throw new Error('Missing required field: userInputs.collections (must be array)');
    }

    if (previewData.userInputs.collections.length === 0) {
      throw new Error('userInputs.collections cannot be empty');
    }

    // Map metadata fields (use standard field names)
    const metadata = {
      youtubeId: previewData.metadata.youtubeId,
      canonicalUrl: previewData.metadata.canonicalUrl,
      title: previewData.metadata.title,
      channelTitle: previewData.metadata.channelTitle || 'Unknown Channel',
      publishedAt: previewData.metadata.publishedAt || null,
      durationSeconds: previewData.metadata.durationSeconds,
      thumbnailUrl: previewData.metadata.thumbnailUrl,
      // T008: Include transcript and chapters for depth 3 semantic search
      transcript: previewData.metadata.transcript || null,
      chapters: previewData.metadata.chapters || null
    };

    // Map user inputs (collections, tags, notes)
    const userInputs = {
      collections: previewData.userInputs.collections,
      tags: previewData.userInputs.tags || [], // Tag NAMES (repository converts to IDs)
      notes: previewData.userInputs.notes || ''
    };

    // Map AI insights (add missing v3 fields)
    const aiInsights = this._transformAIInsights(previewData.aiInsights);

    // Combine into repository input format
    const repositoryInput = {
      ...metadata,
      ...userInputs,
      aiInsights
    };

    // Add optional fields if present in preview
    if (previewData.videoEntryId) {
      repositoryInput.videoEntryId = previewData.videoEntryId;
    }

    if (previewData.bookmarked !== undefined) {
      repositoryInput.bookmarked = previewData.bookmarked;
    }

    // T007: Pass through chunk embeddings for semantic search (Google RAG pattern)
    if (previewData.chunkEmbeddings) {
      repositoryInput.chunkEmbeddings = previewData.chunkEmbeddings;
    }

    if (previewData.chunkTexts) {
      repositoryInput.chunkTexts = previewData.chunkTexts;
    }

    // Debug logging for embeddings
    console.log('🔍 PreviewDataTransformer - embedding data:', {
      hasAIInsights: !!previewData.aiInsights,
      hasEmbedding: !!previewData.aiInsights?.embedding,
      embeddingType: previewData.aiInsights?.embedding?.constructor?.name,
      embeddingLength: previewData.aiInsights?.embedding?.length,
      hasChunkEmbeddings: !!previewData.chunkEmbeddings,
      chunkCount: previewData.chunkEmbeddings?.length
    });
    
    console.log('🔍 PreviewDataTransformer - transcript data:');
    console.log('   hasTranscript:', !!previewData.metadata?.transcript);
    console.log('   transcriptType:', Array.isArray(previewData.metadata?.transcript) ? 'Array' : typeof previewData.metadata?.transcript);
    console.log('   transcriptSegments:', Array.isArray(previewData.metadata?.transcript) ? previewData.metadata.transcript.length : 'N/A');
    console.log('   hasChapters:', !!previewData.metadata?.chapters);
    console.log('   transformed.transcript:', !!repositoryInput.transcript);
    console.log('   transformed.chapters:', !!repositoryInput.chapters);

    return repositoryInput;
  }

  /**
   * Transform AI insights structure (private helper)
   * @private
   * @param {Object|null} aiInsights - AI insights from preview modal
   * @returns {Object} AI insights matching v3 schema
   */
  _transformAIInsights(aiInsights) {
    // Case 1: AI insights available (Ollama online, processing complete)
    if (aiInsights && aiInsights.summary) {
      // 014: persist the faithful RS leaves (buildSectionsArtifact shape: {chapterIndex,title,
      // text,entities,keyPoints}) so post-save regen replays Step 3 from them instead of falling
      // back to the lossy SemanticChunker char-cut. Normalize to the field assemble() reads
      // (chapterTitle) while keeping the artifact fields (title/text) intact — see AssemblePipeline.
      const sections = Array.isArray(aiInsights.sections)
        ? aiInsights.sections.map((s) => ({
            chapterTitle: s.chapterTitle ?? s.title ?? null,
            chapterIndex: s.chapterIndex ?? null,
            title: s.title ?? s.chapterTitle ?? null,
            text: s.text ?? '',
            entities: s.entities ?? [],
            keyPoints: s.keyPoints ?? []
          }))
        : null;
      return {
        summary: aiInsights.summary,
        sections, // <-- persisted to top-level entry.sections on save (embedding-independent)
        suggestedCategory: aiInsights.suggestedCategory || null, // Category NAME (repository converts to ID)
        generatedTags: aiInsights.generatedTags || [], // Tag NAMES (repository converts to IDs)
        embedding: aiInsights.embedding || null, // T007: Video-level embedding for Phase 8 chat
        directionalSummaries: {
          technical: null,
          educational: null,
          business: null,
          research: null,
          personal: null,
          creative: null
        },
        confidence: aiInsights.confidence || 0,
        processingStatus: aiInsights.processingStatus || 'complete',
        lastProcessed: aiInsights.lastProcessed || aiInsights.generatedAt || new Date().toISOString(),
        ollamaModel: aiInsights.ollamaModel || null,
        promptVersion: aiInsights.promptVersion || null,
        errorMessage: aiInsights.errorMessage || null
      };
    }

    // Case 2: AI insights not available (Ollama offline)
    return {
      summary: null,
      suggestedCategory: null,
      generatedTags: [],
      embedding: null, // T007: No embedding when offline
      directionalSummaries: {
        technical: null,
        educational: null,
        business: null,
        research: null,
        personal: null,
        creative: null
      },
      confidence: 0,
      processingStatus: 'offline',
      lastProcessed: null,
      ollamaModel: null,
      promptVersion: null,
      errorMessage: null
    };
  }

  /**
   * Validate transformed output against v3 schema requirements
   * @param {Object} transformedData - Output from transform()
   * @returns {{valid: boolean, errors: Array<string>}}
   */
  validate(transformedData) {
    const errors = [];

    // Required fields check
    const requiredFields = [
      'youtubeId',
      'canonicalUrl',
      'title',
      'channelTitle',
      'publishedAt',
      'durationSeconds',
      'thumbnailUrl',
      'collections',
      'tags',
      'notes',
      'aiInsights'
    ];

    for (const field of requiredFields) {
      if (!(field in transformedData)) {
        errors.push(`Missing required field: ${field}`);
      }
    }

    // Type checks
    if ('youtubeId' in transformedData && typeof transformedData.youtubeId !== 'string') {
      errors.push('youtubeId must be string');
    }

    if ('durationSeconds' in transformedData && typeof transformedData.durationSeconds !== 'number') {
      errors.push('durationSeconds must be number');
    }

    if ('collections' in transformedData) {
      if (!Array.isArray(transformedData.collections)) {
        errors.push('collections must be array');
      } else if (transformedData.collections.length === 0) {
        errors.push('collections cannot be empty');
      }
    }

    if ('tags' in transformedData && !Array.isArray(transformedData.tags)) {
      errors.push('tags must be array');
    }

    // AI insights structure check
    if ('aiInsights' in transformedData && transformedData.aiInsights) {
      const aiRequiredFields = [
        'summary',
        'suggestedCategory',
        'generatedTags',
        'directionalSummaries',
        'confidence',
        'processingStatus',
        'lastProcessed',
        'ollamaModel',
        'promptVersion',
        'errorMessage'
      ];

      for (const field of aiRequiredFields) {
        if (!(field in transformedData.aiInsights)) {
          errors.push(`Missing aiInsights.${field}`);
        }
      }

      // Check directionalSummaries structure
      if (transformedData.aiInsights.directionalSummaries) {
        const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
        for (const direction of directions) {
          if (!(direction in transformedData.aiInsights.directionalSummaries)) {
            errors.push(`Missing directionalSummaries.${direction}`);
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}
