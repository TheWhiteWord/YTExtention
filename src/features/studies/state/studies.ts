import type { StudySummary } from '../model';

export type StudiesState =
  | { status: 'idle' | 'loading' }
  | { status: 'not-connected'; message: string }
  | { status: 'error'; message: string; retryable?: boolean }
  | { status: 'empty' }
  | { status: 'success'; items: readonly StudySummary[]; total: number }
  | { status: 'partial'; items: readonly StudySummary[]; total: number; message: string };
