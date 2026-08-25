// ProviderProfile.js - Active AI provider profile: where inference calls go
// Single source of truth for provider connection settings (spec: specs/010-openai-compatible-provider)
//
// Storage: chrome.storage.local under KEY_PROVIDER_PROFILE. In non-extension
// environments (Node tests) falls back to an in-memory store.
//
// Profile shape:
//   {
//     preset:    string   – which preset seeded these values ('toolbox'|'ollama'|'lmstudio'|'custom')
//     baseUrl:   string   – origin root WITHOUT /v1 (client appends /v1/<route>)
//     apiKey:    string   – optional Bearer token ('' when none)
//     model:     string   – chat/generation model name
//     embedModel:string   – embeddings model name ('' = server-side default)
//   }

const KEY_PROVIDER_PROFILE = 'aiProviderProfile';

/**
 * Built-in presets. Values are convenience defaults only — every field stays
 * editable after selection. Only 'ollama' enables enhanced detection UX.
 */
export const PRESETS = {
  toolbox: {
    label: 'Toolbox (llama-swap)',
    baseUrl: 'http://127.0.0.1:8000',
    apiKey: '',
    model: 'qwen-4b',
    embedModel: 'embedding',
    enhancedDetection: false
  },
  ollama: {
    label: 'Ollama (local)',
    baseUrl: 'http://127.0.0.1:11434',
    apiKey: '',
    model: '',
    embedModel: 'nomic-embed-text',
    enhancedDetection: true
  },
  lmstudio: {
    label: 'LM Studio (local)',
    baseUrl: 'http://127.0.0.1:1234',
    apiKey: '',
    model: '',
    embedModel: '',
    enhancedDetection: false
  },
  custom: {
    label: 'Custom endpoint',
    baseUrl: '',
    apiKey: '',
    model: '',
    embedModel: '',
    enhancedDetection: false
  }
};

/**
 * Fallback profile used before any user configuration exists.
 * Matches pre-010 behaviour exactly (Ollama local) so existing installs
 * migrate silently (FR-9).
 */
export function getDefaultProfile() {
  return {
    preset: 'ollama',
    ...PRESETS.ollama,
    model: '' // chat model empty until discovery/user choice; task routing falls back
  };
}

// Module-level memory store: persists across calls within a context, matching
// chrome.storage.local semantics (one namespace per extension context).
const _memoryStore = new Map();

function fallbackStorage() {
  return {
    async get(keys) {
      const out = {};
      for (const k of [].concat(keys)) {
        if (_memoryStore.has(k)) out[k] = _memoryStore.get(k);
      }
      return out;
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) _memoryStore.set(k, v);
    }
  };
}

function storage() {
  try {
    if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
      return chrome.storage.local;
    }
  } catch (_) { /* non-extension context */ }
  return fallbackStorage();
}

/**
 * Read the active profile. Never throws: missing/corrupt data yields the
 * default (Ollama) profile so callers always receive a complete shape.
 * @returns {Promise<Object>} complete profile object
 */
export async function getActiveProfile() {
  try {
    const result = await storage().get(KEY_PROVIDER_PROFILE);
    const stored = result[KEY_PROVIDER_PROFILE];
    if (!stored || typeof stored !== 'object' || !stored.baseUrl) {
      return getDefaultProfile();
    }
    // Merge over defaults so profiles saved by older versions gain new fields
    return { ...getDefaultProfile(), ...stored };
  } catch (error) {
    console.error('[ProviderProfile] read failed, using default:', error);
    return getDefaultProfile();
  }
}

/**
 * Persist a profile. Validates required fields and normalises the shape
 * (trims strings, drops unknown keys).
 * @param {Object} partial - fields to set; omitted fields keep current values
 * @returns {Promise<Object>} the stored profile
 */
export async function saveActiveProfile(partial) {
  const current = await getActiveProfile();
  const next = {
    preset: current.preset,
    baseUrl: current.baseUrl,
    apiKey: current.apiKey,
    model: current.model,
    embedModel: current.embedModel
  };
  for (const key of Object.keys(next)) {
    if (partial[key] !== undefined) {
      next[key] = typeof partial[key] === 'string' ? partial[key].trim() : partial[key];
    }
  }
  if (!next.baseUrl) {
    throw new Error('Provider profile requires a baseUrl');
  }
  // Remove trailing slash and any /v1 suffix the user may have pasted
  next.baseUrl = next.baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
  if (!PRESETS[next.preset]) next.preset = 'custom';

  await storage().set({ [KEY_PROVIDER_PROFILE]: next });
  return next;
}

/**
 * Seed a profile from a preset name, keeping any explicit overrides.
 * @param {string} presetName - key of PRESETS
 * @param {Object} overrides - optional field overrides
 * @returns {Promise<Object>} the stored profile
 */
export async function applyPreset(presetName, overrides = {}) {
  const preset = PRESETS[presetName];
  if (!preset) throw new Error(`Unknown preset: ${presetName}`);
  return saveActiveProfile({
    preset: presetName,
    baseUrl: preset.baseUrl,
    apiKey: preset.apiKey,
    model: preset.model,
    embedModel: preset.embedModel,
    ...overrides
  });
}

/**
 * Does the active preset carry provider-specific detection features?
 * @returns {Promise<boolean>}
 */
export async function hasEnhancedDetection() {
  const profile = await getActiveProfile();
  return Boolean(PRESETS[profile.preset]?.enhancedDetection);
}

export const __testing__ = {
  KEY_PROVIDER_PROFILE,
  _fallbackStorage: fallbackStorage
};
