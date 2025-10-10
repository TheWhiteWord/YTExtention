/**
 * Message Handlers for Chrome Extension Background Script
 * Handles all incoming messages from popup, content script, and other contexts
 */

import { 
  videoEntryRepository, 
  refreshLedgerRepository
} from '../models/index';
import { VideoCaptureService } from '../services/video-capture';
import { WatchStatusService } from '../services/watch-status';
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages';

export class MessageHandlers {
  private videoCaptureService: VideoCaptureService;
  private watchStatusService: WatchStatusService;

  constructor() {
    this.videoCaptureService = new VideoCaptureService();
    this.watchStatusService = new WatchStatusService();
  }
  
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
      const { youtubeId, canonicalUrl, collections, notes, tags, collectedAt } = message.payload;
      
      // Use the enhanced video capture service
      const result = await this.videoCaptureService.captureVideo({
        youtubeId,
        canonicalUrl,
        collectedAt,
        collections,
        notes,
        tags
      });

      return {
        kind: 'background.capture.success',
        payload: {
          videoEntryId: result.videoEntryId,
          youtubeId: result.youtubeId,
          createdAt: result.createdAt,
          alreadyExisted: result.alreadyExisted,
          aiProcessingStarted: result.aiProcessingStarted,
          suggestedConnections: result.suggestedConnections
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
      const { youtubeId, watchPercent, status, videoDurationSeconds, lastUpdatedAt } = message.payload;

      // Use watch status service to handle the update
      const success = await this.watchStatusService.updateWatchStatus({
        youtubeId,
        watchPercent,
        status,
        videoDurationSeconds,
        lastUpdatedAt
      });

      if (success) {
        // Get updated video entry for response
        const videoEntry = await videoEntryRepository.findByYoutubeId(youtubeId);
        return {
          success: true,
          videoEntryId: videoEntry?.videoEntryId || null,
          updatedAt: lastUpdatedAt
        };
      } else {
        return {
          success: false,
          reason: 'VIDEO_NOT_FOUND'
        };
      }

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