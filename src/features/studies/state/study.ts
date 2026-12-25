import type { StudyDetail } from '../model';

export type StudyDetailState =
  | { status: 'idle' | 'loading' }
  | { status: 'not-connected'; message: string }
  | { status: 'error'; message: string; retryable?: boolean }
  | { status: 'empty' }
  | { status: 'success'; study: StudyDetail };
