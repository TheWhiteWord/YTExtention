// AIStatusManager centralises AI processing state and shares friendly feedback across contexts.

const DEFAULT_OPTIONS = {
  maxHistory: 25,
  cleanupInterval: 60000,
  staleThreshold: 10 * 60 * 1000,
  autoCleanup: true,
  autoBroadcast: true,
  enableDomBridge: true,
  enableRuntimeBridge: true,
  immediateSnapshotOnSubscribe: true
};

const DEFAULT_SUMMARY = {
  activeCount: 0,
  completedToday: 0,
  errorsToday: 0,
  lastUpdated: null,
  tier: null,
  tierLabel: null
};

const DEFAULT_OLLAMA_STATUS = {
  connected: null,
  degraded: false,
  message: null,
  lastChecked: null,
  latency: null,
  models: [],
  raw: null
};

class AIStatusManager {
  constructor(options = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.instanceId = this.options.instanceId || AIStatusManager.createInstanceId();

    this.processingStates = new Map();
    this.statusHistory = [];
    this.listeners = new Set();
    this.summary = { ...DEFAULT_SUMMARY };
    this.ollamaStatus = { ...DEFAULT_OLLAMA_STATUS };

    this.boundProcessingEvent = event => {
      const detail = event?.detail || {};
      if (detail.source && detail.source === this.instanceId) return;
      this.handleProcessingUpdate({ ...detail, bridgeSource: 'dom' });
    };

    this.boundOllamaEvent = event => {
      const detail = event?.detail || {};
      if (detail.source && detail.source === this.instanceId) return;
      this.updateOllamaStatus({ ...detail, bridgeSource: 'dom' });
    };

    this.boundRuntimeListener = (message, sender, sendResponse) => {
      if (!message || typeof message !== 'object') return;
      if (message.source && message.source === this.instanceId) return;

      switch (message.action) {
        case 'ai-processing-update':
          this.handleProcessingUpdate({ ...(message.data || {}), bridgeSource: 'runtime', sourceId: message.source });
          break;
        case 'ollama-status-update':
          this.updateOllamaStatus({ ...(message.data || {}), bridgeSource: 'runtime', sourceId: message.source });
          break;
        case 'ai-status-update':
          this.applySnapshot(message.data || {}, { broadcast: false, source: message.source || 'runtime' });
          break;
        case 'ai-status-request':
          if (typeof sendResponse === 'function') {
            sendResponse({ success: true, data: this.getSnapshot(), source: this.instanceId });
          }
          return true;
        default:
          break;
      }
      return undefined;
    };

    this.setupBridges();
    this.setupCleanup();
  }

  static createInstanceId() {
    const randomPart = Math.random().toString(36).slice(2, 10);
    return `ai-status-${Date.now().toString(36)}-${randomPart}`;
  }

  setupBridges() {
    if (this.options.enableDomBridge !== false && typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('ai-processing-update', this.boundProcessingEvent);
      document.addEventListener('ollama-status-update', this.boundOllamaEvent);
    }

    if (
      this.options.enableRuntimeBridge !== false &&
      typeof chrome !== 'undefined' &&
      chrome &&
      chrome.runtime &&
      typeof chrome.runtime.onMessage?.addListener === 'function'
    ) {
      chrome.runtime.onMessage.addListener(this.boundRuntimeListener);
    }
  }

  setupCleanup() {
    if (this.options.autoCleanup === false) return;
    if (typeof setInterval !== 'function') return;

    this.cleanupTimer = setInterval(() => {
      this.pruneStaleEntries();
    }, this.options.cleanupInterval);
  }

  destroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    if (this.options.enableDomBridge !== false && typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('ai-processing-update', this.boundProcessingEvent);
      document.removeEventListener('ollama-status-update', this.boundOllamaEvent);
    }

    if (
      this.options.enableRuntimeBridge !== false &&
      typeof chrome !== 'undefined' &&
      chrome &&
      chrome.runtime &&
      typeof chrome.runtime.onMessage?.removeListener === 'function'
    ) {
      chrome.runtime.onMessage.removeListener(this.boundRuntimeListener);
    }

    this.listeners.clear();
    this.processingStates.clear();
    this.statusHistory = [];
  }

  handleProcessingUpdate(update = {}) {
    const now = Date.now();
    const processingId = update.processingId || update.videoEntryId || update.id || 'default';
    if (!processingId) return null;

    const existing = this.processingStates.get(processingId);
    const record = existing ? { ...existing } : this.createProcessingRecord(processingId, update, now);

    this.applyProcessingUpdate(record, update, now);

    this.processingStates.set(processingId, record);
    this.updateSummary();

    const payload = this.buildPayload(processingId, record);
    this.statusHistory.push({ processingId, status: record.status, progress: record.progress, timestamp: payload.timestamp });
    if (this.statusHistory.length > this.options.maxHistory) {
      this.statusHistory.splice(0, this.statusHistory.length - this.options.maxHistory);
    }

    if (update.tierStatus) {
      this.updateTierStatus(update.tierStatus);
    }

    this.broadcast(payload, update.bridgeSource || update.sourceId || null);

    return record;
  }

  createProcessingRecord(processingId, update, timestamp) {
    const progress = this.normaliseProgress(update.progress);
    return {
      processingId,
      status: update.status || 'pending',
      progress,
      startedAt: update.startedAt || timestamp,
      completedAt: null,
      lastUpdated: timestamp,
      videoEntryId: update.videoEntryId || null,
      title: update.title || update.videoTitle || null,
      stage: update.stage || null,
      currentTask: update.currentTask || null,
      queuePosition: update.queuePosition ?? null,
      analysisTypes: Array.isArray(update.analysisTypes) ? [...update.analysisTypes] : null,
      results: update.results || null,
      error: update.error || null,
      metadata: update.metadata ? { ...update.metadata } : {},
      history: [],
      message: this.generateStatusMessage({
        status: update.status || 'pending',
        progress,
        currentTask: update.currentTask,
        stage: update.stage,
        error: update.error
      })
    };
  }

  applyProcessingUpdate(record, update, timestamp) {
    if (!record || !update) return;

    record.lastUpdated = timestamp;

    if (update.status) {
      record.status = update.status;
    }

    if (typeof update.progress === 'number') {
      record.progress = this.normaliseProgress(update.progress);
    }

    if (update.queuePosition !== undefined) {
      record.queuePosition = update.queuePosition;
    }

    if (update.currentTask) {
      record.currentTask = update.currentTask;
    }

    if (update.stage) {
      record.stage = update.stage;
    }

    if (Array.isArray(update.analysisTypes)) {
      record.analysisTypes = [...update.analysisTypes];
    }

    if (update.results !== undefined) {
      record.results = update.results;
    }

    if (update.error) {
      record.error = update.error;
    }

    if (update.metadata) {
      record.metadata = { ...record.metadata, ...update.metadata };
    }

    if (update.startedAt) {
      record.startedAt = update.startedAt;
    }

    if (update.completedAt) {
      record.completedAt = update.completedAt;
    }

    if (record.status === 'complete' && !record.completedAt) {
      record.completedAt = timestamp;
    }

    if (record.status === 'error' && !record.completedAt) {
      record.completedAt = timestamp;
    }

    const historyEntry = {
      status: record.status,
      progress: record.progress,
      message: update.message || null,
      currentTask: record.currentTask,
      stage: record.stage,
      timestamp
    };

    record.history = [...record.history, historyEntry];
    if (record.history.length > this.options.maxHistory) {
      record.history.splice(0, record.history.length - this.options.maxHistory);
    }

    record.message = update.message || this.generateStatusMessage(record);
  }

  generateStatusMessage(source) {
    if (!source) return 'AI status update received.';
    const status = source.status || 'pending';
    const progress = typeof source.progress === 'number' ? source.progress : null;
    const readableTask = this.formatTaskName(source.currentTask || source.stage);

    switch (status) {
      case 'pending':
        return 'AI analysis queued.';
      case 'queued':
        return 'AI analysis awaiting available capacity.';
      case 'processing':
        if (progress !== null) {
          const percent = Math.max(0, Math.min(100, progress));
          return `${readableTask} in progress (${percent}% complete).`;
        }
        return `${readableTask} in progress.`;
      case 'complete':
        return 'AI analysis complete.';
      case 'error':
        if (source.error && source.error.message) {
          return `AI analysis failed: ${source.error.message}`;
        }
        return 'AI analysis failed. Please retry.';
      case 'offline':
        return 'AI unavailable. We will resume once connected.';
      case 'degraded':
        return 'AI running in limited mode. Expect slower responses.';
      default:
        return 'AI status update received.';
    }
  }

  formatTaskName(task) {
    if (!task || typeof task !== 'string') return 'Processing';
    const spaced = task
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
  }

  normaliseProgress(value) {
    if (typeof value !== 'number' || Number.isNaN(value)) return null;
    let progress = value;
    if (progress <= 1) {
      progress = progress * 100;
    }
    return Math.max(0, Math.min(100, Math.round(progress)));
  }

  updateSummary() {
    const now = Date.now();
    let activeCount = 0;
    let completedToday = 0;
    let errorsToday = 0;

    const dayAgo = now - 24 * 60 * 60 * 1000;

    this.processingStates.forEach(record => {
      if (record.status === 'processing' || record.status === 'pending' || record.status === 'queued') {
        activeCount += 1;
      }

      if (record.completedAt && record.completedAt >= dayAgo && record.status === 'complete') {
        completedToday += 1;
      }

      if (record.status === 'error' && record.lastUpdated >= dayAgo) {
        errorsToday += 1;
      }
    });

    this.summary = {
      ...this.summary,
      activeCount,
      completedToday,
      errorsToday,
      lastUpdated: now
    };
  }

  updateTierStatus(tierStatus = {}) {
    if (!tierStatus) return;
    const tier = tierStatus.currentTier ?? tierStatus.tier ?? null;
    const label = tierStatus.tierLabel || tierStatus.label || null;

    if (tier !== null || label !== null) {
      this.summary = {
        ...this.summary,
        tier,
        tierLabel: label
      };
    }
  }

  updateOllamaStatus(status = {}) {
    const now = Date.now();
    const connected = status.connected ?? status.available ?? status.ollamaAvailable ?? null;
    const degraded = status.degraded ?? status.isDegraded ?? false;
    const latency = status.latency ?? status.responseTime ?? null;

    const models = Array.isArray(status.models)
      ? [...status.models]
      : Array.isArray(status.availableModels)
        ? [...status.availableModels]
        : [];

    const message = status.message || (connected ? 'AI connected.' : 'AI offline.');

    this.ollamaStatus = {
      connected,
      degraded,
      latency,
      message,
      lastChecked: status.lastChecked || now,
      models,
      raw: { ...status }
    };

    if (status.tierStatus) {
      this.updateTierStatus(status.tierStatus);
    }

    const payload = this.buildPayload(null, null);
    this.broadcast(payload, status.bridgeSource || status.sourceId || null);
  }

  buildPayload(processingId, record) {
    const timestamp = Date.now();
    return {
      processingId,
      status: record ? record.status : null,
      progress: record ? record.progress : null,
      message: record ? record.message : this.ollamaStatus.message || 'AI status update received.',
      record: record ? this.serializeRecord(record) : null,
      summary: { ...this.summary },
      history: this.getRecentHistory(),
      ollama: { ...this.ollamaStatus },
      timestamp,
      source: this.instanceId
    };
  }

  serializeRecord(record) {
    if (!record) return null;
    const { history, ...rest } = record;
    return {
      ...rest,
      history: history.slice(-Math.min(history.length, 5))
    };
  }

  getRecentHistory(limit = this.options.maxHistory) {
    if (limit <= 0) return [];
    const sliceStart = Math.max(0, this.statusHistory.length - limit);
    return this.statusHistory.slice(sliceStart);
  }

  broadcast(payload, originalSource) {
    if (!this.options.autoBroadcast) {
      this.notifyListeners(payload);
      return;
    }

    this.notifyListeners(payload);

    if (this.options.enableDomBridge !== false && typeof document !== 'undefined' && document.dispatchEvent) {
      if (typeof CustomEvent === 'function') {
        document.dispatchEvent(new CustomEvent('ai-status-update', { detail: payload }));
      } else {
        const event = new Event('ai-status-update');
        event.detail = payload;
        document.dispatchEvent(event);
      }
    }

    const canSendRuntime =
      this.options.enableRuntimeBridge !== false &&
      typeof chrome !== 'undefined' &&
      chrome &&
      chrome.runtime &&
      typeof chrome.runtime.sendMessage === 'function';

    if (canSendRuntime && originalSource !== 'runtime') {
      try {
        // Fire-and-forget: chrome.runtime.sendMessage rejects asynchronously
        // (returns a promise) when no receiver is open — e.g. at SW startup
        // before the sidepanel exists. Swallow that rejection so it never
        // surfaces as an unhandled promise error in the service worker.
        chrome.runtime.sendMessage({ action: 'ai-status-update', data: payload, source: this.instanceId })
          .catch(() => {});
      } catch (error) {
        // swallow synchronous errors caused by unavailable runtime contexts
      }
    }
  }

  notifyListeners(payload) {
    if (this.listeners.size === 0) return;
    this.listeners.forEach(listener => {
      try {
        listener(payload);
      } catch (error) {
        // listeners are external; ignore errors to keep manager stable
      }
    });
  }

  subscribe(listener, options = {}) {
    if (typeof listener !== 'function') {
      return () => {};
    }

    this.listeners.add(listener);

    if (options.immediate !== false && this.options.immediateSnapshotOnSubscribe !== false) {
      listener(this.getSnapshot());
    }

    return () => {
      this.listeners.delete(listener);
    };
  }

  getProcessingState(processingId) {
    return this.processingStates.get(processingId) || null;
  }

  getActiveProcessing(includeHistory = false) {
    const records = Array.from(this.processingStates.values());
    return includeHistory ? records.map(record => this.serializeRecord(record)) : records;
  }

  getSnapshot() {
    return {
      summary: { ...this.summary },
      processing: this.getActiveProcessing(true),
      history: this.getRecentHistory(),
      ollama: { ...this.ollamaStatus },
      instanceId: this.instanceId
    };
  }

  pruneStaleEntries() {
    if (!this.processingStates.size) return;

    const now = Date.now();
    const threshold = now - this.options.staleThreshold;
    let removed = false;

    this.processingStates.forEach((record, id) => {
      const completed = record.completedAt && record.completedAt < threshold;
      const inactive = record.lastUpdated && record.lastUpdated < threshold && record.status !== 'processing';
      if (completed || inactive) {
        this.processingStates.delete(id);
        removed = true;
      }
    });

    if (removed) {
      this.updateSummary();
    }
  }

  applySnapshot(snapshot = {}, options = {}) {
    if (!snapshot || typeof snapshot !== 'object') return;

    const { broadcast = false, source = null } = options;

    if (snapshot.summary) {
      this.summary = {
        ...DEFAULT_SUMMARY,
        ...snapshot.summary
      };
    }

    if (snapshot.ollama) {
      this.ollamaStatus = {
        ...DEFAULT_OLLAMA_STATUS,
        ...snapshot.ollama,
        raw: snapshot.ollama.raw
          ? { ...snapshot.ollama.raw }
          : { ...snapshot.ollama }
      };
    }

    if (Array.isArray(snapshot.history)) {
      this.statusHistory = [...snapshot.history];
    }

    if (Array.isArray(snapshot.processing)) {
      this.processingStates.clear();
      snapshot.processing.forEach(record => {
        if (!record) return;
        const processingId = record.processingId || record.videoEntryId || record.id;
        if (!processingId) return;
        this.processingStates.set(processingId, {
          ...record,
          history: Array.isArray(record.history) ? [...record.history] : []
        });
      });
    }

    const payload = this.buildPayload(null, null);
    if (broadcast) {
      this.broadcast(payload, source);
    } else {
      this.notifyListeners(payload);
    }
  }
}

// Export for ES6 modules (popup, service worker)
export { AIStatusManager };

// Make AIStatusManager available globally for Chrome extension context
if (typeof window !== 'undefined') {
  window.AIStatusManager = AIStatusManager;
  console.log('AIStatusManager loaded successfully in extension context');
}

// Also make available in service worker context via globalThis
if (typeof globalThis !== 'undefined') {
  globalThis.AIStatusManager = AIStatusManager;
  console.log('AIStatusManager loaded in service worker context');
}

// Also make available for CommonJS modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AIStatusManager;
}