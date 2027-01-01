export type BridgeErrorCode =
  'BRIDGE_NOT_CONNECTED' | 'INVALID_REQUEST' | 'REQUEST_FAILED' | 'CANCELLED';

export type BridgeResult<T> =
  { ok: true; data: T } | { ok: false; error: { code: BridgeErrorCode; message: string } };

export type BridgeCommand =
  | 'library.list'
  | 'video.get'
  | 'video.update'
  | 'video.delete'
  | 'save-video'
  | 'check-video-saved'
  | 'get-collections'
  | 'create-collection'
  | 'get-transcript'
  | 'regenerate-ai-field'
  | 'preview-regenerate-ai-field'
  | 'preview-regenerate-all'
  | 'preview-ai-edit-field'
  | 'generate-preview-insights'
  | 'preview-regenerate-new-field'
  | 'preview-regenerate-new-all'
  | 'studies.list'
  | 'studies.get'
  | 'studies.update'
  | 'settings.get'
  | 'settings.reset'
  | 'settings.saveProvider'
  | 'settings.deleteProvider'
  | 'settings.useProvider'
  | 'settings.testProvider'
  | 'export-data'
  | 'import-data'
  | 'get-stats'
  | 'clear-data'
  | 'get-preferences'
  | 'save-preferences'
  | 'refresh-connections'
  // Chat/agent commands stream progress via subscribeEvents; added for the live
  // side-panel chat slice ('execute-agent-command' and 'save-study' land later).
  | 'execute-chat'
  | 'execute-agent-command'
  | 'save-study'
  | 'preview-study-ai-edit'
  | 'preview-video-ai-edit'
  // Draft storage routed through the service worker so contexts without
  // direct chrome.storage.session access (some side-panel builds) still
  // share drafts with extension tabs.
  | 'draft.write'
  | 'draft.read';

export type BridgeStatus = 'stub' | 'connected' | 'error';

export type AppEvent =
  | { type: 'started'; id: string; label: string }
  | { type: 'stage'; id: string; label: string; progress?: number }
  | { type: 'partial'; id: string; payload: unknown }
  | { type: 'completed'; id: string; payload: unknown }
  | { type: 'failed'; id: string; message: string }
  | { type: 'cancelled'; id: string };

export interface Bridge {
  readonly status: BridgeStatus;
  request<T>(command: BridgeCommand, payload?: unknown): Promise<BridgeResult<T>>;
  subscribeEvents(handler: (event: AppEvent) => void): () => void;
}
