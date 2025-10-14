// Shared Ollama status cache used across coordinator and detection services
// Provides a simple in-memory cache on the global object to keep AI availability
// in sync between modules without requiring tight coupling.

const GLOBAL_STATUS_KEY = '__ytext_ollama_status_cache';

export function getOllamaStatusCache() {
  const cache = globalThis[GLOBAL_STATUS_KEY];
  if (!cache) {
    return null;
  }

  return {
    connected: Boolean(cache.connected),
    lastChecked: typeof cache.lastChecked === 'number' ? cache.lastChecked : null,
    models: Array.isArray(cache.models) ? [...cache.models] : [],
    healthScore: typeof cache.healthScore === 'number' ? cache.healthScore : 0,
    recommendedModel: cache.recommendedModel || null,
    source: cache.source || 'unknown',
    updatedAt: typeof cache.updatedAt === 'number' ? cache.updatedAt : null
  };
}

export function setOllamaStatusCache(status = {}) {
  const timestamp = typeof status.lastChecked === 'number' ? status.lastChecked : Date.now();
  const cache = {
    connected: Boolean(status.connected),
    lastChecked: timestamp,
    models: Array.isArray(status.models) ? [...status.models] : [],
    healthScore: typeof status.healthScore === 'number' ? status.healthScore : 0,
    recommendedModel: status.recommendedModel || null,
    source: status.source || 'unknown',
    updatedAt: Date.now()
  };

  globalThis[GLOBAL_STATUS_KEY] = cache;
  return cache;
}

export function clearOllamaStatusCache() {
  delete globalThis[GLOBAL_STATUS_KEY];
}
