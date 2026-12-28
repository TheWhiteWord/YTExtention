import { describe, expect, it } from 'vitest';
import {
  createVideoPreviewSession,
  getVideoSavePatch,
  reduceVideoPreviewSession,
  type PreviewAction,
  type VideoPreviewField,
  type VideoPreviewSession,
} from './session';
import { sampleVideoDetails } from '../video/fixtures/sampleVideoDetails';

const video = sampleVideoDetails[0]!;

function start(
  mode: 'new-full' | 'saved-full' | 'saved-targeted',
  targetField?: VideoPreviewField,
): VideoPreviewSession {
  return createVideoPreviewSession({
    entryId: mode === 'new-full' ? null : 'video-1',
    mode,
    video,
    ...(targetField ? { targetField } : {}),
  });
}

function reduce(session: VideoPreviewSession, action: PreviewAction): VideoPreviewSession {
  return reduceVideoPreviewSession(session, action);
}

describe('video preview session', () => {
  it('creates an open full session with no dirty fields', () => {
    const session = start('new-full');

    expect(session.status).toBe('open');
    expect(session.dirtyFields).toEqual([]);
    expect(session.fieldStates.summary.status).toBe('idle');
    expect(getVideoSavePatch(session)).toEqual(session.draft);
  });

  it('tracks a manual edit as a targeted dirty field', () => {
    let session = start('saved-targeted', 'summary');

    session = reduce(session, {
      type: 'editField',
      field: 'summary',
      value: 'Edited summary',
    });

    expect(session.dirtyFields).toEqual(['summary']);
    expect(getVideoSavePatch(session)).toEqual({ summary: 'Edited summary' });
  });

  it('keeps the old value when a regeneration fails and allows manual repair', () => {
    const initial = start('saved-targeted', 'summary');
    const oldSummary = initial.draft.summary;

    let session = reduce(initial, {
      type: 'requestRegeneration',
      fields: ['summary'],
      instruction: 'Make it shorter',
    });
    expect(session.pendingFields).toEqual(['summary']);
    expect(session.fieldStates.summary.status).toBe('pending');

    session = reduce(session, {
      type: 'regenerationFailed',
      field: 'summary',
      error: 'The model is unavailable',
    });

    expect(session.draft.summary).toBe(oldSummary);
    expect(session.dirtyFields).toEqual([]);
    expect(getVideoSavePatch(session)).toEqual({});
    expect(session.fieldStates.summary.status).toBe('error');
    expect(session.fieldStates.summary.error).toBe('The model is unavailable');

    session = reduce(session, {
      type: 'editField',
      field: 'summary',
      value: 'Manual summary',
    });

    expect(session.dirtyFields).toEqual(['summary']);
    expect(session.fieldStates.summary.status).toBe('idle');
    expect(getVideoSavePatch(session)).toEqual({ summary: 'Manual summary' });
  });

  it('updates the draft and clears pending state when regeneration succeeds', () => {
    let session = start('saved-targeted', 'summary');

    session = reduce(session, {
      type: 'requestRegeneration',
      fields: ['summary'],
    });
    session = reduce(session, {
      type: 'regenerationSucceeded',
      field: 'summary',
      value: 'New summary',
    });

    expect(session.draft.summary).toBe('New summary');
    expect(session.dirtyFields).toEqual(['summary']);
    expect(session.pendingFields).toEqual([]);
    expect(session.stage).toBeNull();
    expect(session.fieldStates.summary.status).toBe('success');
    expect(getVideoSavePatch(session)).toEqual({ summary: 'New summary' });
  });

  it('switches a targeted session to full and marks every difference dirty', () => {
    let session = start('saved-targeted', 'summary');

    session = reduce(session, {
      type: 'editField',
      field: 'summary',
      value: 'Edited summary',
    });
    session = reduce(session, { type: 'switchToFull' });

    expect(session.mode).toBe('saved-full');
    expect(session.targetField).toBeNull();
    expect(session.dirtyFields).toEqual(['summary']);
    expect(getVideoSavePatch(session)).toEqual(session.draft);
  });

  it('handles multi-field requests one at a time and clears each result', () => {
    let session = start('new-full');

    session = reduce(session, {
      type: 'requestRegeneration',
      fields: ['summary', 'tags'],
    });
    expect(session.pendingFields).toEqual(['summary', 'tags']);

    const secondRequest = reduce(session, {
      type: 'requestAiEdit',
      field: 'category',
      instruction: 'Add a detail',
    });
    expect(secondRequest.pendingFields).toEqual(['summary', 'tags']);

    session = reduce(session, {
      type: 'regenerationSucceeded',
      field: 'summary',
      value: 'New summary',
    });
    expect(session.pendingFields).toEqual(['tags']);

    session = reduce(session, {
      type: 'regenerationFailed',
      field: 'tags',
      error: 'Tag generation failed',
    });

    expect(session.pendingFields).toEqual([]);
    expect(session.draft.summary).toBe('New summary');
    expect(session.dirtyFields).toEqual(['summary']);
    expect(session.fieldStates.tags.status).toBe('error');
    expect(session.stage).toBeNull();
  });

  it('keeps field states for fields outside a multi-field request', () => {
    let session = start('new-full');

    session = reduce(session, { type: 'requestRegeneration', fields: ['summary'] });
    session = reduce(session, {
      type: 'regenerationSucceeded',
      field: 'summary',
      value: 'New summary',
    });
    session = reduce(session, { type: 'requestRegeneration', fields: ['tags'] });

    expect(session.fieldStates.summary.status).toBe('success');
    expect(session.fieldStates.tags.status).toBe('pending');
    expect(session.pendingFields).toEqual(['tags']);
  });

  it('closes on save or discard', () => {
    const saved = reduce(start('new-full'), { type: 'saveSucceeded' });
    expect(saved.status).toBe('saved');
    expect(getVideoSavePatch(saved)).toBeNull();

    const discarded = reduce(start('new-full'), { type: 'discard' });
    expect(discarded.status).toBe('discarded');
    expect(getVideoSavePatch(discarded)).toBeNull();
  });
});
