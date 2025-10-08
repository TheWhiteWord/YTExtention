/**
 * Message Handlers for Chrome Extension Background Script
 * Handles all incoming messages from popup, content script, and other contexts
 */

import { 
  videoEntryRepository, 
  collectionRepository,
  videoCollectionLinkRepository,
  refreshLedgerRepository,
  type CreateVideoEntryInput
} from '../models/index.js';
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages.js';

export class MessageHandlers {
  
  /**
   * Handle video capture request from popup
   */
  async handleVideoCapture(
    message: ExtensionMessage
  ): Promise<any> {
    if (message.kind !== 'popup.capture.request') {
      throw new Error('Invalid message kind for video capture');
    }

    console.log('🎥 Handling video capture request:', message.payload);

    try {
      if (message.kind !== 'popup.capture.request') {
        throw new Error('Invalid message kind');
      }
      const { youtubeId, canonicalUrl, collections } = message.payload;
      
      // Check if video already exists
      const existingVideo = await videoEntryRepository.findByYoutubeId(youtubeId);
      if (existingVideo) {
        return {
          kind: 'background.capture.success',
          payload: {
            videoEntryId: existingVideo.videoEntryId,
            youtubeId: existingVideo.youtubeId,
            createdAt: existingVideo.createdAt,
            alreadyExisted: true
          }
        };
      }

      // Create new video entry (will need metadata from content script)
      const videoInput: CreateVideoEntryInput = {
        youtubeId,
        canonicalUrl,
        title: `YouTube Video ${youtubeId}`, // Placeholder - will be updated with real metadata
        channelTitle: 'Unknown Channel',
        description: '',
        publishedAt: new Date().toISOString(),
        durationSeconds: 0,
        thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg`,
        tags: [],
        notes: ''
      };

      const videoEntry = await videoEntryRepository.create(videoInput);

      // Add to specified collections
      if (collections && collections.length > 0) {
        for (const collectionName of collections) {
          try {
            // Find or create collection
            let collection = await collectionRepository.findByName(collectionName);
            if (!collection) {
              collection = await collectionRepository.create({
                name: collectionName,
                description: `Auto-created collection for ${collectionName}`,
                color: '#3B82F6'
              });
            }

            // Add video to collection
            await videoCollectionLinkRepository.addVideoToCollection({
              videoEntryId: videoEntry.videoEntryId,
              collectionId: collection.collectionId
            });
          } catch (error) {
            console.warn(`Failed to add video to collection ${collectionName}:`, error);
          }
        }
      }

      return {
        kind: 'background.capture.success',
        payload: {
          videoEntryId: videoEntry.videoEntryId,
          youtubeId: videoEntry.youtubeId,
          createdAt: videoEntry.createdAt,
          alreadyExisted: false
        }
      };

    } catch (error) {
      console.error('Video capture failed:', error);
      return {
        kind: 'background.capture.error',
        payload: {
          youtubeId: message.payload.youtubeId,
          reason: 'CAPTURE_FAILED',
          message: error instanceof Error ? error.message : 'Unknown error occurred'
        }
      };
    }
  }

  // Collection management handlers will be added when contracts are extended

  /**
   * Handle insight refresh request
   */
  async handleInsightRefresh(
    message: ExtensionMessage
  ): Promise<any> {
    if (message.kind !== 'popup.insight.refresh') {
      throw new Error('Invalid message kind for insight refresh');
    }

    console.log('🧠 Handling insight refresh request:', message.payload);

    try {
      const { videoEntryId } = message.payload;

      // Check refresh quota
      const canRefresh = await refreshLedgerRepository.canRefresh(videoEntryId, 3);
      if (!canRefresh.allowed) {
        return {
          kind: 'background.insight.refresh-status',
          payload: {
            videoEntryId,
            allowed: false,
            reason: 'QUOTA_EXCEEDED',
            nextAllowedAt: canRefresh.nextAllowedAt
          }
        };
      }

      // Record the refresh attempt
      await refreshLedgerRepository.recordRefresh(videoEntryId);

      // TODO: In a real implementation, this would trigger Ollama AI generation
      // For now, we'll return a placeholder response
      
      return {
        kind: 'background.insight.refresh-status',
        payload: {
          videoEntryId,
          allowed: true,
          refreshId: `refresh_${Date.now()}`,
          estimatedCompletionTime: new Date(Date.now() + 30000).toISOString() // 30 seconds
        }
      };

    } catch (error) {
      console.error('Insight refresh failed:', error);
      throw new Error(`Failed to refresh insights: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Handle sync request
   */
  async handleSyncRequest(
    message: ExtensionMessage
  ): Promise<any> {
    if (message.kind !== 'popup.sync.request') {
      throw new Error('Invalid message kind for sync request');
    }

    console.log('☁️ Handling sync request:', message.payload);

    try {
      const { mode } = message.payload;

      // TODO: Implement actual sync logic based on mode
      // For now, return a placeholder response

      return {
        kind: 'background.sync.status',
        payload: {
          status: 'initiated',
          mode,
          startedAt: new Date().toISOString(),
          estimatedDuration: '30s'
        }
      };

    } catch (error) {
      console.error('Sync request failed:', error);
      throw new Error(`Failed to initiate sync: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Handle watch status report from content script
   */
  async handleWatchStatus(
    message: ExtensionMessage
  ): Promise<any> {
    if (message.kind !== 'content.watch-status') {
      throw new Error('Invalid message kind for watch status');
    }

    console.log('⏱️ Handling watch status update:', message.payload);

    try {
      const { youtubeId, watchPercent } = message.payload;

      // Find video entry by YouTube ID
      const videoEntry = await videoEntryRepository.findByYoutubeId(youtubeId);
      if (!videoEntry) {
        console.warn(`Video entry not found for YouTube ID: ${youtubeId}`);
        return { success: false, reason: 'VIDEO_NOT_FOUND' };
      }

      // Update watch progress
      await videoEntryRepository.updateWatchProgress(
        videoEntry.videoEntryId,
        watchPercent
      );

      // Note: Duration update would be handled in a separate method
      // videoDurationSeconds is captured but not used for now

      return {
        success: true,
        videoEntryId: videoEntry.videoEntryId,
        updatedAt: new Date().toISOString()
      };

    } catch (error) {
      console.error('Watch status update failed:', error);
      return {
        success: false,
        reason: 'UPDATE_FAILED',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}