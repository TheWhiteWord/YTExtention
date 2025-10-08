/**
 * Collection Repository
 * CRUD operations for collections with name uniqueness enforcement
 */

import { v4 as uuid } from 'uuid';
import { getDatabase, Collection } from '../services/database.js';

export interface CreateCollectionInput {
  name: string;
  description?: string;
  color?: string;
  sortOrder?: 'manual' | 'recent' | 'title';
}

export interface UpdateCollectionInput {
  name?: string;
  description?: string;
  color?: string;
  sortOrder?: 'manual' | 'recent' | 'title';
}

export class CollectionRepository {
  /**
   * Create a new collection
   */
  async create(input: CreateCollectionInput): Promise<Collection> {
    const db = await getDatabase();
    
    // Check for existing collection with same name (case-insensitive)
    const existing = await this.findByName(input.name);
    if (existing) {
      throw new Error(`Collection with name "${input.name}" already exists`);
    }

    const now = new Date().toISOString();
    const collection: Collection = {
      collectionId: uuid(),
      name: input.name.trim(),
      description: input.description?.trim() || '',
      color: input.color || '#3B82F6', // Default blue
      sortOrder: input.sortOrder || 'recent',
      createdAt: now,
      updatedAt: now,
      syncState: 'dirty'
    };

    await db.add('collections', collection);
    return collection;
  }

  /**
   * Find collection by ID
   */
  async findById(collectionId: string): Promise<Collection | null> {
    const db = await getDatabase();
    const collection = await db.get('collections', collectionId);
    return collection || null;
  }

  /**
   * Find collection by name (case-insensitive)
   */
  async findByName(name: string): Promise<Collection | null> {
    const db = await getDatabase();
    const normalizedName = name.toLowerCase().trim();
    
    // Get from index (this only works if we store lowercase names in index)
    // For now, we'll search through all collections
    const allCollections = await db.getAll('collections');
    const found = allCollections.find(
      collection => collection.name.toLowerCase() === normalizedName
    );
    
    return found || null;
  }

  /**
   * Get all collections
   */
  async findAll(orderBy: 'name' | 'createdAt' | 'updatedAt' = 'name'): Promise<Collection[]> {
    const db = await getDatabase();
    const collections = await db.getAll('collections');
    
    // Sort collections
    collections.sort((a, b) => {
      switch (orderBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'createdAt':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'updatedAt':
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        default:
          return 0;
      }
    });

    return collections;
  }

  /**
   * Search collections by name or description
   */
  async search(query: string): Promise<Collection[]> {
    const db = await getDatabase();
    const allCollections = await db.getAll('collections');
    const searchTerms = query.toLowerCase().split(' ');
    
    return allCollections.filter(collection => {
      const searchableText = [
        collection.name,
        collection.description
      ].join(' ').toLowerCase();
      
      return searchTerms.every(term => searchableText.includes(term));
    });
  }

  /**
   * Update collection
   */
  async update(collectionId: string, updates: UpdateCollectionInput): Promise<Collection> {
    const db = await getDatabase();
    
    const existing = await this.findById(collectionId);
    if (!existing) {
      throw new Error(`Collection with ID ${collectionId} not found`);
    }

    // Check name uniqueness if name is being updated
    if (updates.name && updates.name.toLowerCase().trim() !== existing.name.toLowerCase()) {
      const nameExists = await this.findByName(updates.name);
      if (nameExists) {
        throw new Error(`Collection with name "${updates.name}" already exists`);
      }
    }

    const updatedCollection: Collection = {
      ...existing,
      ...updates,
      name: updates.name?.trim() || existing.name,
      description: updates.description?.trim() ?? existing.description,
      updatedAt: new Date().toISOString(),
      syncState: 'dirty'
    };

    await db.put('collections', updatedCollection);
    return updatedCollection;
  }

  /**
   * Delete collection and its video links
   */
  async delete(collectionId: string): Promise<boolean> {
    const db = await getDatabase();
    
    const existing = await this.findById(collectionId);
    if (!existing) {
      return false;
    }

    // Use transaction to ensure consistency
    const tx = db.transaction(['collections', 'videoCollectionLinks'], 'readwrite');
    
    try {
      // Delete the collection
      await tx.objectStore('collections').delete(collectionId);
      
      // Delete all video-collection links for this collection
      const linkCursor = await tx.objectStore('videoCollectionLinks')
        .index('byCollection')
        .openCursor(collectionId);
      
      while (linkCursor) {
        await linkCursor.delete();
        await linkCursor.continue();
      }
      
      await tx.done;
      return true;
    } catch (error) {
      console.error('Failed to delete collection:', error);
      return false;
    }
  }

  /**
   * Get collection statistics
   */
  async getStats(collectionId: string): Promise<{
    videoCount: number;
    totalDuration: number;
    watchedCount: number;
    inProgressCount: number;
  } | null> {
    const db = await getDatabase();
    
    const collection = await this.findById(collectionId);
    if (!collection) {
      return null;
    }

    // Get all video IDs in this collection
    const links = await db.getAllFromIndex('videoCollectionLinks', 'byCollection', collectionId);
    const videoIds = links.map(link => link.videoEntryId);
    
    if (videoIds.length === 0) {
      return {
        videoCount: 0,
        totalDuration: 0,
        watchedCount: 0,
        inProgressCount: 0
      };
    }

    // Get video details
    const videos = await Promise.all(
      videoIds.map(id => db.get('videoEntries', id))
    );
    const validVideos = videos.filter(Boolean);

    return {
      videoCount: validVideos.length,
      totalDuration: validVideos.reduce((sum, video) => sum + (video?.durationSeconds || 0), 0),
      watchedCount: validVideos.filter(video => video?.watchStatus === 'watched').length,
      inProgressCount: validVideos.filter(video => video?.watchStatus === 'in-progress').length
    };
  }

  /**
   * Mark collections as clean after sync
   */
  async markClean(collectionIds: string[]): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('collections', 'readwrite');
    
    for (const id of collectionIds) {
      const collection = await tx.store.get(id);
      if (collection) {
        collection.syncState = 'clean';
        await tx.store.put(collection);
      }
    }
    
    await tx.done;
  }

  /**
   * Get collections that need sync
   */
  async getDirtyCollections(): Promise<Collection[]> {
    const db = await getDatabase();
    const allCollections = await db.getAll('collections');
    return allCollections.filter(collection => collection.syncState === 'dirty');
  }
}

// Singleton instance
export const collectionRepository = new CollectionRepository();