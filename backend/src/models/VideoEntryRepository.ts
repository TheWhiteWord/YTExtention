/**
 * VideoEntry Repository
 * CRUD operations for video entries with proper indexing and deduplication
 */

import { v4 as uuid } from 'uuid';
import { getDatabase, VideoEntry } from '../services/database.js';

export interface CreateVideoEntryInput {
  youtubeId: string;
  canonicalUrl: string;
  title: string;
  channelTitle: string;
  description: string;
  publishedAt: string;
  durationSeconds: number;
  thumbnailUrl: string;
  tags?: string[];
  notes?: string;
}

export interface UpdateVideoEntryInput {
  title?: string;
  channelTitle?: string;
  description?: string;
  thumbnailUrl?: string;
  tags?: string[];
  notes?: string;
  watchStatus?: 'unwatched' | 'in-progress' | 'watched';
  watchPercent?: number;
  lastWatchedAt?: string | null;
  insightBundleId?: string | null;
}

export class VideoEntryRepository {
  /**
   * Create a new video entry
   */
  async create(input: CreateVideoEntryInput): Promise<VideoEntry> {
    const db = await getDatabase();
    
    // Check for existing entry with same YouTube ID
    const existing = await this.findByYoutubeId(input.youtubeId);
    if (existing) {
      throw new Error(`Video with YouTube ID ${input.youtubeId} already exists`);
    }

    const now = new Date().toISOString();
    const videoEntry: VideoEntry = {
      videoEntryId: uuid(),
      youtubeId: input.youtubeId,
      canonicalUrl: input.canonicalUrl,
      title: input.title,
      channelTitle: input.channelTitle,
      description: input.description.length > 10000 
        ? input.description.substring(0, 10000) 
        : input.description,
      publishedAt: input.publishedAt,
      durationSeconds: input.durationSeconds,
      thumbnailUrl: input.thumbnailUrl,
      tags: input.tags ? input.tags.map(tag => tag.toLowerCase()) : [],
      collections: [], // Will be populated via VideoCollectionLink
      notes: input.notes || '',
      watchStatus: 'unwatched',
      watchPercent: 0,
      lastWatchedAt: null,
      insightBundleId: null,
      createdAt: now,
      updatedAt: now,
      syncState: 'dirty'
    };

    await db.add('videoEntries', videoEntry);
    return videoEntry;
  }

  /**
   * Find video entry by ID
   */
  async findById(videoEntryId: string): Promise<VideoEntry | null> {
    const db = await getDatabase();
    const entry = await db.get('videoEntries', videoEntryId);
    return entry || null;
  }

  /**
   * Find video entry by YouTube ID (for deduplication)
   */
  async findByYoutubeId(youtubeId: string): Promise<VideoEntry | null> {
    const db = await getDatabase();
    const entry = await db.getFromIndex('videoEntries', 'byYoutubeId', youtubeId);
    return entry || null;
  }

  /**
   * Get all video entries with optional filtering
   */
  async findAll(options?: {
    watchStatus?: 'unwatched' | 'in-progress' | 'watched';
    limit?: number;
    orderBy?: 'updatedAt' | 'createdAt';
    ascending?: boolean;
  }): Promise<VideoEntry[]> {
    const db = await getDatabase();
    
    let cursor;
    if (options?.watchStatus) {
      cursor = await db.getAllFromIndex(
        'videoEntries', 
        'byWatchStatus', 
        options.watchStatus,
        options?.limit
      );
    } else {
      cursor = await db.getAll('videoEntries', undefined, options?.limit);
    }

    // Sort results if requested
    if (options?.orderBy) {
      cursor.sort((a, b) => {
        const aValue = a[options.orderBy!];
        const bValue = b[options.orderBy!];
        const comparison = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
        return options.ascending ? comparison : -comparison;
      });
    }

    return cursor;
  }

  /**
   * Search video entries by text
   */
  async search(query: string, limit = 50): Promise<VideoEntry[]> {
    const db = await getDatabase();
    const allEntries = await db.getAll('videoEntries');
    
    const searchTerms = query.toLowerCase().split(' ');
    
    return allEntries
      .filter(entry => {
        const searchableText = [
          entry.title,
          entry.channelTitle,
          entry.description,
          ...entry.tags,
          entry.notes
        ].join(' ').toLowerCase();
        
        return searchTerms.every(term => searchableText.includes(term));
      })
      .slice(0, limit);
  }

  /**
   * Update video entry
   */
  async update(videoEntryId: string, updates: UpdateVideoEntryInput): Promise<VideoEntry> {
    const db = await getDatabase();
    
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`VideoEntry with ID ${videoEntryId} not found`);
    }

    const updatedEntry: VideoEntry = {
      ...existing,
      ...updates,
      tags: updates.tags ? updates.tags.map(tag => tag.toLowerCase()) : existing.tags,
      updatedAt: new Date().toISOString(),
      syncState: 'dirty'
    };

    await db.put('videoEntries', updatedEntry);
    return updatedEntry;
  }

  /**
   * Update watch progress
   */
  async updateWatchProgress(
    videoEntryId: string, 
    watchPercent: number
  ): Promise<VideoEntry> {
    // Determine watch status based on percentage thresholds
    let watchStatus: 'unwatched' | 'in-progress' | 'watched';
    if (watchPercent < 10) {
      watchStatus = 'unwatched';
    } else if (watchPercent >= 90) {
      watchStatus = 'watched';
    } else {
      watchStatus = 'in-progress';
    }

    return this.update(videoEntryId, {
      watchPercent: Math.min(100, Math.max(0, watchPercent)),
      watchStatus,
      lastWatchedAt: new Date().toISOString()
    });
  }

  /**
   * Get recent entries by last updated
   */
  async getRecentlyUpdated(limit = 20): Promise<VideoEntry[]> {
    const db = await getDatabase();
    const entries = await db.getAllFromIndex('videoEntries', 'byUpdatedAt', undefined, limit);
    
    // Sort by updatedAt descending (most recent first)
    return entries.sort((a, b) => 
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  /**
   * Delete video entry
   */
  async delete(videoEntryId: string): Promise<boolean> {
    const db = await getDatabase();
    
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      return false;
    }

    // Use transaction to ensure consistency
    const tx = db.transaction(['videoEntries', 'videoCollectionLinks', 'insightBundles', 'refreshLedger'], 'readwrite');
    
    try {
      // Delete the video entry
      await tx.objectStore('videoEntries').delete(videoEntryId);
      
      // Delete related collection links
      const linkCursor = await tx.objectStore('videoCollectionLinks').index('byVideoEntry').openCursor(videoEntryId);
      while (linkCursor) {
        await linkCursor.delete();
        await linkCursor.continue();
      }
      
      // Delete related insight bundles
      const insightCursor = await tx.objectStore('insightBundles').index('byVideoEntry').openCursor(videoEntryId);
      while (insightCursor) {
        await insightCursor.delete();
        await insightCursor.continue();
      }
      
      // Delete refresh ledger entries
      const refreshCursor = await tx.objectStore('refreshLedger').index('byVideoEntry').openCursor(videoEntryId);
      while (refreshCursor) {
        await refreshCursor.delete();
        await refreshCursor.continue();
      }
      
      await tx.done;
      return true;
    } catch (error) {
      console.error('Failed to delete video entry:', error);
      return false;
    }
  }

  /**
   * Mark entries as clean after sync
   */
  async markClean(videoEntryIds: string[]): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('videoEntries', 'readwrite');
    
    for (const id of videoEntryIds) {
      const entry = await tx.store.get(id);
      if (entry) {
        entry.syncState = 'clean';
        await tx.store.put(entry);
      }
    }
    
    await tx.done;
  }

  /**
   * Get entries that need sync
   */
  async getDirtyEntries(): Promise<VideoEntry[]> {
    const db = await getDatabase();
    const allEntries = await db.getAll('videoEntries');
    return allEntries.filter(entry => entry.syncState === 'dirty');
  }
}

// Singleton instance
export const videoEntryRepository = new VideoEntryRepository();