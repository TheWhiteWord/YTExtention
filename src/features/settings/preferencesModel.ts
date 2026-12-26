export type SummaryDepth = 'quick' | 'standard' | 'deep';

export type Preferences = {
  insightDepth: SummaryDepth;
  directions: string[];
  activeDirections: string[];
  defaultDirection?: string | undefined;
};

export type PreferencesPatch = Partial<
  Pick<Preferences, 'insightDepth' | 'directions' | 'activeDirections' | 'defaultDirection'>
>;

export const SUMMARY_DEPTHS: SummaryDepth[] = ['quick', 'standard', 'deep'];

export const SUMMARY_DEPTH_LABELS: Record<SummaryDepth, string> = {
  quick: 'Quick',
  standard: 'Standard',
  deep: 'Deep',
};

export const SUMMARY_DEPTH_HELP: Record<SummaryDepth, string> = {
  quick: 'Short summary',
  standard: 'Balanced analysis',
  deep: 'Comprehensive dive',
};

export const DEFAULT_DIRECTIONS = [
  'technical',
  'educational',
  'business',
  'research',
  'personal',
  'creative',
];

const DIRECTION_LABELS: Record<string, string> = {
  technical: 'Technical',
  educational: 'Educational',
  business: 'Business',
  research: 'Research',
  personal: 'Personal',
  creative: 'Creative',
};

export function directionLabel(direction: string): string {
  return DIRECTION_LABELS[direction] ?? direction.charAt(0).toUpperCase() + direction.slice(1);
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const directions = value.filter(
    (item): item is string => typeof item === 'string' && item.trim() !== '',
  );
  return [...new Set(directions.map((item) => item.trim()))];
}

export function normalizePreferences(raw: unknown): Preferences {
  if (!raw || typeof raw !== 'object') {
    return {
      insightDepth: 'standard',
      directions: [...DEFAULT_DIRECTIONS],
      activeDirections: [...DEFAULT_DIRECTIONS],
    };
  }

  const record = raw as Record<string, unknown>;
  const insightDepth =
    typeof record.insightDepth === 'string' &&
    SUMMARY_DEPTHS.includes(record.insightDepth as SummaryDepth)
      ? (record.insightDepth as SummaryDepth)
      : 'standard';

  const directions = stringArray(record.directions) ?? [...DEFAULT_DIRECTIONS];
  const activeDirections = (stringArray(record.activeDirections) ?? directions).filter(
    (direction) => directions.includes(direction),
  );
  const defaultDirection =
    typeof record.defaultDirection === 'string' && record.defaultDirection.trim()
      ? record.defaultDirection.trim()
      : undefined;

  return {
    insightDepth,
    directions,
    activeDirections,
    defaultDirection,
  };
}
