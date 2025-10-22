/**
 * SaveDataValidator - 3-layer validation for save workflow data
 * 
 * Validates data at three key points:
 * 1. Input validation: PreviewModal output before transformation
 * 2. Transformation validation: Repository input after field mapping
 * 3. Post-save validation: Database entry after persistence
 * 
 * @example
 * const validator = new SaveDataValidator();
 * const result = validator.validateInput(previewData);
 * if (!result.valid) {
 *   console.error('Validation failed:', result.errors);
 * }
 */

export class SaveDataValidator {
  /**
   * YouTube ID regex pattern (11 characters, alphanumeric + _ -)
   * @type {RegExp}
   */
  static YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

  /**
   * YouTube URL regex pattern
   * @type {RegExp}
   */
  static YOUTUBE_URL_PATTERN = /^https:\/\/(www\.)?youtube\.com\/watch\?v=|^https:\/\/youtu\.be\//;

  /**
   * Validate PreviewModal output (Layer 1: Input Validation)
   * @param {Object} data - PreviewData from PreviewModal.getData()
   * @returns {{valid: boolean, errors: Array<string>}}
   */
  validateInput(data) {
    const errors = [];

    // Validate metadata object
    if (!data || typeof data !== 'object') {
      errors.push('Data must be an object');
      return { valid: false, errors };
    }

    if (!data.metadata || typeof data.metadata !== 'object') {
      errors.push('Missing metadata object');
    } else {
      // Validate required metadata fields
      if (!data.metadata.youtubeId) {
        errors.push('Missing metadata.youtubeId');
      } else if (!SaveDataValidator.YOUTUBE_ID_PATTERN.test(data.metadata.youtubeId)) {
        errors.push(`Invalid youtubeId format: "${data.metadata.youtubeId}"`);
      }

      if (!data.metadata.title || typeof data.metadata.title !== 'string') {
        errors.push('Missing or invalid metadata.title');
      } else if (data.metadata.title.length === 0) {
        errors.push('metadata.title cannot be empty');
      } else if (data.metadata.title.length > 200) {
        errors.push('metadata.title too long (max 200 characters)');
      }

      if (!data.metadata.canonicalUrl) {
        errors.push('Missing metadata.canonicalUrl');
      } else if (!SaveDataValidator.YOUTUBE_URL_PATTERN.test(data.metadata.canonicalUrl)) {
        errors.push(`Invalid YouTube URL: "${data.metadata.canonicalUrl}"`);
      }

      if (!data.metadata.channelTitle || typeof data.metadata.channelTitle !== 'string') {
        errors.push('Missing or invalid metadata.channelTitle');
      }

      if (!data.metadata.publishedAt) {
        errors.push('Missing metadata.publishedAt');
      } else if (isNaN(Date.parse(data.metadata.publishedAt))) {
        errors.push('metadata.publishedAt must be valid ISO 8601 date');
      }

      if (data.metadata.duration === undefined || data.metadata.duration === null) {
        errors.push('Missing metadata.duration');
      } else if (typeof data.metadata.duration !== 'number' || data.metadata.duration < 0) {
        errors.push('metadata.duration must be non-negative number');
      }

      if (!data.metadata.thumbnailUrl || typeof data.metadata.thumbnailUrl !== 'string') {
        errors.push('Missing or invalid metadata.thumbnailUrl');
      }
    }

    // Validate userInputs object
    if (!data.userInputs || typeof data.userInputs !== 'object') {
      errors.push('Missing userInputs object');
    } else {
      // Validate collections
      if (!Array.isArray(data.userInputs.collections)) {
        errors.push('userInputs.collections must be an array');
      } else if (data.userInputs.collections.length === 0) {
        errors.push('userInputs.collections cannot be empty (at least one required)');
      } else {
        for (const collection of data.userInputs.collections) {
          if (typeof collection !== 'string' || collection.length === 0) {
            errors.push(`Invalid collection ID: "${collection}"`);
          }
        }
      }

      // Validate tags
      if (data.userInputs.tags !== undefined) {
        if (!Array.isArray(data.userInputs.tags)) {
          errors.push('userInputs.tags must be an array');
        } else {
          if (data.userInputs.tags.length > 20) {
            errors.push('Too many tags (max 20)');
          }
          for (const tag of data.userInputs.tags) {
            if (typeof tag !== 'string') {
              errors.push(`Tag must be string: ${tag}`);
            } else if (tag.length > 50) {
              errors.push(`Tag too long (max 50 chars): "${tag}"`);
            }
          }
        }
      }

      // Validate notes
      if (data.userInputs.notes !== undefined) {
        if (typeof data.userInputs.notes !== 'string') {
          errors.push('userInputs.notes must be string');
        } else if (data.userInputs.notes.length > 10000) {
          errors.push('notes too long (max 10,000 characters)');
        }
      }
    }

    // Validate aiInsights (if present)
    if (data.aiInsights !== null && data.aiInsights !== undefined) {
      if (typeof data.aiInsights !== 'object') {
        errors.push('aiInsights must be object or null');
      } else {
        // Validate AI insights fields
        if (data.aiInsights.confidence !== undefined) {
          if (typeof data.aiInsights.confidence !== 'number' || 
              data.aiInsights.confidence < 0 || 
              data.aiInsights.confidence > 1) {
            errors.push('aiInsights.confidence must be number between 0 and 1');
          }
        }

        if (data.aiInsights.processingStatus !== undefined) {
          const validStatuses = ['offline', 'pending', 'processing', 'complete', 'error'];
          if (!validStatuses.includes(data.aiInsights.processingStatus)) {
            errors.push(`Invalid processingStatus: "${data.aiInsights.processingStatus}"`);
          }
        }

        if (data.aiInsights.generatedTags !== undefined) {
          if (!Array.isArray(data.aiInsights.generatedTags)) {
            errors.push('aiInsights.generatedTags must be array');
          } else if (data.aiInsights.generatedTags.length > 20) {
            errors.push('Too many generated tags (max 20)');
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate transformed repository input (Layer 2: Transformation Validation)
   * @param {Object} input - Transformed data for VideoEntryRepository.create()
   * @returns {{valid: boolean, errors: Array<string>}}
   */
  validateTransformation(input) {
    const errors = [];

    if (!input || typeof input !== 'object') {
      errors.push('Input must be an object');
      return { valid: false, errors };
    }

    // Required fields check (v3 schema)
    const requiredFields = [
      'youtubeId',
      'canonicalUrl',
      'title',
      'channelTitle',
      'description',
      'publishedAt',
      'durationSeconds',
      'thumbnailUrl',
      'collections',
      'tags',
      'notes',
      'aiInsights'
    ];

    for (const field of requiredFields) {
      if (!(field in input)) {
        errors.push(`Missing required field: ${field}`);
      }
    }

    // Type checks
    if ('youtubeId' in input) {
      if (typeof input.youtubeId !== 'string') {
        errors.push('youtubeId must be string');
      } else if (!SaveDataValidator.YOUTUBE_ID_PATTERN.test(input.youtubeId)) {
        errors.push(`Invalid youtubeId format: "${input.youtubeId}"`);
      }
    }

    if ('canonicalUrl' in input && typeof input.canonicalUrl !== 'string') {
      errors.push('canonicalUrl must be string');
    }

    if ('title' in input && typeof input.title !== 'string') {
      errors.push('title must be string');
    }

    if ('channelTitle' in input && typeof input.channelTitle !== 'string') {
      errors.push('channelTitle must be string');
    }

    if ('description' in input && typeof input.description !== 'string') {
      errors.push('description must be string');
    }

    if ('publishedAt' in input) {
      if (typeof input.publishedAt !== 'string') {
        errors.push('publishedAt must be string');
      } else if (isNaN(Date.parse(input.publishedAt))) {
        errors.push('publishedAt must be valid ISO 8601 date');
      }
    }

    if ('durationSeconds' in input) {
      if (typeof input.durationSeconds !== 'number') {
        errors.push('durationSeconds must be number');
      } else if (input.durationSeconds < 0) {
        errors.push('durationSeconds must be non-negative');
      }
    }

    if ('thumbnailUrl' in input && typeof input.thumbnailUrl !== 'string') {
      errors.push('thumbnailUrl must be string');
    }

    if ('collections' in input) {
      if (!Array.isArray(input.collections)) {
        errors.push('collections must be array');
      } else if (input.collections.length === 0) {
        errors.push('collections cannot be empty');
      }
    }

    if ('tags' in input && !Array.isArray(input.tags)) {
      errors.push('tags must be array');
    }

    if ('notes' in input && typeof input.notes !== 'string') {
      errors.push('notes must be string');
    }

    // AI insights structure validation
    if ('aiInsights' in input) {
      if (input.aiInsights === null || typeof input.aiInsights !== 'object') {
        errors.push('aiInsights must be object');
      } else {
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
          if (!(field in input.aiInsights)) {
            errors.push(`Missing aiInsights.${field}`);
          }
        }

        // Validate directionalSummaries structure
        if (input.aiInsights.directionalSummaries) {
          if (typeof input.aiInsights.directionalSummaries !== 'object') {
            errors.push('directionalSummaries must be object');
          } else {
            const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
            for (const direction of directions) {
              if (!(direction in input.aiInsights.directionalSummaries)) {
                errors.push(`Missing directionalSummaries.${direction}`);
              }
            }
          }
        }

        // Validate confidence range
        if ('confidence' in input.aiInsights && typeof input.aiInsights.confidence === 'number') {
          if (input.aiInsights.confidence < 0 || input.aiInsights.confidence > 1) {
            errors.push('confidence must be between 0 and 1');
          }
        }

        // Validate processingStatus enum
        if ('processingStatus' in input.aiInsights) {
          const validStatuses = ['offline', 'pending', 'processing', 'complete', 'error'];
          if (!validStatuses.includes(input.aiInsights.processingStatus)) {
            errors.push(`Invalid processingStatus: "${input.aiInsights.processingStatus}"`);
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate saved database entry (Layer 3: Post-Save Validation)
   * @param {Object} entry - VideoEntry from database
   * @returns {{valid: boolean, issues: Array<string>}}
   */
  validatePostSave(entry) {
    const issues = [];

    if (!entry || typeof entry !== 'object') {
      issues.push('Entry must be an object');
      return { valid: false, issues };
    }

    // Check v3 schema field names
    if (!entry.videoEntryId) issues.push('Missing videoEntryId');
    if (!entry.youtubeId) issues.push('Missing youtubeId');
    if (!entry.canonicalUrl) issues.push('Missing canonicalUrl');
    if (!entry.durationSeconds && entry.durationSeconds !== 0) issues.push('Missing durationSeconds');
    if (!entry.channelTitle) issues.push('Missing channelTitle');

    // Check field aliases populated
    if (entry.canonicalUrl && entry.url !== entry.canonicalUrl) {
      issues.push('url alias not set correctly (should equal canonicalUrl)');
    }
    if (entry.channelTitle && entry.channel !== entry.channelTitle) {
      issues.push('channel alias not set correctly (should equal channelTitle)');
    }
    if (entry.durationSeconds !== undefined && entry.duration !== entry.durationSeconds) {
      issues.push('duration alias not set correctly (should equal durationSeconds)');
    }
    if (entry.publishedAt && entry.publishDate !== entry.publishedAt) {
      issues.push('publishDate alias not set correctly (should equal publishedAt)');
    }
    if (entry.thumbnailUrl && entry.thumbnail !== entry.thumbnailUrl) {
      issues.push('thumbnail alias not set correctly (should equal thumbnailUrl)');
    }

    // Check category is ID (UUID) not name (if present)
    if (entry.aiInsights?.suggestedCategory) {
      if (typeof entry.aiInsights.suggestedCategory !== 'string') {
        issues.push('suggestedCategory must be string');
      } else if (entry.aiInsights.suggestedCategory.length < 10 || entry.aiInsights.suggestedCategory.includes(' ')) {
        // UUID format check - should be at least 10 chars and no spaces (names often have spaces)
        issues.push(`suggestedCategory should be ID (UUID) not name: "${entry.aiInsights.suggestedCategory}"`);
      }
    }

    // Check tags are IDs (UUIDs) not names
    if (entry.tags && Array.isArray(entry.tags)) {
      for (const tag of entry.tags) {
        if (typeof tag !== 'string') {
          issues.push(`Tag must be string: ${tag}`);
        } else if (tag.length < 10 || tag.includes(' ')) {
          // UUID format check
          issues.push(`Tag should be ID (UUID) not name: "${tag}"`);
        }
      }
    }

    // Check AI generated tags are IDs (UUIDs)
    if (entry.aiInsights?.generatedTags && Array.isArray(entry.aiInsights.generatedTags)) {
      for (const tag of entry.aiInsights.generatedTags) {
        if (typeof tag !== 'string') {
          issues.push(`Generated tag must be string: ${tag}`);
        } else if (tag.length < 10 || tag.includes(' ')) {
          // UUID format check
          issues.push(`Generated tag should be ID (UUID) not name: "${tag}"`);
        }
      }
    }

    // Check collections array
    if (!Array.isArray(entry.collections)) {
      issues.push('collections must be array');
    } else if (entry.collections.length === 0) {
      issues.push('collections array cannot be empty');
    }

    // Check required structures initialized
    if (!entry.connections || typeof entry.connections !== 'object') {
      issues.push('Missing or invalid connections object');
    }
    if (!entry.uiMetadata || typeof entry.uiMetadata !== 'object') {
      issues.push('Missing or invalid uiMetadata object');
    }
    if (!entry.aiInsights || typeof entry.aiInsights !== 'object') {
      issues.push('Missing or invalid aiInsights object');
    }

    // Check system fields
    if (!entry.createdAt) issues.push('Missing createdAt timestamp');
    if (!entry.updatedAt) issues.push('Missing updatedAt timestamp');
    if (!entry.syncState) issues.push('Missing syncState');

    return {
      valid: issues.length === 0,
      issues
    };
  }
}
