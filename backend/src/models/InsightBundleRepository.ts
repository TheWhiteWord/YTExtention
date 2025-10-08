/**
 * InsightBundle Repository
 * CRUD operations for AI-generated insights with provenance tracking
 */

import { v4 as uuid } from 'uuid';
import { getDatabase, InsightBundle } from '../services/database.js';

export interface CreateInsightBundleInput {
  videoEntryId: string;
  summary: string;
  takeaways: string[];
  relatedTopics: string[];
  relatedVideos: Array<{
    title: string;
    url: string;
    rationale: string;
  }>;
  qaPairs: Array<{
    question: string;
    answer: string;
  }>;
  model: string;
  promptVersion: string;
  latencyMs: number;
  streaming: boolean;
}

export interface UpdateInsightBundleInput {
  summary?: string;
  takeaways?: string[];
  relatedTopics?: string[];
  relatedVideos?: Array<{
    title: string;
    url: string;
    rationale: string;
  }>;
  qaPairs?: Array<{
    question: string;
    answer: string;
  }>;
  model?: string;
  promptVersion?: string;
  latencyMs?: number;
  streaming?: boolean;
}

export class InsightBundleRepository {
  /**
   * Create a new insight bundle
   */
  async create(input: CreateInsightBundleInput): Promise<InsightBundle> {
    const db = await getDatabase();
    
    const insightBundle: InsightBundle = {
      insightBundleId: uuid(),
      videoEntryId: input.videoEntryId,
      summary: input.summary,
      takeaways: input.takeaways,
      relatedTopics: input.relatedTopics,
      relatedVideos: input.relatedVideos,
      qaPairs: input.qaPairs,
      model: input.model,
      promptVersion: input.promptVersion,
      generatedAt: new Date().toISOString(),
      latencyMs: input.latencyMs,
      streaming: input.streaming,
      regenCount: 0
    };

    // Use transaction to update both insight bundle and video entry
    const tx = db.transaction(['insightBundles', 'videoEntries'], 'readwrite');
    
    try {
      // Add insight bundle
      await tx.objectStore('insightBundles').add(insightBundle);
      
      // Update video entry to reference this insight bundle
      const videoEntry = await tx.objectStore('videoEntries').get(input.videoEntryId);
      if (videoEntry) {
        videoEntry.insightBundleId = insightBundle.insightBundleId;
        videoEntry.updatedAt = new Date().toISOString();
        videoEntry.syncState = 'dirty';
        await tx.objectStore('videoEntries').put(videoEntry);
      }
      
      await tx.done;
      return insightBundle;
    } catch (error) {
      console.error('Failed to create insight bundle:', error);
      throw error;
    }
  }

  /**
   * Find insight bundle by ID
   */
  async findById(insightBundleId: string): Promise<InsightBundle | null> {
    const db = await getDatabase();
    const bundle = await db.get('insightBundles', insightBundleId);
    return bundle || null;
  }

  /**
   * Find insight bundle by video entry ID
   */
  async findByVideoEntryId(videoEntryId: string): Promise<InsightBundle | null> {
    const db = await getDatabase();
    const bundle = await db.getFromIndex('insightBundles', 'byVideoEntry', videoEntryId);
    return bundle || null;
  }

  /**
   * Get all insight bundles
   */
  async findAll(options?: {
    limit?: number;
    orderBy?: 'generatedAt';
    ascending?: boolean;
  }): Promise<InsightBundle[]> {
    const db = await getDatabase();
    let bundles = await db.getAll('insightBundles', undefined, options?.limit);

    // Sort if requested
    if (options?.orderBy === 'generatedAt') {
      bundles.sort((a, b) => {
        const comparison = new Date(a.generatedAt).getTime() - new Date(b.generatedAt).getTime();
        return options.ascending ? comparison : -comparison;
      });
    }

    return bundles;
  }

  /**
   * Search insight bundles by content
   */
  async search(query: string, limit = 50): Promise<InsightBundle[]> {
    const db = await getDatabase();
    const allBundles = await db.getAll('insightBundles');
    
    const searchTerms = query.toLowerCase().split(' ');
    
    return allBundles
      .filter(bundle => {
        const searchableText = [
          bundle.summary,
          ...bundle.takeaways,
          ...bundle.relatedTopics,
          ...bundle.qaPairs.map(qa => `${qa.question} ${qa.answer}`)
        ].join(' ').toLowerCase();
        
        return searchTerms.every(term => searchableText.includes(term));
      })
      .slice(0, limit);
  }

  /**
   * Update insight bundle (refresh scenario)
   */
  async update(insightBundleId: string, updates: UpdateInsightBundleInput): Promise<InsightBundle> {
    const db = await getDatabase();
    
    const existing = await this.findById(insightBundleId);
    if (!existing) {
      throw new Error(`InsightBundle with ID ${insightBundleId} not found`);
    }

    const updatedBundle: InsightBundle = {
      ...existing,
      ...updates,
      generatedAt: new Date().toISOString(), // Update generation time on refresh
      regenCount: existing.regenCount + 1
    };

    await db.put('insightBundles', updatedBundle);
    
    // Mark associated video entry as dirty
    const videoEntry = await db.get('videoEntries', existing.videoEntryId);
    if (videoEntry) {
      videoEntry.updatedAt = new Date().toISOString();
      videoEntry.syncState = 'dirty';
      await db.put('videoEntries', videoEntry);
    }
    
    return updatedBundle;
  }

  /**
   * Replace insight bundle (complete refresh)
   */
  async replace(videoEntryId: string, input: CreateInsightBundleInput): Promise<InsightBundle> {
    const db = await getDatabase();
    
    // Check if there's an existing bundle for this video
    const existing = await this.findByVideoEntryId(videoEntryId);
    
    if (existing) {
      // Delete old bundle and create new one
      const tx = db.transaction(['insightBundles', 'videoEntries'], 'readwrite');
      
      try {
        // Delete old bundle
        await tx.objectStore('insightBundles').delete(existing.insightBundleId);
        
        // Create new bundle
        const newBundle: InsightBundle = {
          insightBundleId: uuid(),
          videoEntryId: input.videoEntryId,
          summary: input.summary,
          takeaways: input.takeaways,
          relatedTopics: input.relatedTopics,
          relatedVideos: input.relatedVideos,
          qaPairs: input.qaPairs,
          model: input.model,
          promptVersion: input.promptVersion,
          generatedAt: new Date().toISOString(),
          latencyMs: input.latencyMs,
          streaming: input.streaming,
          regenCount: existing.regenCount + 1
        };
        
        await tx.objectStore('insightBundles').add(newBundle);
        
        // Update video entry reference
        const videoEntry = await tx.objectStore('videoEntries').get(videoEntryId);
        if (videoEntry) {
          videoEntry.insightBundleId = newBundle.insightBundleId;
          videoEntry.updatedAt = new Date().toISOString();
          videoEntry.syncState = 'dirty';
          await tx.objectStore('videoEntries').put(videoEntry);
        }
        
        await tx.done;
        return newBundle;
      } catch (error) {
        console.error('Failed to replace insight bundle:', error);
        throw error;
      }
    } else {
      // No existing bundle, just create new one
      return this.create(input);
    }
  }

  /**
   * Delete insight bundle
   */
  async delete(insightBundleId: string): Promise<boolean> {
    const db = await getDatabase();
    
    const existing = await this.findById(insightBundleId);
    if (!existing) {
      return false;
    }

    const tx = db.transaction(['insightBundles', 'videoEntries'], 'readwrite');
    
    try {
      // Delete insight bundle
      await tx.objectStore('insightBundles').delete(insightBundleId);
      
      // Update video entry to remove reference
      const videoEntry = await tx.objectStore('videoEntries').get(existing.videoEntryId);
      if (videoEntry && videoEntry.insightBundleId === insightBundleId) {
        videoEntry.insightBundleId = null;
        videoEntry.updatedAt = new Date().toISOString();
        videoEntry.syncState = 'dirty';
        await tx.objectStore('videoEntries').put(videoEntry);
      }
      
      await tx.done;
      return true;
    } catch (error) {
      console.error('Failed to delete insight bundle:', error);
      return false;
    }
  }

  /**
   * Get insight statistics
   */
  async getStats(): Promise<{
    totalBundles: number;
    averageLatency: number;
    modelUsage: Map<string, number>;
    streamingUsage: { streaming: number; nonStreaming: number };
  }> {
    const db = await getDatabase();
    const allBundles = await db.getAll('insightBundles');
    
    if (allBundles.length === 0) {
      return {
        totalBundles: 0,
        averageLatency: 0,
        modelUsage: new Map(),
        streamingUsage: { streaming: 0, nonStreaming: 0 }
      };
    }

    const modelUsage = new Map<string, number>();
    let totalLatency = 0;
    let streamingCount = 0;
    let nonStreamingCount = 0;

    for (const bundle of allBundles) {
      // Model usage
      const currentCount = modelUsage.get(bundle.model) || 0;
      modelUsage.set(bundle.model, currentCount + 1);
      
      // Latency
      totalLatency += bundle.latencyMs;
      
      // Streaming usage
      if (bundle.streaming) {
        streamingCount++;
      } else {
        nonStreamingCount++;
      }
    }

    return {
      totalBundles: allBundles.length,
      averageLatency: Math.round(totalLatency / allBundles.length),
      modelUsage,
      streamingUsage: { 
        streaming: streamingCount, 
        nonStreaming: nonStreamingCount 
      }
    };
  }

  /**
   * Get bundles by model
   */
  async findByModel(model: string): Promise<InsightBundle[]> {
    const db = await getDatabase();
    const allBundles = await db.getAll('insightBundles');
    return allBundles.filter(bundle => bundle.model === model);
  }

  /**
   * Get recently generated bundles
   */
  async getRecentlyGenerated(limit = 10): Promise<InsightBundle[]> {
    const db = await getDatabase();
    const allBundles = await db.getAll('insightBundles');
    
    return allBundles
      .sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime())
      .slice(0, limit);
  }
}

// Singleton instance
export const insightBundleRepository = new InsightBundleRepository();