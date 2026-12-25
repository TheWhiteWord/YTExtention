import type { LibraryWatchStatus } from './model';

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Unknown duration';
  }

  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (minutes > 0) {
    return `${minutes} min`;
  }

  return `${remainingSeconds} sec`;
}

export function watchStatusLabel(status: LibraryWatchStatus): string {
  switch (status) {
    case 'watched':
      return 'Finished';
    case 'watching':
      return 'In progress';
    case 'unwatched':
      return 'Not started';
    case 'unknown':
      return 'Unknown';
  }
}
