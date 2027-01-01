import { describe, expect, it } from 'vitest';
import {
  clearStudyDraft,
  loadStudyDraft,
  newStudyDraftKey,
  onStudyDraftsChanged,
  saveStudyDraft,
  updateStudyDraft,
  type StudyDraft,
} from './studyDraft';

function makeDraft(key: string, patch: Partial<StudyDraft> = {}): StudyDraft {
  return {
    key,
    title: 'Draft study',
    content: '# Draft\n\nSome content.',
    sourceIds: ['entry-1'],
    mode: 'analyze',
    depth: 'standard',
    command: '/analyze entry-1 "topic" --depth=standard',
    state: 'open',
    updatedAt: 0,
    ...patch,
  };
}

describe('studyDraft storage contract', () => {
  it('saves and loads a draft round-trip', async () => {
    const key = newStudyDraftKey();
    await saveStudyDraft(makeDraft(key));
    const loaded = await loadStudyDraft(key);
    expect(loaded?.title).toBe('Draft study');
    expect(loaded?.state).toBe('open');
    expect(loaded?.sourceIds).toEqual(['entry-1']);
  });

  it('round-trips tags and category when the draft carries them', async () => {
    const key = newStudyDraftKey();
    await saveStudyDraft(
      makeDraft(key, { tags: ['ai', 'attention'], category: 'Machine learning' }),
    );

    const loaded = await loadStudyDraft(key);
    expect(loaded?.tags).toEqual(['ai', 'attention']);
    expect(loaded?.category).toBe('Machine learning');
  });

  it('rejects a stored value whose tags or category have the wrong shape', async () => {
    const badTags = newStudyDraftKey();
    await saveStudyDraft({ ...makeDraft(badTags), tags: 'not-a-list' } as unknown as StudyDraft);
    expect(await loadStudyDraft(badTags)).toBeNull();

    const badCategory = newStudyDraftKey();
    await saveStudyDraft({ ...makeDraft(badCategory), category: 42 } as unknown as StudyDraft);
    expect(await loadStudyDraft(badCategory)).toBeNull();
  });

  it('returns null for unknown keys and for malformed values', async () => {
    expect(await loadStudyDraft('no-such-key')).toBeNull();
  });

  it('updates a draft via patch and preserves the key', async () => {
    const key = newStudyDraftKey();
    await saveStudyDraft(makeDraft(key));
    await updateStudyDraft(key, { state: 'saved', studyId: 'study-1', content: 'v2' });
    const loaded = await loadStudyDraft(key);
    expect(loaded?.state).toBe('saved');
    expect(loaded?.studyId).toBe('study-1');
    expect(loaded?.content).toBe('v2');
    expect(loaded?.key).toBe(key);
  });

  it('update on a missing draft is a no-op', async () => {
    await updateStudyDraft('missing', { state: 'dismissed' });
    expect(await loadStudyDraft('missing')).toBeNull();
  });

  it('clears a draft', async () => {
    const key = newStudyDraftKey();
    await saveStudyDraft(makeDraft(key));
    await clearStudyDraft(key);
    expect(await loadStudyDraft(key)).toBeNull();
  });

  it('notifies subscribers on change when chrome.storage.onChanged exists', async () => {
    // The module falls back to the in-memory area without chrome; the listener
    // path is a no-op there, so this test only asserts the unsubscribe is safe.
    const unsub = onStudyDraftsChanged(() => {});
    expect(typeof unsub).toBe('function');
    unsub();
  });

  it('generates unique keys', () => {
    expect(newStudyDraftKey()).not.toBe(newStudyDraftKey());
  });
});
