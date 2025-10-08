/**
 * SyncProfile Repository
 * Manages cloud sync configuration and status
 */

import { v4 as uuid } from 'uuid';
import { getDatabase, SyncProfile } from '../services/database.js';

export interface CreateSyncProfileInput {
  provider: 'google-drive' | 'dropbox';
  status?: 'disabled' | 'manual-only' | 'scheduled';
  schedule?: {
    cadence: 'daily' | 'weekly';
    nextRunAt: string;
  } | null;
  scopesGranted?: string[];
}

export interface UpdateSyncProfileInput {
  status?: 'disabled' | 'manual-only' | 'scheduled';
  schedule?: {
    cadence: 'daily' | 'weekly';
    nextRunAt: string;
  } | null;
  lastSyncAt?: string | null;
  lastSyncResult?: 'success' | 'warning' | 'error' | null;
  scopesGranted?: string[];
  remoteFileId?: string | null;
}

export class SyncProfileRepository {
  /**
   * Create a new sync profile
   */
  async create(input: CreateSyncProfileInput): Promise<SyncProfile> {
    const db = await getDatabase();
    
    // Check if profile already exists for this provider
    const existing = await this.findByProvider(input.provider);
    if (existing) {
      throw new Error(`Sync profile for ${input.provider} already exists`);
    }

    const now = new Date().toISOString();
    const profile: SyncProfile = {
      syncProfileId: uuid(),
      provider: input.provider,
      status: input.status || 'disabled',
      schedule: input.schedule || null,
      lastSyncAt: null,
      lastSyncResult: null,
      scopesGranted: input.scopesGranted || [],
      remoteFileId: null,
      createdAt: now,
      updatedAt: now
    };

    await db.add('syncProfiles', profile);
    return profile;
  }

  /**
   * Find sync profile by ID
   */
  async findById(syncProfileId: string): Promise<SyncProfile | null> {
    const db = await getDatabase();
    const profile = await db.get('syncProfiles', syncProfileId);
    return profile || null;
  }

  /**
   * Find sync profile by provider
   */
  async findByProvider(provider: 'google-drive' | 'dropbox'): Promise<SyncProfile | null> {
    const db = await getDatabase();
    const profile = await db.getFromIndex('syncProfiles', 'byProvider', provider);
    return profile || null;
  }

  /**
   * Get all sync profiles
   */
  async findAll(): Promise<SyncProfile[]> {
    const db = await getDatabase();
    return db.getAll('syncProfiles');
  }

  /**
   * Update sync profile
   */
  async update(syncProfileId: string, updates: UpdateSyncProfileInput): Promise<SyncProfile> {
    const db = await getDatabase();
    
    const existing = await this.findById(syncProfileId);
    if (!existing) {
      throw new Error(`SyncProfile with ID ${syncProfileId} not found`);
    }

    const updatedProfile: SyncProfile = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await db.put('syncProfiles', updatedProfile);
    return updatedProfile;
  }

  /**
   * Update sync result after sync operation
   */
  async updateSyncResult(
    syncProfileId: string, 
    result: 'success' | 'warning' | 'error',
    remoteFileId?: string
  ): Promise<SyncProfile> {
    const updates: UpdateSyncProfileInput = {
      lastSyncAt: new Date().toISOString(),
      lastSyncResult: result
    };

    if (remoteFileId) {
      updates.remoteFileId = remoteFileId;
    }

    return this.update(syncProfileId, updates);
  }

  /**
   * Get profiles that need scheduled sync
   */
  async getProfilesNeedingSync(): Promise<SyncProfile[]> {
    const db = await getDatabase();
    const allProfiles = await db.getAll('syncProfiles');
    const now = new Date();
    
    return allProfiles.filter(profile => {
      if (profile.status !== 'scheduled' || !profile.schedule) {
        return false;
      }
      
      const nextRun = new Date(profile.schedule.nextRunAt);
      return nextRun <= now;
    });
  }

  /**
   * Update next scheduled run time
   */
  async updateNextRun(syncProfileId: string): Promise<SyncProfile> {
    const existing = await this.findById(syncProfileId);
    if (!existing || !existing.schedule) {
      throw new Error('Profile not found or not scheduled');
    }

    const now = new Date();
    const nextRun = new Date(now);
    
    if (existing.schedule.cadence === 'daily') {
      nextRun.setDate(nextRun.getDate() + 1);
    } else if (existing.schedule.cadence === 'weekly') {
      nextRun.setDate(nextRun.getDate() + 7);
    }

    return this.update(syncProfileId, {
      schedule: {
        ...existing.schedule,
        nextRunAt: nextRun.toISOString()
      }
    });
  }

  /**
   * Delete sync profile
   */
  async delete(syncProfileId: string): Promise<boolean> {
    const db = await getDatabase();
    
    const existing = await this.findById(syncProfileId);
    if (!existing) {
      return false;
    }

    await db.delete('syncProfiles', syncProfileId);
    return true;
  }

  /**
   * Get active sync profiles (not disabled)
   */
  async getActiveProfiles(): Promise<SyncProfile[]> {
    const db = await getDatabase();
    const allProfiles = await db.getAll('syncProfiles');
    return allProfiles.filter(profile => profile.status !== 'disabled');
  }

  /**
   * Get sync statistics
   */
  async getStats(): Promise<{
    totalProfiles: number;
    activeProfiles: number;
    scheduledProfiles: number;
    lastSyncTimes: { provider: string; lastSyncAt: string | null }[];
    syncResults: { success: number; warning: number; error: number; null: number };
  }> {
    const db = await getDatabase();
    const allProfiles = await db.getAll('syncProfiles');
    
    const stats = {
      totalProfiles: allProfiles.length,
      activeProfiles: allProfiles.filter(p => p.status !== 'disabled').length,
      scheduledProfiles: allProfiles.filter(p => p.status === 'scheduled').length,
      lastSyncTimes: allProfiles.map(p => ({
        provider: p.provider,
        lastSyncAt: p.lastSyncAt
      })),
      syncResults: {
        success: allProfiles.filter(p => p.lastSyncResult === 'success').length,
        warning: allProfiles.filter(p => p.lastSyncResult === 'warning').length,
        error: allProfiles.filter(p => p.lastSyncResult === 'error').length,
        null: allProfiles.filter(p => p.lastSyncResult === null).length
      }
    };

    return stats;
  }

  /**
   * Reset sync status (clear last sync info)
   */
  async resetSyncStatus(syncProfileId: string): Promise<SyncProfile> {
    return this.update(syncProfileId, {
      lastSyncAt: null,
      lastSyncResult: null,
      remoteFileId: null
    });
  }
}

// Singleton instance
export const syncProfileRepository = new SyncProfileRepository();