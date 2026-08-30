// STANDALONE PROBE — NOT part of `npm run test`. Exercises the FULL stack:
// EmbeddingService.generateEmbedding → resolveEmbedModel → aiClient.embeddings
// against the live endpoint at 127.0.0.1:8000 with embedModel empty (auto-detect).
// Installs a minimal fake chrome.storage.local so getActiveProfile() resolves a
// real profile (ProviderProfile builds a fresh in-memory store per call in Node,
// so the normal __testing__ override doesn't reach it). Self-exits.
const store = new Map();
store.set('aiProviderProfile', { preset: 'custom', baseUrl: 'http://127.0.0.1:8000', apiKey: '', model: '', embedModel: '' });
globalThis.chrome = {
  storage: {
    local: {
      get: async (keys) => { const o = {}; for (const k of [].concat(keys)) if (store.has(k)) o[k] = store.get(k); return o; },
      set: async (obj) => { for (const [k, v] of Object.entries(obj)) store.set(k, v); }
    }
  }
};

const { EmbeddingService } = await import('../../../services/EmbeddingService.js');
EmbeddingService.cache = new Map();
EmbeddingService._resolvedDimensions = null;

try {
  const v = await EmbeddingService.generateEmbedding('semantic search over saved YouTube videos');
  if (v === null) { console.log('RESULT: null (endpoint returned empty/garbage)'); process.exit(0); }
  console.log(`RESULT: OK len=${v.length} first3=${Array.from(v.slice(0,3)).map(n=>n.toFixed(3))}`);
  process.exit(0);
} catch (e) {
  console.log('RESULT: THREW ' + e.message);
  process.exit(0);
}
