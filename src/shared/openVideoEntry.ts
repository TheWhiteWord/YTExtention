type ChromeApi = {
  runtime: { getURL(path: string): string };
  tabs: { create(options: { url: string }): void };
};

// Extension pages only exist inside the extension. Outside it (unit tests,
// plain web pages) opening a page is a no-op rather than a ReferenceError.
function chromeApi(): ChromeApi | null {
  const candidate = (globalThis as { chrome?: Partial<ChromeApi> }).chrome;
  return candidate?.runtime && candidate.tabs ? (candidate as ChromeApi) : null;
}

function openExtensionPage(path: string, query = ''): void {
  const api = chromeApi();
  if (!api) return;
  const url = `${api.runtime.getURL(path)}${query}`;
  api.tabs.create({ url });
}

export function openVideoEntry(videoId: string): void {
  openExtensionPage('dist/video.html', `?video=${encodeURIComponent(videoId)}`);
}

// The unsaved-video preview page reads the shared draft written by the side
// panel's Save tab (src/shared/videoDraft.ts).
export function openVideoDraft(key: string): void {
  openExtensionPage('dist/video.html', `?draft=${encodeURIComponent(key)}`);
}

export function openLibraryPage(): void {
  openExtensionPage('dist/library.html');
}

// The study preview page reads the shared draft written by the chat side
// panel (src/shared/studyDraft.ts); the page itself is a later phase.
export function openStudyDraft(key: string): void {
  openExtensionPage('dist/study.html', `?draft=${encodeURIComponent(key)}`);
}

// A persisted study (draft state 'saved') opens by its study id, not a draft.
export function openStudyPage(studyId: string): void {
  openExtensionPage('dist/study.html', `?study=${encodeURIComponent(studyId)}`);
}
