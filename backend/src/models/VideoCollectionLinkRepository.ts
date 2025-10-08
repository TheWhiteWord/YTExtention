/**
 * VideoCollectionLink Repository
 * Manages many-to-many relationships between videos and collections
 */

import { getDatabase, VideoCollectionLink } from '../services/database.js';

export interface CreateVideoCollectionLinkInput {
  videoEntryId: string;
  collectionId: string;
  position?: number;
}

export class VideoCollectionLinkRepository {
  /**
   * Add video to collection
   */
  async addVideoToCollection(input: CreateVideoCollectionLinkInput): Promise<VideoCollectionLink> {
    const db = await getDatabase();
    
    // Check if link already exists
    const existing = await this.findLink(input.videoEntryId, input.collectionId);
    if (existing) {
      throw new Error('Video is already in this collection');
    }

    // Determine position if not provided
    let position = input.position;
    if (position === undefined) {
      // Get the highest position in this collection and add 1
      const existingLinks = await db.getAllFromIndex('videoCollectionLinks', 'byCollection', input.collectionId);
      position = existingLinks.length > 0 
        ? Math.max(...existingLinks.map(link => link.position)) + 1 
        : 0;
    }

    const link: VideoCollectionLink = {
      videoEntryId: input.videoEntryId,
      collectionId: input.collectionId,
      position,
      addedAt: new Date().toISOString()
    };

    await db.add('videoCollectionLinks', link);
    
    // Update the video entry's collections array for quick access
    await this.updateVideoCollectionsList(input.videoEntryId);
    
    return link;
  }

  /**
   * Remove video from collection
   */
  async removeVideoFromCollection(videoEntryId: string, collectionId: string): Promise<boolean> {
    const db = await getDatabase();
    
    const existing = await this.findLink(videoEntryId, collectionId);
    if (!existing) {
      return false;
    }

    await db.delete('videoCollectionLinks', [videoEntryId, collectionId]);
    
    // Update the video entry's collections array
    await this.updateVideoCollectionsList(videoEntryId);
    
    return true;
  }

  /**
   * Find specific link
   */
  async findLink(videoEntryId: string, collectionId: string): Promise<VideoCollectionLink | null> {
    const db = await getDatabase();
    const link = await db.get('videoCollectionLinks', [videoEntryId, collectionId]);
    return link || null;
  }

  /**
   * Get all collections for a video
   */
  async getCollectionsForVideo(videoEntryId: string): Promise<VideoCollectionLink[]> {
    const db = await getDatabase();
    const links = await db.getAllFromIndex('videoCollectionLinks', 'byVideoEntry', videoEntryId);
    
    // Sort by position
    return links.sort((a, b) => a.position - b.position);
  }

  /**
   * Get all videos in a collection
   */
  async getVideosInCollection(collectionId: string, sortBy: 'position' | 'addedAt' = 'position'): Promise<VideoCollectionLink[]> {
    const db = await getDatabase();
    const links = await db.getAllFromIndex('videoCollectionLinks', 'byCollection', collectionId);
    
    // Sort by requested field
    if (sortBy === 'position') {
      return links.sort((a, b) => a.position - b.position);
    } else {
      return links.sort((a, b) => 
        new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
      );
    }
  }

  /**
   * Reorder videos in collection
   */
  async reorderVideosInCollection(
    collectionId: string, 
    videoOrder: string[]
  ): Promise<VideoCollectionLink[]> {
    const db = await getDatabase();
    const tx = db.transaction('videoCollectionLinks', 'readwrite');
    
    const updatedLinks: VideoCollectionLink[] = [];
    
    for (let i = 0; i < videoOrder.length; i++) {
      const videoEntryId = videoOrder[i];
      const link = await tx.store.get([videoEntryId, collectionId]);
      
      if (link) {
        link.position = i;
        await tx.store.put(link);
        updatedLinks.push(link);
      }
    }
    
    await tx.done;
    
    // Update all affected video entries' collections arrays
    for (const videoId of videoOrder) {
      await this.updateVideoCollectionsList(videoId);
    }
    
    return updatedLinks;
  }

  /**
   * Move video to different position within collection
   */
  async moveVideoInCollection(
    videoEntryId: string, 
    collectionId: string, 
    newPosition: number
  ): Promise<VideoCollectionLink[]> {
    // Get all videos in collection
    const allLinks = await this.getVideosInCollection(collectionId, 'position');
    
    // Find the video being moved
    const videoIndex = allLinks.findIndex(link => link.videoEntryId === videoEntryId);
    if (videoIndex === -1) {
      throw new Error('Video not found in collection');
    }
    
    // Remove video from current position and insert at new position
    const [movedVideo] = allLinks.splice(videoIndex, 1);
    allLinks.splice(newPosition, 0, movedVideo);
    
    // Update positions for all videos
    const videoOrder = allLinks.map(link => link.videoEntryId);
    return this.reorderVideosInCollection(collectionId, videoOrder);
  }

  /**
   * Get collection membership counts
   */
  async getVideoCollectionCounts(): Promise<Map<string, number>> {
    const db = await getDatabase();
    const allLinks = await db.getAll('videoCollectionLinks');
    
    const counts = new Map<string, number>();
    for (const link of allLinks) {
      const currentCount = counts.get(link.videoEntryId) || 0;
      counts.set(link.videoEntryId, currentCount + 1);
    }
    
    return counts;
  }

  /**
   * Update a video entry's collections array for quick access
   */
  private async updateVideoCollectionsList(videoEntryId: string): Promise<void> {
    const db = await getDatabase();
    
    // Get video entry
    const videoEntry = await db.get('videoEntries', videoEntryId);
    if (!videoEntry) {
      return;
    }
    
    // Get all collection IDs for this video
    const links = await this.getCollectionsForVideo(videoEntryId);
    const collectionIds = links.map(link => link.collectionId);
    
    // Update video entry
    videoEntry.collections = collectionIds;
    videoEntry.updatedAt = new Date().toISOString();
    videoEntry.syncState = 'dirty';
    
    await db.put('videoEntries', videoEntry);
  }

  /**
   * Bulk add videos to collection
   */
  async addVideosToCollection(videoEntryIds: string[], collectionId: string): Promise<VideoCollectionLink[]> {
    const db = await getDatabase();
    const tx = db.transaction(['videoCollectionLinks', 'videoEntries'], 'readwrite');
    
    // Get current max position in collection
    const existingLinks = await tx.objectStore('videoCollectionLinks')
      .index('byCollection')
      .getAll(collectionId);
    let nextPosition = existingLinks.length > 0 
      ? Math.max(...existingLinks.map(link => link.position)) + 1 
      : 0;
    
    const newLinks: VideoCollectionLink[] = [];
    
    for (const videoEntryId of videoEntryIds) {
      // Check if link already exists
      const existing = await tx.objectStore('videoCollectionLinks')
        .get([videoEntryId, collectionId]);
      
      if (!existing) {
        const link: VideoCollectionLink = {
          videoEntryId,
          collectionId,
          position: nextPosition++,
          addedAt: new Date().toISOString()
        };
        
        await tx.objectStore('videoCollectionLinks').add(link);
        newLinks.push(link);
      }
    }
    
    await tx.done;
    
    // Update all affected video entries' collections arrays
    for (const videoId of videoEntryIds) {
      await this.updateVideoCollectionsList(videoId);
    }
    
    return newLinks;
  }

  /**
   * Remove all videos from collection
   */
  async removeAllVideosFromCollection(collectionId: string): Promise<number> {
    const db = await getDatabase();
    const tx = db.transaction(['videoCollectionLinks', 'videoEntries'], 'readwrite');
    
    // Get all videos in collection
    const links = await tx.objectStore('videoCollectionLinks')
      .index('byCollection')
      .getAll(collectionId);
    
    const videoIds = links.map(link => link.videoEntryId);
    
    // Delete all links
    for (const link of links) {
      await tx.objectStore('videoCollectionLinks')
        .delete([link.videoEntryId, link.collectionId]);
    }
    
    await tx.done;
    
    // Update all affected video entries
    for (const videoId of videoIds) {
      await this.updateVideoCollectionsList(videoId);
    }
    
    return links.length;
  }
}

// Singleton instance
export const videoCollectionLinkRepository = new VideoCollectionLinkRepository();