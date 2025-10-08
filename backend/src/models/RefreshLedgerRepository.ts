/**
 * RefreshLedger Repository
 * Manages AI insight refresh quota tracking (3 per hour per video)
 */

import { getDatabase, RefreshLedger } from '../services/database.js';

export class RefreshLedgerRepository {
  /**
   * Record a refresh attempt
   */
  async recordRefresh(videoEntryId: string): Promise<RefreshLedger> {
    const db = await getDatabase();
    const now = new Date();
    const windowStart = this.getWindowStart(now);
    
    // Try to get existing ledger entry for this window
    const existing = await db.get('refreshLedger', [videoEntryId, windowStart]);
    
    if (existing) {
      // Increment count
      existing.refreshCount += 1;
      existing.lastRefreshAt = now.toISOString();
      await db.put('refreshLedger', existing);
      return existing;
    } else {
      // Create new ledger entry
      const ledgerEntry: RefreshLedger = {
        videoEntryId,
        windowStart,
        refreshCount: 1,
        lastRefreshAt: now.toISOString()
      };
      
      await db.add('refreshLedger', ledgerEntry);
      return ledgerEntry;
    }
  }

  /**
   * Check if refresh is allowed for a video
   */
  async canRefresh(videoEntryId: string, maxRefreshesPerHour = 3): Promise<{
    allowed: boolean;
    currentCount: number;
    windowStart: string;
    nextAllowedAt?: string;
  }> {
    const db = await getDatabase();
    const now = new Date();
    const windowStart = this.getWindowStart(now);
    
    const ledgerEntry = await db.get('refreshLedger', [videoEntryId, windowStart]);
    const currentCount = ledgerEntry?.refreshCount || 0;
    const allowed = currentCount < maxRefreshesPerHour;
    
    let nextAllowedAt: string | undefined;
    if (!allowed) {
      // Calculate when next refresh is allowed (next hour window)
      const nextWindow = new Date(windowStart);
      nextWindow.setHours(nextWindow.getHours() + 1);
      nextAllowedAt = nextWindow.toISOString();
    }
    
    return {
      allowed,
      currentCount,
      windowStart,
      nextAllowedAt
    };
  }

  /**
   * Get refresh history for a video
   */
  async getRefreshHistory(videoEntryId: string, hoursBack = 24): Promise<RefreshLedger[]> {
    const db = await getDatabase();
    const allEntries = await db.getAllFromIndex('refreshLedger', 'byVideoEntry', videoEntryId);
    
    // Filter to recent entries
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hoursBack);
    const cutoffString = this.getWindowStart(cutoffTime);
    
    return allEntries
      .filter(entry => entry.windowStart >= cutoffString)
      .sort((a, b) => b.windowStart.localeCompare(a.windowStart));
  }

  /**
   * Get current usage for a video in the current hour window
   */
  async getCurrentUsage(videoEntryId: string): Promise<{
    count: number;
    windowStart: string;
    lastRefreshAt: string | null;
  }> {
    const db = await getDatabase();
    const windowStart = this.getWindowStart(new Date());
    
    const ledgerEntry = await db.get('refreshLedger', [videoEntryId, windowStart]);
    
    return {
      count: ledgerEntry?.refreshCount || 0,
      windowStart,
      lastRefreshAt: ledgerEntry?.lastRefreshAt || null
    };
  }

  /**
   * Clean up old ledger entries (older than specified days)
   */
  async cleanupOldEntries(daysToKeep = 7): Promise<number> {
    const db = await getDatabase();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
    const cutoffString = this.getWindowStart(cutoffDate);
    
    const allEntries = await db.getAll('refreshLedger');
    const entriesToDelete = allEntries.filter(entry => entry.windowStart < cutoffString);
    
    const tx = db.transaction('refreshLedger', 'readwrite');
    for (const entry of entriesToDelete) {
      await tx.store.delete([entry.videoEntryId, entry.windowStart]);
    }
    await tx.done;
    
    return entriesToDelete.length;
  }

  /**
   * Get refresh statistics
   */
  async getStats(hoursBack = 24): Promise<{
    totalRefreshes: number;
    uniqueVideos: number;
    averageRefreshesPerVideo: number;
    topRefreshedVideos: Array<{ videoEntryId: string; count: number }>;
  }> {
    const db = await getDatabase();
    const cutoffTime = new Date();
    cutoffTime.setHours(cutoffTime.getHours() - hoursBack);
    const cutoffString = this.getWindowStart(cutoffTime);
    
    const allEntries = await db.getAll('refreshLedger');
    const recentEntries = allEntries.filter(entry => entry.windowStart >= cutoffString);
    
    // Calculate statistics
    const videoRefreshCounts = new Map<string, number>();
    let totalRefreshes = 0;
    
    for (const entry of recentEntries) {
      const currentCount = videoRefreshCounts.get(entry.videoEntryId) || 0;
      videoRefreshCounts.set(entry.videoEntryId, currentCount + entry.refreshCount);
      totalRefreshes += entry.refreshCount;
    }
    
    // Top refreshed videos
    const topRefreshedVideos = Array.from(videoRefreshCounts.entries())
      .map(([videoEntryId, count]) => ({ videoEntryId, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    
    return {
      totalRefreshes,
      uniqueVideos: videoRefreshCounts.size,
      averageRefreshesPerVideo: videoRefreshCounts.size > 0 
        ? Math.round(totalRefreshes / videoRefreshCounts.size * 100) / 100 
        : 0,
      topRefreshedVideos
    };
  }

  /**
   * Reset refresh count for a video (admin function)
   */
  async resetVideoRefreshCount(videoEntryId: string): Promise<void> {
    const db = await getDatabase();
    const allEntries = await db.getAllFromIndex('refreshLedger', 'byVideoEntry', videoEntryId);
    
    const tx = db.transaction('refreshLedger', 'readwrite');
    for (const entry of allEntries) {
      await tx.store.delete([entry.videoEntryId, entry.windowStart]);
    }
    await tx.done;
  }

  /**
   * Get time window start (rounded to hour)
   */
  private getWindowStart(date: Date): string {
    const windowDate = new Date(date);
    windowDate.setMinutes(0, 0, 0); // Round to hour
    return windowDate.toISOString();
  }
}

// Singleton instance
export const refreshLedgerRepository = new RefreshLedgerRepository();