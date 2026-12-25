export type AsyncStatus = 'loading' | 'success' | 'empty' | 'error' | 'partial' | 'not-connected';

export interface AsyncStateCopy {
  title: string;
  description: string;
}

export function getAsyncStateCopy(status: AsyncStatus): AsyncStateCopy {
  switch (status) {
    case 'loading':
      return { title: 'Loading', description: 'Please wait while this view loads.' };
    case 'empty':
      return { title: 'Nothing here yet', description: 'This view has no items to show.' };
    case 'error':
      return {
        title: 'Something went wrong',
        description: 'The view could not be loaded. Try again.',
      };
    case 'partial':
      return {
        title: 'Partial results',
        description: 'Some content is available, but it may be incomplete.',
      };
    case 'not-connected':
      return {
        title: 'Not connected',
        description: 'This view is not connected yet.',
      };
    case 'success':
      return { title: 'Ready', description: 'This view is ready.' };
  }
}
