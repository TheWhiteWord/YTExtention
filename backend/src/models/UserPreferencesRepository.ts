/**
 * UserPreferences Repository
 * Singleton preferences management for extension configuration
 */

import { getDatabase, UserPreferences } from '../services/database.js';

export interface UpdateUserPreferencesInput {
  defaultCollectionId?: string | null;
  aiInsightDepth?: 'concise' | 'standard' | 'extended';
  notificationsEnabled?: boolean;
  liveReloadHintDismissed?: boolean;
}

const PREFERENCES_ID = 'default';

export class UserPreferencesRepository {
  /**
   * Get user preferences (creates default if not exists)
   */
  async get(): Promise<UserPreferences> {
    const db = await getDatabase();
    let preferences = await db.get('userPreferences', PREFERENCES_ID);
    
    if (!preferences) {
      // Create default preferences
      preferences = await this.createDefault();
    }
    
    return preferences;
  }

  /**
   * Update user preferences
   */
  async update(updates: UpdateUserPreferencesInput): Promise<UserPreferences> {
    const db = await getDatabase();
    const existing = await this.get();
    
    const updatedPreferences: UserPreferences = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await db.put('userPreferences', updatedPreferences);
    return updatedPreferences;
  }

  /**
   * Reset to default preferences
   */
  async reset(): Promise<UserPreferences> {
    const db = await getDatabase();
    await db.delete('userPreferences', PREFERENCES_ID);
    return this.createDefault();
  }

  /**
   * Create default preferences
   */
  private async createDefault(): Promise<UserPreferences> {
    const db = await getDatabase();
    
    const now = new Date().toISOString();
    const defaultPreferences: UserPreferences = {
      preferencesId: PREFERENCES_ID,
      defaultCollectionId: null,
      aiInsightDepth: 'standard',
      notificationsEnabled: true,
      liveReloadHintDismissed: false,
      createdAt: now,
      updatedAt: now
    };

    await db.add('userPreferences', defaultPreferences);
    return defaultPreferences;
  }

  /**
   * Check if preferences exist
   */
  async exists(): Promise<boolean> {
    const db = await getDatabase();
    const preferences = await db.get('userPreferences', PREFERENCES_ID);
    return !!preferences;
  }
}

// Singleton instance
export const userPreferencesRepository = new UserPreferencesRepository();