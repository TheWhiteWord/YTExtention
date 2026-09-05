// AIClient.js - Universal HTTP client for AI inference (spec 010 P2)
// Replaces OllamaAPIClient as the single inference path for all providers.
// Same method signatures as OllamaAPIClient so callers migrate by import change.
//
// Protocol: OpenAI-compatible endpoints on the ACTIVE provider profile origin:
//   POST {base}/v1/chat/completions   (chat + generate wrapper)
//   POST {base}/v1/embeddings
//   GET  {base}/v1/models             (listModels / isAvailable)
// Auth: Authorization: Bearer <key> only when the profile carries an apiKey (FR-7).

import { getActiveProfile } from './ProviderProfile.js';
import { resolveSampling } from './QwenSampling.js';
import { AIConfig, calculateRetryDelay, getTimeout } from './AIConfiguration.js';
import { concurrencyManager } from './ConcurrencyManager.js';

class AIClient {
  constructor(options = {}) {
    this.defaultTimeout = options.timeout || AIConfig.ollama.timeout;
    this.debug = options.debug || false;
    // Optional profile override for tests / multi-endpoint tooling
    this._profileOverride = options.profile || null;
  }

  /** Resolve the profile (test override or active stored profile). */
  async _profile() {
    return this._profileOverride || await getActiveProfile();
  }

  /** Build absolute URL for an OpenAI-compatible route. */
  async _url(route) {
    const profile = await this._profile();
    return `${profile.baseUrl}/v1/${route}`;
  }

  /** Headers including auth only when an API key is configured. */
  async _headers(extra = {}) {
    const profile = await this._profile();
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (profile.apiKey) {
      headers['Authorization'] = `Bearer ${profile.apiKey}`;
    }
    return headers;
  }

  /**
   * Shared fetch with timeout + retry. Retries transient errors (network,
   * 429/5xx) up to MAX_TRANSIENT_RETRIES using AIConfig backoff; never
   * retries 4xx client errors.
   */
  static MAX_TRANSIENT_RETRIES = 2;

  async _fetchWithRetry(route, initFactory, timeoutMs, operationLabel) {
    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      try {
        if (this.debug) console.log(`[AIClient] ${operationLabel} → ${await this._url(route)} (attempt ${attempt + 1})`);
        const init = await initFactory(controller.signal);
        const response = await fetch(await this._url(route), {
          ...init,
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          const retriable = response.status === 429 || response.status >= 500;
          if (!retriable || attempt >= AIClient.MAX_TRANSIENT_RETRIES) {
            // Mark fatal so the catch below rethrows instead of retrying
            const err = new Error(`HTTP ${response.status}: ${response.statusText}`);
            err.fatal = true;
            throw err;
          }
          attempt++;
          await new Promise(r => setTimeout(r, calculateRetryDelay(attempt)));
          continue;
        }
        return response;
      } catch (error) {
        clearTimeout(timeoutId);
        if (error.fatal) throw error;
        if (error.name === 'AbortError') {
          throw new Error(`${operationLabel} timeout after ${timeoutMs}ms`);
        }
        // Network-level failure: retry with backoff
        if (attempt >= AIClient.MAX_TRANSIENT_RETRIES) throw error;
        attempt++;
        await new Promise(r => setTimeout(r, calculateRetryDelay(attempt)));
      }
    }
  }

  /**
   * List models available on the endpoint.
   * @returns {Promise<Object>} { models: [{id, ...meta}] , raw: openai-style body }
   */
  async listModels(options = {}) {
    const timeout = options.timeout || getTimeout('health');
    const response = await this._fetchWithRetry(
      'models',
      signal => ({ method: 'GET', headers: this._headersSync(signal) }),
      timeout,
      'Model list'
    );
    const data = await response.json();
    // OpenAI shape: {data: [{id}]}; legacy Ollama shape: {models: [{name}]}
    const list = data.data || data.models || [];
    return { models: list, raw: data };
  }

  /** Synchronous header builder variant for GET-with-signal call sites. */
  _headersSync(_signal) {
    return { 'Content-Type': 'application/json' };
  }

  /**
   * Sampling fields for a chat call.
   * Local presets + Qwen model → Qwen-recommended defaults (explicit wins).
   * Anything else → only explicit caller values.
   * @private
   */
  _samplingFor(profile, modelId, thinking, options) {
    const localPresets = ['ollama', 'lmstudio'];
    const explicit = {
      temperature: options.temperature,
      top_p: options.topP,
      top_k: options.topK,
      min_p: options.minP,
      presence_penalty: options.presencePenalty,
      repetition_penalty: options.repetitionPenalty
    };
    if (localPresets.includes(profile.preset)) {
      return resolveSampling({ modelId, thinking, explicit });
    }
    return resolveSampling({ modelId: null, thinking, explicit });
  }

  /**
   * Thinking control via the portable convention shared by llama.cpp
   * llama-server and vLLM: chat template kwargs. Applies to LOCAL-style stacks
   * only — strict cloud APIs reject unknown body fields with 400.
   *
   * Local-style = the ollama/lmstudio presets, OR a `custom` endpoint whose
   * origin is localhost/127.0.0.1 (e.g. Toolbox behind llama-swap). A `custom`
   * endpoint pointing at a real cloud host (api.openai.com, etc.) stays clean.
   *
   * Defaults to disabled; callers opt in per call with options.thinkingMode,
   * and resolveTaskCall() sets it from the spec 010 task→thinking policy
   * (thinking greatly helps a small local LLM on hard reasoning/assembly).
   * @param {Object} profile - active profile
   * @param {Object} options - call options
   * @returns {Object} extra body fields (may be empty)
   */
  _providerExtras(profile, options) {
    if (!this._isLocalStyle(profile)) return {};
    return {
      chat_template_kwargs: {
        enable_thinking: options.thinkingMode !== undefined ? options.thinkingMode === 'on' : false
      }
    };
  }

  /** Is this profile a local-style stack that understands chat_template_kwargs? */
  _isLocalStyle(profile) {
    if (!profile) return false;
    const localPresets = ['ollama', 'lmstudio'];
    if (localPresets.includes(profile.preset)) return true;
    if (profile.preset === 'custom') {
      try {
        const host = new URL(profile.baseUrl || '').hostname;
        return host === 'localhost' || host === '127.0.0.1' || host === '::1';
      } catch (_) {
        return false; // unparseable URL — treat as cloud-safe (no extras)
      }
    }
    return false;
  }

  /**
   * Chat completion (OpenAI format). Supports tools, temperature, maxTokens.
   * @param {string} model - model id
   * @param {Array} messages - [{role, content}]
   * @param {Object} options - {tools?, temperature?, maxTokens?, stream?, timeout?, signal?, thinkingMode?,
   *   responseFormat?, forceJson?}
   *   responseFormat: an OpenAI `response_format` object (e.g. {type:'json_schema', json_schema:{...}}).
   *     Forwarded ONLY on local-style stacks (ollama/lmstudio/localhost-custom) — strict cloud APIs
   *     reject unknown body fields with 400. `forceJson` is a convenience: when true and no
   *     responseFormat is given, the caller is responsible for supplying one; we forward whatever is
   *     provided. If a cloud endpoint supports json_schema, set it explicitly — we don't assume.
   * @returns {Promise<Object>} normalized: { content, message, raw }
   */
  async chat(model, messages, options = {}) {
    const timeout = options.timeout || getTimeout('generate');
    const profile = await this._profile();
    const thinking = options.thinkingMode !== undefined ? options.thinkingMode === 'on' : false;
    // Sampling: Qwen recommendations when a Qwen model runs on a local stack;
    // explicit caller values win; cloud/custom endpoints get only explicit values.
    const sampling = this._samplingFor(profile, model, thinking, options);
    const requestBody = {
      model,
      messages,
      stream: options.stream !== undefined ? options.stream : false,
      ...sampling,
      ...(options.maxTokens && { max_tokens: options.maxTokens }),
      ...(options.tools && { tools: options.tools }),
      ...this._providerExtras(profile, { ...options, thinkingMode: thinking ? 'on' : 'off' })
    };
    // response_format (structured output) — local-style stacks only, mirroring chat_template_kwargs.
    if (options.responseFormat && this._isLocalStyle(profile)) {
      requestBody.response_format = options.responseFormat;
    }

    if (this.debug) console.log('[AIClient] chat:', JSON.stringify(requestBody).slice(0, 200));

    // Trace: log prompt size and token limits
    const promptChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
    const maxTokens = options.maxTokens || 'default';
    console.log(`[AIClient] prompt: ${promptChars} chars, maxTokens: ${maxTokens}, thinking: ${thinking}`);

    const response = await this._fetchWithRetry(
      'chat/completions',
      () => this._headers().then(headers => ({
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody)
      })),
      timeout,
      'Chat completion'
    );

    const data = await response.json();
    const message = data.choices?.[0]?.message || {};
    const finishReason = data.choices?.[0]?.finish_reason;
    const rawContent = message.content ?? '';
    const responseChars = rawContent.length;
    // Trace: log response size and finish reason
    console.log(`[AIClient] response: ${responseChars} chars, finish_reason: ${finishReason}`);
    if (finishReason === 'length') {
      console.warn('[AIClient] ⚠️ Response truncated — hit max_tokens limit');
      // Trace: when truncated, show how much was thinking vs actual content
      const thinkStart = rawContent.indexOf('<think>');
      const thinkEnd = rawContent.indexOf('</think>');
      if (thinkStart !== -1) {
        const thinkLen = thinkEnd !== -1 ? thinkEnd - thinkStart + 8 : rawContent.length - thinkStart;
        console.warn(`[AIClient] thinking block: ~${thinkLen} chars of ${responseChars} total (${Math.round(thinkLen/responseChars*100)}%)`);
      }
    }
    return {
      content: stripThinking(rawContent),
      message,           // includes tool_calls when present
      raw: data
    };
  }

  /**
   * Single-prompt generation via the chat endpoint.
   * Signature kept identical to OllamaAPIClient.generate(model, prompt, options).
   * @returns {Promise<Object>} normalized: { content, raw }
   */
  async generate(model, prompt, options = {}) {
    const result = await concurrencyManager.callLLM(() =>
      this.chat(model, [{ role: 'user', content: prompt }], options)
    );
    return { content: result.content, raw: result.raw };
  }

  /**
   * Embeddings (OpenAI format).
   * @param {string} model - embed model id (always non-empty per spec 015; the '' → omit branch is retained for contract safety but is no longer reached)
   * @param {string} text - input text
   * @returns {Promise<Object>} normalized: { embedding, dimensions, raw }
   */
  async embeddings(model, text, options = {}) {
    const timeout = options.timeout || getTimeout('generate');
    const requestBody = {
      input: text,
      ...(model && { model })
    };

    const response = await concurrencyManager.callEmbedding(() =>
      this._fetchWithRetry(
        'embeddings',
        () => this._headers().then(headers => ({
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody)
        })),
        timeout,
        'Embedding'
      )
    );

    const data = await response.json();
    const embedding = data.data?.[0]?.embedding;
    if (!embedding || !embedding.length) {
      throw new Error('Empty embedding from endpoint');
    }
    return { embedding, dimensions: embedding.length, raw: data };
  }

  /**
   * Availability probe: can we reach the endpoint and read its model list?
   * @returns {Promise<boolean>}
   */
  async isAvailable(options = {}) {
    try {
      const timeout = options.timeout || getTimeout('health');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      const url = await this._url('models');
      const headers = await this._headers();
      const response = await fetch(url, { method: 'GET', headers, signal: options.signal || controller.signal });
      clearTimeout(timer);
      return response.ok;
    } catch (_) {
      return false;
    }
  }
}

export { AIClient };
export const aiClient = new AIClient();
export const __testing__ = { AIClient };

/**
 * Strip a `` reasoning block from a model response, returning the
 * post-think answer. llama.cpp/vLLM emit the final answer AFTER the think
 * block when enable_thinking is on; without this, `content` is empty and
 * callers (summary, analysis) get nothing. If no think block is present,
 * the text is returned unchanged.
 */
export function stripThinking(text) {
  if (typeof text !== 'string') return text;
  const s = text.indexOf('<think>');
  if (s === -1) return text.trim();
  const e = text.indexOf('</think>', s);
  const after = e === -1 ? text.slice(s + '<think>'.length) : text.slice(e + '</think>'.length);
  return after.trim() || text.trim();
}
