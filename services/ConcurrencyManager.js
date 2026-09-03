// services/ConcurrencyManager.js — shared concurrency gate for LLM and embedding calls
// Singleton shared across the extension. Gates AIClient.generate() (LLM chat) and
// AIClient.embeddings() / EmbeddingService.generateEmbedding() (embeddings).
//
// Settings are read on construction; changing settings requires extension restart (v1).
// background.js calls initConcurrencyManager() during bootstrap to apply user settings.

import { Semaphore } from '../lib/Semaphore.js';

class ConcurrencyManager {
  constructor(settings = {}) {
    this.llmSemaphore = new Semaphore(settings.maxConcurrentLLM ?? 1);
    this.embedSemaphore = new Semaphore(
      settings.maxConcurrentEmbed === 0
        ? Infinity
        : (settings.maxConcurrentEmbed ?? Infinity)
    );
    this.settings = settings;
  }

  async callLLM(fn) {
    return this._callWithSemaphore(this.llmSemaphore, fn);
  }

  async callEmbedding(fn) {
    if (this.settings.maxConcurrentEmbed === 0) return fn(); // 0 = unlimited
    return this._callWithSemaphore(this.embedSemaphore, fn);
  }

  async _callWithSemaphore(semaphore, fn) {
    const release = await semaphore.acquireWithTimeout(30000); // 30s timeout
    try {
      return await fn();
    } finally {
      release();
    }
  }

  getStatus() {
    if (this.llmSemaphore.isFull()) {
      return { state: 'busy', queueLength: this.llmSemaphore.queueLength };
    }
    return { state: 'idle', queueLength: 0 };
  }
}

// Singleton instance — created with safe defaults (local LLM=1, embed=unlimited).
// background.js recreates it with user settings during bootstrap if preferences exist.
let concurrencyManager = new ConcurrencyManager();

/** Replace the singleton with an instance built from user preferences. */
export function initConcurrencyManager(settings) {
  concurrencyManager = new ConcurrencyManager(settings);
  return concurrencyManager;
}

export { concurrencyManager };
export { ConcurrencyManager };
