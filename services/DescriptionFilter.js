// DescriptionFilter.js - Filters noisy YouTube descriptions using Ollama
// Removes promotions, CTAs, and social links while preserving goals/resources

import { aiClient } from './AIClient.js';
import { AIConfig, resolveTaskCall } from './AIConfiguration.js';

/**
 * DescriptionFilter
 * - filterDescription(rawDescription, videoMetadata, options)
 *   Returns an immediate pending result and processes in background.
 * - Uses Ollama model (suggested qwen3:2B) to perform filtering and metadata extraction.
 * - If Ollama is unavailable, the job is queued for later processing.
 * 
 * USAGE NOTE:
 * Filtered descriptions are only needed when saving VideoEntry to the database.
 * They are NOT required for immediate display or UI rendering.
 * 
 * Integration workflow (implemented in Task 005):
 * 1. User adds video → extract raw description
 * 2. Display raw description in UI (no blocking)
 * 3. Queue filterDescription() in background
 * 4. When job completes → update VideoEntry.filteredDescription
 * 5. Use filtered version for AI summarization (Task 003)
 * 
 * Suggested Tags Integration (for Task 003 AICoordinator):
 * - extractedMetadata.suggestedTags contains hashtags from description
 * - Pass these to AICoordinator.generateTags() as hints
 * - AIPromptTemplates.generateTagsPrompt() already supports context.suggestedTags
 * - AI will use these as seeds but can add/modify based on content
 * 
 * This async pattern ensures smooth UX while still providing clean data for AI processing.
 */
class DescriptionFilter {
  constructor(options = {}) {
    this._modelOverride = options.model || null; // null → resolved from active profile at call time
    this.queue = [];
    this.processing = false;
    this.maxRetries = options.maxRetries || 3;
  }

  /** Resolve the model from the active profile unless an override was given. */
  async _resolveModel() {
    return this._modelOverride || (await resolveTaskCall('chat')).model;
  }

  /**
   * Public API: enqueue a description for filtering.
   * Returns an object with { status: 'pending', id }
   */
  async filterDescription(rawDescription, videoMetadata = {}, options = {}) {
    const job = {
      id: `df_${Date.now()}_${Math.floor(Math.random()*10000)}`,
      rawDescription: rawDescription || '',
      videoMetadata: videoMetadata || {},
      options,
      attempts: 0,
      status: 'pending',
      result: null
    };

    this.queue.push(job);

    // Kick off background processor but don't await it
    this._processQueue().catch(err => {
      console.error('DescriptionFilter queue processor error:', err);
    });

    return { status: 'pending', id: job.id };
  }

  /**
   * Internal queue processor - processes jobs sequentially to avoid concurrent Ollama hits
   */
  async _processQueue() {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const job = this.queue.shift();
      try {
        job.attempts++;

        const available = await aiClient.isAvailable({ timeout: AIConfig.ollama.healthCheckTimeout });
        if (!available) {
          // Re-queue with backoff
          job.status = 'deferred';
          this._requeueWithBackoff(job);
          continue;
        }

        job.status = 'processing';

        const model = await this._resolveModel();

        // Pre-extract hashtags from raw description (client-side parsing, no AI needed)
        const extractedHashtags = this._extractHashtags(job.rawDescription);

        const prompt = this._buildPrompt(job.rawDescription, job.videoMetadata, job.options);

        const response = await aiClient.generate(model, prompt, {
          temperature: 0.0,
          maxTokens: 1500,
          timeout: AIConfig.ollama.generateTimeout
        });

        // Expect JSON in response.response or response
        const text = (response.response || response).toString().trim();

        // Try to parse JSON safely
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch (err) {
          // Attempt to extract JSON block from text (handle markdown code blocks and <think> tags)
          const patterns = [
            /```json\s*([\s\S]*?)\s*```/,  // ```json ... ```
            /```\s*([\s\S]*?)\s*```/,       // ``` ... ```
            /\{[\s\S]*\}/                    // Any JSON object
          ];
          
          for (const pattern of patterns) {
            const match = text.match(pattern);
            if (match) {
              try {
                parsed = JSON.parse(match[1] || match[0]);
                break;
              } catch (e) {
                continue;
              }
            }
          }
        }

        if (!parsed) {
          // Fallback: return filteredText as raw trimmed text and empty metadata
          job.result = {
            filteredText: text,
            extractedMetadata: { 
              chapters: [], 
              resources: [],
              suggestedTags: extractedHashtags // Use pre-extracted hashtags
            },
            removedSections: [],
            model: model
          };
        } else {
          // Merge AI-extracted tags with pre-extracted hashtags
          const aiTags = parsed.extractedMetadata?.suggestedTags || 
                        parsed.extracted_metadata?.suggested_tags || 
                        parsed.metadata?.suggestedTags || 
                        [];
          const mergedTags = [...new Set([...extractedHashtags, ...aiTags])].slice(0, 20);
          
          job.result = {
            filteredText: parsed.filteredText || parsed.filtered_text || text,
            extractedMetadata: {
              chapters: parsed.extractedMetadata?.chapters || parsed.extracted_metadata?.chapters || parsed.metadata?.chapters || [],
              resources: parsed.extractedMetadata?.resources || parsed.extracted_metadata?.resources || parsed.metadata?.resources || [],
              suggestedTags: mergedTags // Combine hashtags + AI suggestions
            },
            removedSections: parsed.removedSections || parsed.removed_sections || [],
            rawResponse: parsed,
            model: model
          };
        }

        job.status = 'complete';

        // Fire optional callback
        if (job.options && typeof job.options.onComplete === 'function') {
          try { job.options.onComplete(null, job.result, job); } catch (e) { console.error('onComplete handler failed', e); }
        }

        // TODO: Persist result to VideoEntry repository or emit event for consumers

      } catch (error) {
        console.error('DescriptionFilter job failed:', error.message || error);
        job.status = 'error';

        if (job.attempts < this.maxRetries) {
          this._requeueWithBackoff(job);
        } else {
          // Final failure - notify via callback if provided
          if (job.options && typeof job.options.onComplete === 'function') {
            try { job.options.onComplete(error, null, job); } catch (e) { console.error('onComplete handler failed', e); }
          }
        }
      }
    }

    this.processing = false;
  }

  /**
   * Requeue with exponential backoff
   */
  _requeueWithBackoff(job) {
    const delay = Math.min(30000, 1000 * Math.pow(2, job.attempts));
    job.status = 'deferred';
    setTimeout(() => {
      this.queue.push(job);
      this._processQueue().catch(err => console.error(err));
    }, delay);
  }

  /**
   * Extract hashtags from raw description (pre-processing before AI call)
   * Returns array of hashtags without the # symbol, normalized to lowercase-hyphenated format
   */
  _extractHashtags(rawDescription) {
    if (!rawDescription) return [];
    
    // Match hashtags: #word or #multi-word or #multiWord
    const hashtagPattern = /#([a-zA-Z0-9_-]+)/g;
    const matches = rawDescription.matchAll(hashtagPattern);
    
    const hashtags = [];
    for (const match of matches) {
      let tag = match[1];
      
      // Convert camelCase to kebab-case BEFORE lowercasing: #multiWord → multi-word
      tag = tag.replace(/([a-z])([A-Z])/g, '$1-$2');
      tag = tag.toLowerCase();
      
      // Skip very short tags (likely noise)
      if (tag.length >= 3) {
        hashtags.push(tag);
      }
    }
    
    // Remove duplicates and limit to 20 most relevant
    return [...new Set(hashtags)].slice(0, 20);
  }

  /**
   * Build a structured prompt for Ollama
   */
  _buildPrompt(rawDescription, videoMetadata = {}, options = {}) {
    const header = `You are a content filter. Given a YouTube video description, remove promotional content (ads, CTAs, social links), but preserve any sections that describe the video's goals, prerequisites, and useful resources. Return a JSON object with keys: filteredText (string), extractedMetadata (object with chapters[], resources[], and suggestedTags[]), removedSections[] (array of strings).`;

    const example = `\nExample output JSON schema:\n{\n  \"filteredText\": \"...\",\n  \"extractedMetadata\": { \n    \"chapters\": [{ \"start\":0, \"end\":60, \"title\":\"Intro\" }], \n    \"resources\": [{ \"type\":\"book\", \"title\":\"Clean Code\" }],\n    \"suggestedTags\": [\"python\", \"tutorial\", \"decorators\"]\n  },\n  \"removedSections\": [\"Buy my course at ...\"]\n}`;

    const context = `\n---\nVideo metadata:\ntitle: ${videoMetadata.title || ''}\nchannel: ${videoMetadata.channelTitle || ''}\nyoutubeId: ${videoMetadata.youtubeId || ''}\n---\n`;

    const prompt = `${header}${example}${context}\nDescription:\n${rawDescription}\n\nRespond only with the JSON object.`;
    return prompt;
  }
}

// Export singleton instance for convenience
export const descriptionFilter = new DescriptionFilter();
export { DescriptionFilter };
