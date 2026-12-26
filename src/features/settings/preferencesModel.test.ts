import { describe, expect, it } from 'vitest';
import { DEFAULT_DIRECTIONS, directionLabel, normalizePreferences } from './preferencesModel';

describe('preferencesModel', () => {
  it('falls back to the standard depth and default directions', () => {
    expect(normalizePreferences(null)).toEqual({
      insightDepth: 'standard',
      directions: [...DEFAULT_DIRECTIONS],
      activeDirections: [...DEFAULT_DIRECTIONS],
    });
  });

  it('normalizes directions, trims them, and rejects invalid depths', () => {
    expect(
      normalizePreferences({
        insightDepth: 'huge',
        directions: [' technical ', 'Legal', 'technical', ''],
      }),
    ).toEqual({
      insightDepth: 'standard',
      directions: ['technical', 'Legal'],
      activeDirections: ['technical', 'Legal'],
    });
  });

  it('labels known and custom directions', () => {
    expect(directionLabel('technical')).toBe('Technical');
    expect(directionLabel('legal')).toBe('Legal');
  });
});
