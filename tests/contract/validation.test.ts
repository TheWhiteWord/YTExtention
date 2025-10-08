/**
 * Contract validation test suite
 * Task 1: Validates all message schemas with valid/invalid examples
 */
import { describe, it, expect } from 'vitest';
import { contractValidator } from '../../../backend/src/lib/validation';
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages';
import type { ContentScriptEvent } from '../../../specs/001-working-youtube-chrome/contracts/content-script';

describe('Contract Validation', () => {
  describe('Extension Messages', () => {
    it('should validate popup capture request', () => {
      const validMessage: ExtensionMessage = {
        kind: 'popup.capture.request',
        payload: {
          youtubeId: 'dQw4w9WgXcQ',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          collectedAt: '2025-10-08T12:00:00.000Z',
          collections: ['watch-later'],
          notes: 'Test video',
          tags: ['test', 'validation']
        }
      };

      expect(contractValidator.validateMessage(validMessage)).toBe(true);
    });

    it('should reject invalid capture request', () => {
      const invalidMessage = {
        kind: 'popup.capture.request',
        payload: {
          youtubeId: '', // Invalid: empty string
          canonicalUrl: 'not-a-url', // Invalid: not a URI
          collectedAt: 'invalid-date', // Invalid: not ISO date
          collections: [] // Invalid: empty array
        }
      };

      expect(contractValidator.validateMessage(invalidMessage)).toBe(false);
    });

    it('should validate background capture success', () => {
      const validMessage: ExtensionMessage = {
        kind: 'background.capture.success',
        payload: {
          videoEntryId: '123e4567-e89b-12d3-a456-426614174000',
          youtubeId: 'dQw4w9WgXcQ',
          createdAt: '2025-10-08T12:00:00.000Z',
          alreadyExisted: false
        }
      };

      expect(contractValidator.validateMessage(validMessage)).toBe(true);
    });

    it('should validate insight progress notification', () => {
      const validMessage: ExtensionMessage = {
        kind: 'background.insight.progress',
        payload: {
          videoEntryId: '123e4567-e89b-12d3-a456-426614174000',
          stage: 'generating',
          detail: 'Processing video metadata',
          updatedAt: '2025-10-08T12:00:00.000Z'
        }
      };

      expect(contractValidator.validateMessage(validMessage)).toBe(true);
    });
  });

  describe('Content Script Events', () => {
    it('should validate watch status snapshot', () => {
      const validEvent: ContentScriptEvent = {
        type: 'watch-status',
        payload: {
          youtubeId: 'dQw4w9WgXcQ',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          watchPercent: 45.5,
          status: 'in-progress',
          currentTimeSeconds: 91,
          durationSeconds: 200,
          playerState: 'playing',
          lastUpdatedAt: '2025-10-08T12:00:00.000Z'
        }
      };

      expect(contractValidator.validateContentScriptEvent(validEvent)).toBe(true);
    });

    it('should validate player context snapshot', () => {
      const validEvent: ContentScriptEvent = {
        type: 'player-context',
        payload: {
          youtubeId: 'dQw4w9WgXcQ',
          channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
          channelTitle: 'Rick Astley',
          title: 'Rick Astley - Never Gonna Give You Up (Official Video)',
          description: 'The official video for "Never Gonna Give You Up"',
          publishedAt: '2009-10-25',
          keywords: ['rick astley', 'never gonna give you up', 'music'],
          languages: ['en'],
          collectedAt: '2025-10-08T12:00:00.000Z'
        }
      };

      expect(contractValidator.validateContentScriptEvent(validEvent)).toBe(true);
    });

    it('should reject invalid watch percent', () => {
      const invalidEvent = {
        type: 'watch-status',
        payload: {
          youtubeId: 'dQw4w9WgXcQ',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          watchPercent: 150, // Invalid: over 100
          status: 'in-progress',
          currentTimeSeconds: 91,
          durationSeconds: 200,
          playerState: 'playing',
          lastUpdatedAt: '2025-10-08T12:00:00.000Z'
        }
      };

      expect(contractValidator.validateContentScriptEvent(invalidEvent)).toBe(false);
    });
  });

  describe('Ollama API Contracts', () => {
    it('should validate generate request payload', () => {
      const validPayload = {
        model: 'llama3:8b',
        prompt: 'Summarize this video about...',
        stream: true,
        options: {
          temperature: 0.7,
          top_p: 0.9
        },
        metadata: {
          videoEntryId: '123e4567-e89b-12d3-a456-426614174000',
          youtubeId: 'dQw4w9WgXcQ',
          insightDepth: 'standard',
          requestedAt: '2025-10-08T12:00:00.000Z'
        }
      };

      expect(contractValidator.validateOllamaGenerate(validPayload)).toBe(true);
    });

    it('should validate chat request payload', () => {
      const validPayload = {
        model: 'llama3:8b',
        messages: [
          { role: 'system', content: 'You are a helpful assistant.' },
          { role: 'user', content: 'What are the key points in this video?' }
        ],
        stream: false,
        metadata: {
          videoEntryId: '123e4567-e89b-12d3-a456-426614174000',
          youtubeId: 'dQw4w9WgXcQ',
          insightDepth: 'extended',
          requestedAt: '2025-10-08T12:00:00.000Z'
        }
      };

      expect(contractValidator.validateOllamaChat(validPayload)).toBe(true);
    });

    it('should validate stream chunk', () => {
      const validChunk = {
        model: 'llama3:8b',
        created_at: '2025-10-08T12:00:00.000Z',
        response: 'This video discusses...',
        done: false,
        total_duration: 1500000,
        eval_count: 42
      };

      expect(contractValidator.validateOllamaChunk(validChunk)).toBe(true);
    });
  });

  describe('Sync Export Documents', () => {
    it('should validate complete export document', () => {
      const validDocument = {
        metadata: {
          version: '1.0' as const,
          exportedAt: '2025-10-08T12:00:00.000Z'
        },
        collections: [{
          collectionId: '123e4567-e89b-12d3-a456-426614174000',
          name: 'Watch Later',
          sortOrder: 'recent' as const,
          createdAt: '2025-10-08T12:00:00.000Z',
          updatedAt: '2025-10-08T12:00:00.000Z'
        }],
        videos: [{
          videoEntryId: '123e4567-e89b-12d3-a456-426614174001',
          youtubeId: 'dQw4w9WgXcQ',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          title: 'Test Video',
          channelTitle: 'Test Channel',
          description: 'Test description',
          publishedAt: '2025-10-08',
          durationSeconds: 200,
          thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
          tags: ['test'],
          collections: ['123e4567-e89b-12d3-a456-426614174000'],
          watchStatus: 'unwatched' as const,
          watchPercent: 0,
          lastWatchedAt: null,
          insightBundleId: null,
          createdAt: '2025-10-08T12:00:00.000Z',
          updatedAt: '2025-10-08T12:00:00.000Z'
        }],
        insights: [],
        preferences: null,
        syncProfile: null
      };

      expect(contractValidator.validateSyncExport(validDocument)).toBe(true);
    });

    it('should reject invalid version', () => {
      const invalidDocument = {
        metadata: {
          version: '2.0', // Invalid: only 1.0 supported
          exportedAt: '2025-10-08T12:00:00.000Z'
        },
        collections: [],
        videos: [],
        insights: [],
        preferences: null,
        syncProfile: null
      };

      expect(contractValidator.validateSyncExport(invalidDocument)).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should provide detailed error messages', () => {
      const invalidMessage = {
        kind: 'invalid.message.type',
        payload: {}
      };

      contractValidator.validateMessage(invalidMessage);
      const errors = contractValidator.getLastErrors('messages');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('kind');
    });
  });
});