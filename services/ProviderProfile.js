// ProviderProfile.js - Active AI provider profile: where inference calls go
// Single source of truth for provider connection settings (spec: specs/010-openai-compatible-provider)
//
// Storage: chrome.storage.local under KEY_PROVIDER_PROFILE. In non-extension
// environments (Node tests) falls back to an in-memory store.
//
// Profile shape:
//   {
//     preset:    string   – which preset seeded these values ('ollama'|'lmstudio'|'custom'),
//     baseUrl:   string   – origin root WITHOUT /v1 (client appends /v1/<route>)
//     apiKey:    ***   – optional Bearer token ('' when none)
//     model:     string   – chat/generation model name
//     embedModel:string   – embeddings model name (required; the Settings UI rejects an empty value)
//     embeddingReindexNeeded: boolean – true when the embed model/dim changed and a re-index sweep is needed (WI2)
//     detectedModel: string – the new model that triggered the re-index flag (for UI display)
//     detectedDim: number – the new dim that triggered the re-index flag (for UI display)
//   }

const KEY_PROVIDER_PROFILE = 'aiProviderProfile';

/**
 * Built-in presets. Values are convenience defaults only — every field stays
 * editable after selection.
 *
 * Amendment A: Toolbox preset removed from shipped code; saved custom
 * endpoints are stored separately and merged into the selectable list.
 */
export const PRESETS = {
  lmstudio: {
    label: 'LM Studio (local)',
    baseUrl: 'http://127.0.0.1:1234',
    apiKey: '',
    model: '',
    embedModel: '',
    enhancedDetection: false,
    builtin: true,
    isLocal: true,
  },
  custom: {
    label: 'Custom endpoint',
    baseUrl: '',
    apiKey: '',
    model: '',
    embedModel: '',
    enhancedDetection: false,
    builtin: true,
    isLocal: false,
  },
};

/**
 * Enforce TLS for remote endpoints that carry an API key.
 *
 * A Bearer token sent over plaintext http:// to a non-local host is sniffable
 * on any shared network. Localhost/127.0.0.1 traffic never leaves the machine,
 * so it is exempt; keyless remote http:// (e.g. LAN LM Studio) is also allowed
 * since nothing secret travels on the wire. This is the one realistic key-leak
 * vector for a cloud endpoint and standard practice to close.
 *
 * @param {string} baseUrl
 * @param {string} apiKey
 * @returns {{ ok: boolean, reason?: string }}
 */
export function validateEndpointSecurity(baseUrl, apiKey) {
  if (!apiKey) return { ok: true };
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch (_) {
    // Malformed URL — let the normal "invalid URL" path reject it.
    return { ok: true };
  }
  const isLocal =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1';
  if (parsed.protocol === 'http:' && !isLocal) {
    return {
      ok: false,
      reason:
        'An API key is configured but the endpoint is not HTTPS. Use an https:// URL (localhost is allowed) to avoid sending the key in plaintext.',
    };
  }
  return { ok: true };
}

// Legacy presets that may exist in stored profiles/saved endpoints.
// Recognized for migration, never offered in the UI.
const RETIRED_PRESETS = {
  toolbox: { baseUrl: 'http://127.0.0.1:8000' },
};

/**
 * Fallback profile used before any user configuration exists.
 * Endpoint-agnostic (Amendment A): no silent Ollama probe. Until the user
 * selects/saves an endpoint the status is "not configured" → offline, not a
 * hidden fallback to 127.0.0.1:11434.
 */
export function getDefaultProfile() {
  return {
    preset: 'custom',
    baseUrl: '',
    apiKey: '',
    model: '',
    embedModel: '',
    activeEndpointId: null,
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
    },
  };
}

function storage() {
  try {
    if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
      return chrome.storage.local;
    }
  } catch (_) {
    /* non-extension context */
  }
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
 * The dropdown value that represents the active profile: a shipped preset key,
 * or `saved:<id>` when a named custom endpoint is selected. 'Custom' itself is
 * only a template — never a persisted resolution (Amendment A).
 * @returns {Promise<string>}
 */
export async function getActiveDropdownValue() {
  const profile = await getActiveProfile();
  if (profile.activeEndpointId) return `saved:${profile.activeEndpointId}`;
  return PRESETS[profile.preset] ? profile.preset : 'custom';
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
    apiKey: '',
    model: current.model,
    embedModel: current.embedModel,
    activeEndpointId: current.activeEndpointId || null,
    embeddingReindexNeeded: false,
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

  // WI2: detect embed model change at save time → flag re-index.
  // The user changed the embed model name; existing embeddings were made with
  // the old model and need re-embedding at the new model+dim.
  if (partial.embedModel !== undefined && partial.embedModel !== current.embedModel) {
    next.embeddingReindexNeeded = true;
    next.detectedModel = partial.embedModel;
    // detectedDim is unknown until first embed at the new model; set at embed time.
  }

  await storage().set({ [KEY_PROVIDER_PROFILE]: next });
  return next;
}

/**
 * Clear the re-index flag after a successful sweep (WI2 decision 4).
 * @returns {Promise<Object>} the stored profile
 */
export async function clearReindexFlag() {
  const current = await getActiveProfile();
  const next = { ...current, embeddingReindexNeeded: false };
  delete next.detectedModel;
  delete next.detectedDim;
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

  // Selecting bare 'custom' is a reset-to-blank, not a connection: it must
  // not fail validation even though it has no baseUrl (Amendment A).
  if (!preset.baseUrl && !overrides.baseUrl) {
    const next = {
      preset: 'custom',
      baseUrl: '',
      apiKey: '',
      model: '',
      embedModel: '',
    };
    await storage().set({ [KEY_PROVIDER_PROFILE]: next });
    return next;
  }

  return saveActiveProfile({
    preset: presetName,
    baseUrl: preset.baseUrl,
    apiKey: '',
    model: preset.model,
    embedModel: preset.embedModel,
    ...overrides,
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

// ─── Saved custom endpoints (Amendment A2) ──────────────────────────

const KEY_SAVED_ENDPOINTS = 'aiSavedEndpoints';
// Pre-Amendment-A builds saved endpoints under this legacy key (capital P).
// Recognized for reset/migration only — never written by current code.
const LEGACY_KEY_SAVED_ENDPOINTS = 'aiSavedEndPoints';

/**
 * List saved custom endpoints.
 * Shape: [{ id, name, baseUrl, apiKey, model, embedModel, createdAt }]
 * @returns {Promise<Array>}
 */
export async function listSavedEndpoints() {
  try {
    const result = await storage().get(KEY_SAVED_ENDPOINTS);
    const list = result[KEY_SAVED_ENDPOINTS];
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

/**
 * Save a custom endpoint under a user-chosen name. Updates in place when
 * an entry with the same id exists; otherwise appends with a fresh id.
 * @param {Object} entry - { id?, name, baseUrl, apiKey?, model?, embedModel? }
 * @returns {Promise<Object>} the saved entry (with id)
 */
export async function saveCustomEndpoint(entry) {
  if (!entry?.name || !entry?.baseUrl) {
    throw new Error('Saved endpoint requires a name and a baseUrl');
  }
  const list = await listSavedEndpoints();
  const now = new Date().toISOString();
  const clean = {
    name: String(entry.name).trim(),
    baseUrl: String(entry.baseUrl).trim().replace(/\/+$/, '').replace(/\/v1$/, ''),
    apiKey: (entry.apiKey || '').trim(),
    model: (entry.model || '').trim(),
    embedModel: (entry.embedModel || '').trim(),
  };
  let saved;
  if (entry.id) {
    const idx = list.findIndex((e) => e.id === entry.id);
    if (idx === -1) throw new Error(`Unknown saved endpoint: ${entry.id}`);
    saved = { ...list[idx], ...clean, updatedAt: now };
    list[idx] = saved;
  } else {
    saved = {
      id: `saved_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ...clean,
      createdAt: now,
    };
    list.push(saved);
  }
  await storage().set({ [KEY_SAVED_ENDPOINTS]: list });
  return saved;
}

/**
 * Delete a saved custom endpoint by id. Only saved entries can be deleted —
 * built-in presets are not stored here and therefore cannot be addressed.
 * @param {string} id
 * @returns {Promise<boolean>} true when an entry was removed
 */
export async function deleteCustomEndpoint(id) {
  const list = await listSavedEndpoints();
  const next = list.filter((e) => e.id !== id);
  if (next.length === list.length) return false;
  await storage().set({ [KEY_SAVED_ENDPOINTS]: next });
  return true;
}

/**
 * Reset provider configuration to the blank custom profile and remove all
 * saved endpoints. Preferences are a separate store and are intentionally not
 * touched.
 * @returns {Promise<Object>} the blank active profile
 */
export async function resetProviderSettings() {
  // Wipe both the current and the legacy saved-endpoints key — a reset that
  // left the legacy entries behind would resurrect them on the next read.
  await storage().set({ [KEY_SAVED_ENDPOINTS]: [], [LEGACY_KEY_SAVED_ENDPOINTS]: [] });
  return applyPreset('custom');
}

export const __testing__ = {
  KEY_PROVIDER_PROFILE,
  KEY_SAVED_ENDPOINTS,
  LEGACY_KEY_SAVED_ENDPOINTS,
  RETIRED_PRESETS,
  _fallbackStorage: fallbackStorage,
};
