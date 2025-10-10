/**
 * Duplicate Detection Service
 * Prevents duplicate video saves and allows entry updates
 * Task 10: Duplicate Detection and Merge
 */

import { 
  videoEntryRepository,
  collectionRepository,
  videoCollectionLinkRepository,
  type VideoEntry,
  type UpdateVideoEntryInput
} from '../models/index';

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  existingVideo?: VideoEntry;
  shouldUpdate: boolean;
  mergeStrategy?: 'append-notes' | 'replace-notes' | 'merge-tags' | 'add-collections';
}

export interface MergeRequest {
  existingVideoId: string;
  newNotes?: string;
  newTags?: string[];
  newCollections?: string[];
  mergeStrategy: 'append' | 'replace' | 'merge';
}

export interface MergeResult {
  videoEntryId: string;
  updatedFields: string[];
  addedToCollections: string[];
  mergedTags: string[];
  finalNotes: string;
}

export class DuplicateDetectionService {
  
  /**
   * Check if a video already exists and determine merge strategy
   */
  async checkForDuplicate(youtubeId: string): Promise<DuplicateCheckResult> {
    try {
      const existingVideo = await videoEntryRepository.findByYoutubeId(youtubeId);
      
      if (!existingVideo) {
        return {
          isDuplicate: false,
          shouldUpdate: false
        };
      }

      // Video exists - recommend update/merge strategy based on existing data
      const mergeStrategy = this.determineMergeStrategy(existingVideo);
      
      return {
        isDuplicate: true,
        existingVideo,
        shouldUpdate: true,
        mergeStrategy
      };
    } catch (error) {
      console.error('Duplicate check failed:', error);
      return {
        isDuplicate: false,
        shouldUpdate: false
      };
    }
  }

  /**
   * Merge new data with existing video entry
   */
  async mergeVideoData(request: MergeRequest): Promise<MergeResult> {
    try {
      const existingVideo = await videoEntryRepository.findById(request.existingVideoId);
      if (!existingVideo) {
        throw new Error('Existing video not found');
      }

      const updatedFields: string[] = [];
      let finalNotes = existingVideo.notes || '';
      let mergedTags = [...(existingVideo.tags || [])];
      const addedToCollections: string[] = [];

      // Merge notes based on strategy
      if (request.newNotes) {
        if (request.mergeStrategy === 'append') {
          finalNotes = this.appendNotes(existingVideo.notes, request.newNotes);
        } else if (request.mergeStrategy === 'replace') {
          finalNotes = request.newNotes;
        } else if (request.mergeStrategy === 'merge') {
          finalNotes = this.intelligentNoteMerge(existingVideo.notes, request.newNotes);
        }
        updatedFields.push('notes');
      }

      // Merge tags
      if (request.newTags && request.newTags.length > 0) {
        const normalizedNewTags = request.newTags.map(tag => tag.toLowerCase().trim());
        const existingNormalizedTags = (existingVideo.tags || []).map(tag => tag.toLowerCase());
        
        // Add only unique tags
        for (const newTag of normalizedNewTags) {
          if (!existingNormalizedTags.includes(newTag)) {
            mergedTags.push(newTag);
          }
        }
        
        if (mergedTags.length !== (existingVideo.tags || []).length) {
          updatedFields.push('tags');
        }
      }

      // Update the video entry
      if (updatedFields.length > 0) {
        const updateData: UpdateVideoEntryInput = {
          notes: finalNotes,
          tags: mergedTags
        };

        await videoEntryRepository.update(request.existingVideoId, updateData);
      }

      // Add to new collections if specified
      if (request.newCollections && request.newCollections.length > 0) {
        for (const collectionName of request.newCollections) {
          const added = await this.addToCollectionIfNotExists(
            request.existingVideoId, 
            collectionName
          );
          if (added) {
            addedToCollections.push(collectionName);
          }
        }
      }

      return {
        videoEntryId: request.existingVideoId,
        updatedFields,
        addedToCollections,
        mergedTags,
        finalNotes
      };

    } catch (error) {
      console.error('Video merge failed:', error);
      throw new Error(`Failed to merge video data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Check if video exists in a specific collection
   */
  async isVideoInCollection(videoEntryId: string, collectionName: string): Promise<boolean> {
    try {
      const collection = await collectionRepository.findByName(collectionName);
      if (!collection) {
        return false;
      }

      const link = await videoCollectionLinkRepository.findLink(
        videoEntryId,
        collection.collectionId
      );

      return link !== null;
    } catch (error) {
      console.warn('Error checking video in collection:', error);
      return false;
    }
  }

  /**
   * Get duplicate videos by URL patterns (for advanced duplicate detection)
   */
  async findPotentialDuplicates(
    title: string,
    channelTitle: string,
    duration?: number
  ): Promise<VideoEntry[]> {
    try {
      // Simple fuzzy matching - could be enhanced with more sophisticated algorithms
      const allVideos = await videoEntryRepository.search('', 1000);
      
      const potentialDuplicates: VideoEntry[] = [];
      
      for (const video of allVideos) {
        const titleSimilarity = this.calculateStringSimilarity(title, video.title);
        const channelMatch = channelTitle.toLowerCase() === video.channelTitle.toLowerCase();
        
        // Consider it a potential duplicate if:
        // 1. Same channel and very similar title (> 80% similarity)
        // 2. Same channel and same duration (within 10 seconds)
        if (channelMatch && (
          titleSimilarity > 0.8 || 
          (duration && Math.abs((video.durationSeconds || 0) - duration) <= 10)
        )) {
          potentialDuplicates.push(video);
        }
      }

      return potentialDuplicates;
    } catch (error) {
      console.error('Error finding potential duplicates:', error);
      return [];
    }
  }

  /**
   * Remove duplicate video (merge into another one)
   */
  async removeDuplicate(
    duplicateVideoId: string,
    targetVideoId: string
  ): Promise<void> {
    try {
      const duplicateVideo = await videoEntryRepository.findById(duplicateVideoId);
      const targetVideo = await videoEntryRepository.findById(targetVideoId);
      
      if (!duplicateVideo || !targetVideo) {
        throw new Error('One or both videos not found');
      }

      // Merge data from duplicate into target
      await this.mergeVideoData({
        existingVideoId: targetVideoId,
        newNotes: duplicateVideo.notes,
        newTags: duplicateVideo.tags,
        mergeStrategy: 'append'
      });

      // Move collections from duplicate to target  
      const duplicateLinks = await videoCollectionLinkRepository.getCollectionsForVideo(duplicateVideoId);
      for (const link of duplicateLinks) {
        const collection = await collectionRepository.findById(link.collectionId);
        if (collection) {
          await this.addToCollectionIfNotExists(targetVideoId, collection.name);
        }
      }

      // Delete the duplicate video
      await videoEntryRepository.delete(duplicateVideoId);

    } catch (error) {
      console.error('Error removing duplicate:', error);
      throw new Error(`Failed to remove duplicate: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Determine the best merge strategy based on existing video data
   */
  private determineMergeStrategy(existingVideo: VideoEntry): 'append-notes' | 'replace-notes' | 'merge-tags' | 'add-collections' {
    // Simple heuristics - could be enhanced with user preferences
    if (!existingVideo.notes || existingVideo.notes.trim().length === 0) {
      return 'replace-notes';
    }
    
    if ((existingVideo.tags || []).length < 3) {
      return 'merge-tags';
    }
    
    return 'append-notes';
  }

  /**
   * Append new notes to existing notes with proper formatting
   */
  private appendNotes(existingNotes: string | undefined, newNotes: string): string {
    if (!existingNotes || existingNotes.trim().length === 0) {
      return newNotes;
    }
    
    // Add timestamp and separator for clarity
    const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    return `${existingNotes}\n\n--- Added ${timestamp} ---\n${newNotes}`;
  }

  /**
   * Intelligent merge of notes (remove duplicates, organize by themes)
   */
  private intelligentNoteMerge(existingNotes: string | undefined, newNotes: string): string {
    if (!existingNotes || existingNotes.trim().length === 0) {
      return newNotes;
    }

    // Simple deduplication - split by sentences and remove duplicates
    const existingSentences = existingNotes.split(/[.!?]+/).map(s => s.trim().toLowerCase());
    const newSentences = newNotes.split(/[.!?]+/).map(s => s.trim());
    
    const uniqueNewSentences = newSentences.filter(sentence => {
      const normalized = sentence.trim().toLowerCase();
      return normalized.length > 0 && !existingSentences.includes(normalized);
    });

    if (uniqueNewSentences.length === 0) {
      return existingNotes; // No new unique content
    }

    return `${existingNotes}\n\n${uniqueNewSentences.join('. ')}`;
  }

  /**
   * Add video to collection only if it's not already there
   */
  private async addToCollectionIfNotExists(
    videoEntryId: string, 
    collectionName: string
  ): Promise<boolean> {
    try {
      const isAlreadyInCollection = await this.isVideoInCollection(videoEntryId, collectionName);
      if (isAlreadyInCollection) {
        return false;
      }

      // Find or create collection
      let collection = await collectionRepository.findByName(collectionName);
      if (!collection) {
        collection = await collectionRepository.create({
          name: collectionName,
          description: `Auto-created collection for ${collectionName}`,
          color: this.generateCollectionColor(collectionName)
        });
      }

      // Add to collection
      await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId,
        collectionId: collection.collectionId
      });

      return true;
    } catch (error) {
      console.warn(`Failed to add video to collection ${collectionName}:`, error);
      return false;
    }
  }

  /**
   * Calculate string similarity using simple algorithm
   */
  private calculateStringSimilarity(str1: string, str2: string): number {
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();
    
    if (s1 === s2) return 1.0;
    if (s1.length === 0 || s2.length === 0) return 0.0;

    // Simple Jaccard similarity with word sets
    const words1 = new Set(s1.split(/\s+/));
    const words2 = new Set(s2.split(/\s+/));
    
    const intersection = new Set([...words1].filter(word => words2.has(word)));
    const union = new Set([...words1, ...words2]);
    
    return intersection.size / union.size;
  }

  /**
   * Generate consistent color for collection names
   */
  private generateCollectionColor(name: string): string {
    const colors = [
      '#3B82F6', '#10B981', '#F59E0B', '#EF4444',
      '#8B5CF6', '#06B6D4', '#F97316', '#84CC16'
    ];
    
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    return colors[Math.abs(hash) % colors.length];
  }
}