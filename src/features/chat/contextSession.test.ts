import { describe, expect, it } from 'vitest';
import {
  CONTEXT_MIME,
  DEFAULT_CHAT_DEPTH,
  addContextItem,
  contextItemFromSource,
  filterContextItems,
  parseContextPayload,
  parseMention,
  quickActionLabels,
  quickActionsFor,
  removeContextItem,
  selectDirection,
  serializeContextItem,
  type ContextItem,
  type DepthRowState,
} from './contextSession';

const video: ContextItem = { type: 'video', id: 'entry-1', title: 'How transformers work' };
const study: ContextItem = { type: 'study', id: 'study-1', title: 'Attention study' };

describe('context payload serialization', () => {
  it('round-trips a thin ref through the drag payload', () => {
    const raw = serializeContextItem({ ...video, thumbnail: 'https://img.example/t.jpg' });

    expect(parseContextPayload(raw)).toEqual({
      type: 'video',
      id: 'entry-1',
      title: 'How transformers work',
      thumbnail: 'https://img.example/t.jpg',
    });
  });

  it('uses the shared mime type for the shelf context payload', () => {
    expect(CONTEXT_MIME).toBe('application/x-shelf-context');
  });

  it('rejects malformed or foreign payloads', () => {
    expect(parseContextPayload(null)).toBeNull();
    expect(parseContextPayload('')).toBeNull();
    expect(parseContextPayload('not json')).toBeNull();
    expect(parseContextPayload('"just a string"')).toBeNull();
    expect(parseContextPayload('{"type":"page","id":"x"}')).toBeNull();
    expect(parseContextPayload('{"type":"video","id":""}')).toBeNull();
    expect(parseContextPayload('{"type":"video"}')).toBeNull();
  });

  it('falls back to the id when the title is missing', () => {
    expect(parseContextPayload('{"type":"study","id":"study-9"}')).toEqual({
      type: 'study',
      id: 'study-9',
      title: 'study-9',
    });
  });
});

describe('addContextItem / removeContextItem', () => {
  it('appends new items and dedupes by type+id', () => {
    const withVideo = addContextItem([], video);
    expect(withVideo).toEqual([video]);

    const again = addContextItem(withVideo, { ...video, title: 'Duplicate title' });
    expect(again).toEqual([video]);

    // Same id under a different type is a different ref.
    expect(addContextItem(withVideo, { type: 'study', id: 'entry-1', title: 'S' })).toHaveLength(2);
  });

  it('removes by type+id and leaves other items untouched', () => {
    const items = [video, study];
    expect(removeContextItem(items, video)).toEqual([study]);
    expect(removeContextItem(items, { type: 'study', id: 'entry-1', title: 'S' })).toEqual(items);
  });
});

describe('contextItemFromSource', () => {
  it('maps video sources with a youtubeId to pinnable refs', () => {
    expect(
      contextItemFromSource({ title: 'Src', kind: 'video', youtubeId: 'abc12345678' }),
    ).toEqual({ type: 'video', id: 'abc12345678', title: 'Src' });
  });

  it('returns null for page sources and videos without an id', () => {
    expect(contextItemFromSource({ title: 'Page', kind: 'page' })).toBeNull();
    expect(contextItemFromSource({ title: 'No id', kind: 'video' })).toBeNull();
  });
});

describe('quickActionsFor', () => {
  it('offers nothing with an empty context', () => {
    expect(quickActionsFor([])).toEqual([]);
  });

  it('offers Analyze and Find gaps for exactly one video', () => {
    expect(quickActionsFor([video])).toEqual(['analyze', 'gaps']);
  });

  it('offers Compare instead of Analyze for two or more videos', () => {
    expect(quickActionsFor([video, { ...video, id: 'entry-2' }])).toEqual(['compare', 'gaps']);
  });

  it('offers only Find gaps for a study-only context', () => {
    expect(quickActionsFor([study])).toEqual(['gaps']);
  });

  it('keeps Analyze once any video is present', () => {
    expect(quickActionsFor([study, video])).toEqual(['analyze', 'gaps']);
  });

  it('never offers Save as study on raw context (design §4)', () => {
    const contexts = [[video], [study], [study, video], [video, { ...video, id: 'entry-2' }]];
    for (const items of contexts) {
      expect(quickActionsFor(items)).not.toContain('save-study');
    }
    expect(quickActionLabels).not.toHaveProperty('save-study');
  });
});

describe('parseMention', () => {
  it('detects a mention at the start and after whitespace', () => {
    expect(parseMention('@att')).toEqual({ query: 'att', start: 0, end: 4 });
    expect(parseMention('hello @att')).toEqual({ query: 'att', start: 6, end: 10 });
    expect(parseMention('@')).toEqual({ query: '', start: 0, end: 1 });
  });

  it('ignores @ inside words and closed mentions', () => {
    expect(parseMention('email@example.com')).toBeNull();
    expect(parseMention('@att done')).toBeNull();
    expect(parseMention('no mention here')).toBeNull();
    expect(parseMention('a @@ b')).toBeNull();
  });
});

describe('filterContextItems', () => {
  const items = [
    video,
    study,
    { type: 'video' as const, id: 'entry-2', title: 'Attention is all you need' },
  ];

  it('returns everything for an empty query', () => {
    expect(filterContextItems(items, '')).toEqual(items);
    expect(filterContextItems(items, '   ')).toEqual(items);
  });

  it('filters case-insensitively by title substring', () => {
    expect(filterContextItems(items, 'ATT')).toEqual([study, items[2]!]);
    expect(filterContextItems(items, 'transformers')).toEqual([video]);
    expect(filterContextItems(items, 'zzz')).toEqual([]);
  });
});

describe('settings row state', () => {
  it('defaults the chat depth to standard when Settings cannot be read', () => {
    expect(DEFAULT_CHAT_DEPTH).toBe('standard');
  });

  it('types the session-local row state (depth + single direction)', () => {
    const state: DepthRowState = { depth: 'deep', direction: 'technical' };
    expect(state.depth).toBe('deep');
    expect(state.direction).toBe('technical');
  });
});

describe('selectDirection', () => {
  it('sets a single direction, replacing any current one', () => {
    expect(selectDirection(null, 'technical')).toBe('technical');
    expect(selectDirection('research', 'technical')).toBe('technical');
    expect(selectDirection(null, ' technical ')).toBe('technical');
  });

  it('clears on null or blank input', () => {
    expect(selectDirection('technical', null)).toBeNull();
    expect(selectDirection('technical', '')).toBeNull();
    expect(selectDirection('technical', '   ')).toBeNull();
    expect(selectDirection(null, null)).toBeNull();
  });

  it('keeps the current value when the same direction is re-selected', () => {
    expect(selectDirection('technical', 'technical')).toBe('technical');
  });
});
