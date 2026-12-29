type ChromeApi = {
  runtime: { getURL(path: string): string };
  tabs: { create(options: { url: string }): void };
};

declare const chrome: ChromeApi;

function openExtensionPage(path: string, query = ''): void {
  const url = `${chrome.runtime.getURL(path)}${query}`;
  chrome.tabs.create({ url });
}

export function openVideoEntry(videoId: string): void {
  openExtensionPage('dist/video.html', `?video=${encodeURIComponent(videoId)}`);
}

export function openLibraryPage(): void {
  openExtensionPage('dist/library.html');
}
