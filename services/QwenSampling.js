// QwenSampling.js - Qwen-recommended sampling parameters (spec 010)
// Applies the official Qwen guidance when a Qwen model is active on a local,
// llama.cpp-compatible endpoint. Explicit caller values always win.

/**
 * Does this model id refer to a Qwen model?
 * @param {string} modelId
 * @returns {boolean}
 */
export function isQwenModel(modelId) {
  return typeof modelId === 'string' && /qwen/i.test(modelId);
}

/**
 * Recommended sampling parameters for Qwen models.
 * Two modes implemented (general tasks); coding/benchmark variants deferred
 * until a feature needs them.
 *
 * Instruct mode (thinking disabled) — summaries, categories, tags, chat:
 *   temperature=0.7, top_p=0.8, top_k=20, min_p=0.0, presence_penalty=1.5
 * Thinking mode (general):
 *   temperature=1.0, top_p=0.95, top_k=20, min_p=0.0, presence_penalty=1.5
 *
 * @param {Object} opts
 * @param {boolean} [opts.thinking=false]
 * @returns {Object} OpenAI-body-ready sampling fields (top_k/min_p/
 *   repetition_penalty are llama.cpp extensions, accepted by local stacks)
 */
export function qwenSamplingDefaults({ thinking = false } = {}) {
  if (thinking) {
    return {
      temperature: 1.0,
      top_p: 0.95,
      top_k: 20,
      min_p: 0.0,
      presence_penalty: 1.5,
      repetition_penalty: 1.0
    };
  }
  return {
    temperature: 0.7,
    top_p: 0.8,
    top_k: 20,
    min_p: 0.0,
    presence_penalty: 1.5,
    repetition_penalty: 1.0
  };
}

const SAMPLING_KEYS = ['temperature', 'top_p', 'top_k', 'min_p', 'presence_penalty', 'repetition_penalty'];

/**
 * Resolve final sampling fields for a request.
 * Merge order: explicit option > Qwen default (when Qwen model) > none.
 * @param {Object} args
 * @param {string} args.modelId
 * @param {boolean} args.thinking - whether thinking is enabled for this call
 * @param {Object} args.explicit - caller-provided sampling options (may be empty)
 * @returns {Object} sampling fields to place in the request body
 */
export function resolveSampling({ modelId, thinking, explicit = {} }) {
  if (!isQwenModel(modelId)) {
    // Non-Qwen: only explicit values pass through
    const out = {};
    for (const k of SAMPLING_KEYS) {
      if (explicit[k] !== undefined) out[k] = explicit[k];
    }
    return out;
  }
  return { ...qwenSamplingDefaults({ thinking }), ...pickExplicit(explicit) };
}

function pickExplicit(explicit) {
  const out = {};
  for (const k of SAMPLING_KEYS) {
    if (explicit[k] !== undefined) out[k] = explicit[k];
  }
  return out;
}

export const __testing__ = { SAMPLING_KEYS };
