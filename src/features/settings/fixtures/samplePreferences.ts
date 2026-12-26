import type { Preferences } from '../preferencesModel';

export const samplePreferences: Preferences = {
  insightDepth: 'standard',
  directions: ['technical', 'educational', 'business', 'research', 'personal', 'creative'],
  activeDirections: ['technical', 'educational', 'business', 'research', 'personal', 'creative'],
  defaultDirection: 'technical',
};
