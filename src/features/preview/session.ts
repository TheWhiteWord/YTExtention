import type { VideoDetail } from '../video/model';

export type VideoPreviewField =
  'title' | 'watchStatus' | 'collectionIds' | 'summary' | 'notes' | 'category' | 'tags';

export type VideoDraft = {
  title: string;
  watchStatus: VideoDetail['watchStatus'];
  collectionIds: string[];
  summary: string | null;
  notes: string | null;
  category: string | null;
  tags: string[];
};

export type PreviewMode = 'new-full' | 'saved-full' | 'saved-targeted';
export type PreviewStatus = 'open' | 'saved' | 'discarded';
export type PreviewFieldStatus = 'idle' | 'pending' | 'success' | 'error';

export type PreviewFieldState = {
  status: PreviewFieldStatus;
  error?: string | undefined;
  instruction?: string | undefined;
};

export type VideoPreviewSession = {
  entryId: string | null;
  entryType: 'video';
  mode: PreviewMode;
  targetField: VideoPreviewField | null;
  base: VideoDraft;
  draft: VideoDraft;
  dirtyFields: VideoPreviewField[];
  fieldStates: Record<VideoPreviewField, PreviewFieldState>;
  pendingFields: VideoPreviewField[];
  stage: string | null;
  status: PreviewStatus;
};

export type PreviewAction =
  | { type: 'editField'; field: VideoPreviewField; value: VideoDraft[VideoPreviewField] }
  | { type: 'requestRegeneration'; fields: VideoPreviewField[]; instruction?: string }
  | { type: 'requestAiEdit'; field: VideoPreviewField; instruction?: string }
  | {
      type: 'regenerationSucceeded';
      field: VideoPreviewField;
      value: VideoDraft[VideoPreviewField];
    }
  | { type: 'regenerationFailed'; field: VideoPreviewField; error: string }
  | { type: 'aiEditSucceeded'; field: VideoPreviewField; value: VideoDraft[VideoPreviewField] }
  | { type: 'aiEditFailed'; field: VideoPreviewField; error: string }
  | { type: 'setStage'; stage: string | null }
  | { type: 'switchToFull' }
  | { type: 'saveSucceeded' }
  | { type: 'discard' };

function cloneDraft(draft: VideoDraft): VideoDraft {
  return {
    ...draft,
    collectionIds: [...draft.collectionIds],
    tags: [...draft.tags],
  };
}

function sameValue(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false;
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }

  return left === right;
}

function createDraft(video: VideoDetail): VideoDraft {
  return {
    title: video.title,
    watchStatus: video.watchStatus,
    collectionIds: [...video.collectionIds],
    summary: video.summary,
    notes: video.notes,
    category: video.category,
    tags: [...video.tags],
  };
}

function createFieldStates(): Record<VideoPreviewField, PreviewFieldState> {
  return {
    title: { status: 'idle' },
    watchStatus: { status: 'idle' },
    collectionIds: { status: 'idle' },
    summary: { status: 'idle' },
    notes: { status: 'idle' },
    category: { status: 'idle' },
    tags: { status: 'idle' },
  };
}

function withFieldState(
  session: VideoPreviewSession,
  field: VideoPreviewField,
  state: PreviewFieldState,
): VideoPreviewSession {
  return {
    ...session,
    fieldStates: { ...session.fieldStates, [field]: state },
  };
}

function addDirtyField(
  session: VideoPreviewSession,
  field: VideoPreviewField,
): VideoPreviewSession {
  if (session.dirtyFields.includes(field)) return session;

  return { ...session, dirtyFields: [...session.dirtyFields, field] };
}

function removeDirtyField(
  session: VideoPreviewSession,
  field: VideoPreviewField,
): VideoPreviewSession {
  return {
    ...session,
    dirtyFields: session.dirtyFields.filter((entry) => entry !== field),
  };
}

function diffFields(base: VideoDraft, draft: VideoDraft): VideoPreviewField[] {
  return (Object.keys(base) as VideoPreviewField[]).filter(
    (field) => !sameValue(base[field], draft[field]),
  );
}

function uniqueFields(fields: VideoPreviewField[]): VideoPreviewField[] {
  return [...new Set(fields)];
}

export function createVideoPreviewSession(options: {
  entryId: string | null;
  mode: PreviewMode;
  video: VideoDetail;
  targetField?: VideoPreviewField;
}): VideoPreviewSession {
  const { entryId, mode, video, targetField } = options;
  const draft = createDraft(video);

  if (mode === 'saved-targeted' && !targetField) {
    throw new Error('A target field is required for a saved-targeted preview.');
  }

  return {
    entryId,
    entryType: 'video',
    mode,
    targetField: mode === 'saved-targeted' ? (targetField ?? null) : null,
    base: cloneDraft(draft),
    draft,
    dirtyFields: [],
    fieldStates: createFieldStates(),
    pendingFields: [],
    stage: null,
    status: 'open',
  };
}

export function reduceVideoPreviewSession(
  session: VideoPreviewSession,
  action: PreviewAction,
): VideoPreviewSession {
  switch (action.type) {
    case 'editField': {
      if (session.status !== 'open') return session;
      if (session.pendingFields.includes(action.field)) return session;

      const draft: VideoDraft = {
        ...session.draft,
        [action.field]: action.value,
      };

      if (sameValue(draft[action.field], session.base[action.field])) {
        return withFieldState(removeDirtyField(session, action.field), action.field, {
          status: 'idle',
        });
      }

      return withFieldState(addDirtyField({ ...session, draft }, action.field), action.field, {
        status: 'idle',
      });
    }

    case 'requestRegeneration': {
      if (session.status !== 'open') return session;
      if (session.pendingFields.length > 0) return session;

      const fields = uniqueFields(action.fields);
      if (fields.length === 0) return session;

      return {
        ...session,
        pendingFields: fields,
        stage: 'Generating…',
        fieldStates: Object.fromEntries(
          fields.map((field) => [
            field,
            {
              status: 'pending',
              instruction: action.instruction,
            },
          ]),
        ) as Record<VideoPreviewField, PreviewFieldState>,
      };
    }

    case 'requestAiEdit': {
      if (session.status !== 'open') return session;
      if (session.pendingFields.length > 0) return session;

      return {
        ...session,
        pendingFields: [action.field],
        stage: 'Editing…',
        fieldStates: withFieldState(session, action.field, {
          status: 'pending',
          instruction: action.instruction,
        }).fieldStates,
      };
    }

    case 'regenerationSucceeded': {
      if (session.status !== 'open') return session;
      if (!session.pendingFields.includes(action.field)) return session;

      const draft: VideoDraft = {
        ...session.draft,
        [action.field]: action.value,
      };

      const pendingFields = session.pendingFields.filter((field) => field !== action.field);

      return {
        ...session,
        draft,
        pendingFields,
        stage: pendingFields.length > 0 ? 'Generating…' : null,
        dirtyFields: addDirtyField(session, action.field).dirtyFields,
        fieldStates: withFieldState(session, action.field, {
          status: 'success',
        }).fieldStates,
      };
    }

    case 'aiEditSucceeded': {
      if (session.status !== 'open') return session;
      if (!session.pendingFields.includes(action.field)) return session;

      const draft: VideoDraft = {
        ...session.draft,
        [action.field]: action.value,
      };

      const pendingFields = session.pendingFields.filter((field) => field !== action.field);

      return {
        ...session,
        draft,
        pendingFields,
        stage: pendingFields.length > 0 ? 'Editing…' : null,
        dirtyFields: addDirtyField(session, action.field).dirtyFields,
        fieldStates: withFieldState(session, action.field, {
          status: 'success',
        }).fieldStates,
      };
    }

    case 'regenerationFailed':
    case 'aiEditFailed': {
      if (session.status !== 'open') return session;
      if (!session.pendingFields.includes(action.field)) return session;

      const pendingFields = session.pendingFields.filter((field) => field !== action.field);
      const error = action.error;

      return {
        ...session,
        pendingFields,
        stage: pendingFields.length > 0 ? 'Generating…' : null,
        fieldStates: withFieldState(session, action.field, {
          status: 'error',
          error,
        }).fieldStates,
      };
    }

    case 'setStage': {
      if (session.status !== 'open') return session;
      return { ...session, stage: action.stage };
    }

    case 'switchToFull': {
      if (session.status !== 'open') return session;
      if (session.pendingFields.length > 0) return session;
      if (session.mode === 'new-full' || session.mode === 'saved-full') {
        return {
          ...session,
          mode: session.entryId === null ? 'new-full' : 'saved-full',
          targetField: null,
          dirtyFields: diffFields(session.base, session.draft),
        };
      }

      return {
        ...session,
        mode: session.entryId === null ? 'new-full' : 'saved-full',
        targetField: null,
        dirtyFields: diffFields(session.base, session.draft),
      };
    }

    case 'saveSucceeded': {
      if (session.status !== 'open') return session;
      return { ...session, status: 'saved' };
    }

    case 'discard': {
      if (session.status !== 'open') return session;
      return { ...session, status: 'discarded' };
    }
  }
}

export function getVideoSavePatch(session: VideoPreviewSession): Partial<VideoDraft> | null {
  if (session.status !== 'open') return null;

  if (session.mode === 'new-full' || session.mode === 'saved-full') {
    return session.draft;
  }

  const patch = Object.fromEntries(
    session.dirtyFields.map((field) => [field, session.draft[field]] as const),
  ) as Partial<VideoDraft>;

  return patch;
}
