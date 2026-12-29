type ChromeApi = {
  runtime: { getURL(path: string): string };
  tabs: { create(options: { url: string }): void };
};

declare const chrome: ChromeApi;

export function openVideoEntry(videoId: string): void {
  const url = `${chrome.runtime.getURL('video.html')}?video=${encodeURIComponent(videoId)}`;
  chrome.tabs.create({ url });
}
