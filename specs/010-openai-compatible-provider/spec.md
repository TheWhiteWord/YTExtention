# Feature Specification: OpenAI-Compatible Provider Layer

**Feature Branch**: `010-openai-compatible-provider`
**Created**: 2026-08-25
**Status**: Draft
**Input**: User description: "Use the extension with any OpenAI-compatible endpoint
(Toolbox, Ollama, cloud APIs), keeping Ollama auto-detection as a preset enhancement."

> 💡 **Key Insight**: The extension already funnels all AI traffic through one HTTP
> client and one configuration module. This feature replaces the *protocol* on that
> path (Ollama-native → OpenAI-compatible) while preserving the *detection UX* as a
> provider-specific enhancement rather than a second inference path.

---

## Execution Flow (main)
```
1. Parse user description from Input
   → Feature: universal OpenAI-compatible endpoint support with presets
2. Extract key concepts from description
   → Provider profiles (preset + base URL + API key + model),
     one inference client for all providers, Ollama auto-detection retained
3. For each unclear aspect:
   → Embedding availability per endpoint — resolved empirically during planning (P0 spike)
4. Fill User Scenarios & Testing section
5. Generate Functional Requirements
6. Identify Key Entities: Provider Profile, Preset, Inference Client, Health Status
7. Run Review Checklist
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## Problem Statement

The extension currently speaks only Ollama's native protocol, hard-wired to
`127.0.0.1:11434`. Users whose local inference stack exposes an OpenAI-compatible API
(llama-swap/Toolbox, LM Studio, vLLM) or who prefer cloud APIs (OpenAI, Mistral,
OpenRouter) cannot use the extension at all. Meanwhile Ollama itself also serves the
OpenAI-compatible protocol, meaning a single protocol covers both worlds — today's
hard-coding excludes users without any benefit over a universal approach.

## User Scenarios & Testing

### Scenario 1: Toolbox user (primary)
A user runs a local llama-swap/Toolbox server exposing `/v1`. They open Settings,
pick the "Custom / OpenAI-compatible" preset or type a base URL, select a model from
the fetched list, and every AI feature (chat, analysis, connections, timeline) works.
**Test**: configure a non-Ollama local endpoint; run a chat turn and an analysis run.

### Scenario 2: Ollama user keeps the rich experience
An Ollama user selects the "Ollama" preset. Auto-detection finds the running server,
the health badge shows live status, and the model list comes from installed models —
exactly as before this feature. **Test**: existing detection UI unchanged under the
Ollama preset.

### Scenario 3: Cloud user
A user pastes an API key and a cloud base URL. The extension stores credentials
locally (chrome.storage), lists available models, and routes all features to that
endpoint. **Test**: model list fetch + one completion against a hosted endpoint.

### Scenario 4: Semantic search across providers
Semantic search works whenever the selected endpoint offers an embeddings capability,
and degrades gracefully (clear message, keyword fallback where present) when it does
not. **Test**: embedding round-trip on a capable endpoint; explicit degradation
message on a non-capable endpoint.

## Functional Requirements

- **FR-1 Single inference path**: All text generation and embedding requests across
  all pipelines use one OpenAI-compatible client. No pipeline may call a
  provider-specific protocol directly.
- **FR-2 Provider profile**: Settings define exactly one active provider profile:
  preset name, base URL, optional API key, selected model. One field set, no dual
  mode toggles.
- **FR-3 Presets**: Shipped presets are Ollama local, LM Studio, and Custom.
  Custom endpoints may be saved under a user-chosen name, listed in the preset
  dropdown alongside the shipped presets, selected again later, and deleted;
  only saved custom entries are deletable — shipped presets are permanent.
  A preset is a convenience default, never a lock-in; every field stays editable.
- **FR-3a Single-target health checking**: Connectivity checks apply only to
  the configured active endpoint. No scanning, auto-detection, or probing of
  other candidate endpoints.
- **FR-4 Model discovery**: The model selector populates from the endpoint's model
  list endpoint; manual entry remains possible for endpoints that do not implement it.
- **FR-5 Ollama enhancement gated by preset**: When the active preset is Ollama,
  auto-detection, rich status badge, and installed-model details behave as today.
  Other presets get reachability check + model list only.
  *(Amended 2026-08-26: auto-detection removed entirely — see FR-3a and the
  Health Monitoring section. The Ollama preset is configured like any other;
  only its endpoint is ever checked.)*
- **FR-6 Optional permissions**: Connecting to a new origin requests host permission
  at connect time (Chrome `optional_host_permissions` flow); localhost origins are
  always permitted.
- **FR-7 Credential safety**: API keys are stored via Chrome storage scoped to the
  extension, never logged, never sent anywhere except the configured endpoint.
- **FR-8 Graceful embedding degradation**: If the endpoint does not serve embeddings,
  semantic features report the limitation explicitly instead of failing silently.
- **FR-9 Migration**: Existing installs keep working after update — current Ollama
  settings map onto the Ollama preset automatically, no user action required.

## Key Entities

- **Provider Profile**: { preset, baseUrl, apiKey?, model } — the single source of
  truth for where AI calls go.
- **Preset**: named defaults for common stacks; carries a capability flag for
  provider-specific enhancements (today: only Ollama).
- **Inference Client**: the one component pipelines depend on; protocol-agnostic from
  the caller's perspective.
- **Health Status**: per-provider reachability + capability info surfaced in the UI.

## Health Monitoring (amended 2026-08-26)

The active endpoint is health-checked **periodically during the session**, not
only at startup:

- Lightweight probe (`GET /v1/models`) on an interval (default 30s, aligned with
  the existing monitoring heartbeat), plus an immediate re-probe after any
  connection failure surfaced by an inference call.
- Result drives the single dot indicator: green ● AI online / red ● AI offline.
  An endpoint dying mid-session flips the dot to offline within one interval.
- No auto-detection: if nothing is configured or the configured endpoint is
  unreachable, the dot shows offline. The system never searches for other
  endpoints (FR-3a).
- Ollama-specific detection services are retired from all live code paths; the
  universal probe is the only connectivity mechanism for every preset.

## Empirical Findings (Toolbox probe, 2026-08-25)

Verified live against a running Toolbox API (`127.0.0.1:8000`, llama-swap backend):

- `/v1/models` returns the chat catalog only — **the embedding model is
  intentionally excluded** and surfaced separately.
- `POST /v1/embeddings` works with OpenAI-format request/response; the embed
  model is addressed by name (`"embedding"`) supplied by the caller.
- `/v1/chat/completions` round-trips correctly (streaming supported).

**Consequence**: the provider profile carries an optional, separate
*embeddings model name* field alongside the chat model. Endpoints that list
their embed model in `/v1/models` still work — the field simply gets filled
from discovery or left at the endpoint's server-side default.

## Model Policy (decision, 2026-08-25)

**One chat workhorse per profile.** All generation tasks (summary, category,
tags, thinking, general) resolve through a single function
`resolveTaskModel(taskType)` which returns the profile's `model`. Per-task
temperatures stay in config.

Rationale:
- VRAM-light by construction: llama-swap loads one model; distinct models
  per task cause swap churn on 16 GB.
- Concurrency comes from parallel slots on ONE model (llama-swap
  `concurrencyLimit` / llama.cpp `--parallel`), not from multiple models.
- Quality floor: summaries — the core output — require ≥4B class; a single
  4B-class workhorse guarantees it everywhere.

**Extension point, not a lock-in**: per-task model overrides may be added later
as an optional profile field consulted inside `resolveTaskModel` only. No caller
will need changes. (Experiment candidate noted by user: 0.8B for tags.)

Default workhorse guidance for the Toolbox preset: `qwen-4b` (Q8_0, small tier).
Embeddings resolve separately via `embedModel`.

## Thinking Control Policy (decision, 2026-08-25)

The OpenAI-compatible protocol defines no thinking control; conventions live at
three layers (middleware-specific, engine chat-template kwargs, vendor-specific).
The extension standardises on the **portable convention shared by llama.cpp
llama-server and vLLM**: `chat_template_kwargs: {"enable_thinking": bool}`.

- Applied to **local presets only** (`toolbox`, `ollama`, `lmstudio`) — strict
  cloud APIs reject unknown body fields, and `custom` is indistinguishable from
  a cloud URL, so it sends nothing.
- Defaults to **disabled** on local presets: thinking models otherwise burn the
  token budget in reasoning content and return empty content (empirically
  verified on qwen3.5). Callers opt in per call with `thinkingMode: 'on'`.
- Toolbox's own `thinking_mode` param is NOT used — the template-kwarg mechanism
  passes through Toolbox→llama-swap→llama-server unchanged (verified live both
  ways), keeping the app provider-generic rather than shaped around one stack.
- Verified live through the full local chain: default-off answers directly;
  opt-in thinks and still delivers content.

## Qwen Sampling Policy (decision, 2026-08-25)

The app proposes a Qwen workhorse (`qwen-4b`), so when a **Qwen model runs on a
local preset** the client auto-applies the official Qwen-recommended sampling
parameters (services/QwenSampling.js):

- Instruct (thinking off): temperature 0.7, top_p 0.8, top_k 20, min_p 0.0,
  presence_penalty 1.5, repetition_penalty 1.0
- Thinking mode: temperature 1.0, top_p 0.95, top_k 20, min_p 0.0,
  presence_penalty 1.5, repetition_penalty 1.0

Rules:
- Detection by model id containing `qwen` (case-insensitive) — any Qwen
  generation benefits, not just the proposed default.
- Merge order: explicit caller value > Qwen recommendation. Callers always win.
- Local presets only; cloud/custom endpoints receive only explicit values
  (top_k/min_p/repetition_penalty are llama.cpp extensions clouds reject).
- Coding-task and benchmark sampling tables deferred until a feature needs them.
- Verified live on qwen-4b via Toolbox→llama-swap→llama-server.

## Success Criteria

1. Chat, Analysis, Connections, Timeline all function against a Toolbox-style
   `/v1` endpoint with zero code changes between providers.
2. Ollama users lose nothing: detection, badge, and model detail intact.
3. A cloud endpoint works end-to-end with only URL + key entered in Settings.
4. No file outside the provider layer contains a hardcoded endpoint URL.

## Open Questions

- Does the Toolbox expose an embedding model on `/v1/embeddings`, and which?
  *(Empirical — first task of planning; determines whether semantic search needs a
  separate embedding profile.)*
- Should multiple saved profiles be switchable later (e.g. work/local), or is one
  active profile enough? *(Deferred until the single-profile version ships — do not
  build the mechanism before the need appears.)*

### Resolved

- ~~One universal client vs. parallel native-Ollama path?~~ → Universal client only;
  parallel paths drift and double testing cost. Detection machinery survives as a
  preset-gated UI enhancement, not a second inference route. *(Decision: 2026-08-25)*
- ~~Separate embedding profile needed?~~ → No. Toolbox probe confirmed embeddings on
  `/v1/embeddings` in OpenAI format; one profile suffices, with a separate optional
  *embeddings model name* field because some endpoints exclude the embed model from
  their model catalog (Toolbox does, by design). *(Resolved empirically: 2026-08-25)*

> 🔭 **Future, out of scope for 010**: Toolbox-style endpoints accept extended request
> fields (thinking mode/budget, preset profiles, sampling overrides). A later phase
> could surface these as advanced per-provider options; nothing in this spec's model
> needs to change to allow it.

---

## Amendment B — Single-Model Policy & Per-Task Thinking (implemented 2026-08-26)

**Trigger**: End-to-end testing surfaced two design gaps that the original spec
left implicit. Both are now resolved in code on branch `010-openai-compatible-provider`.

### B.1 One workhorse model, derived — no hardcoded names
- `resolveTaskModel(taskType)` returns **only** the user-configured
  `profile.model`. If empty → throws `"No AI model configured..."` (fail loud),
  never silently falls back to a vendor name.
- The prior `AIConfig.models` per-task preferred table (`qwen3:2B`,
  `qwen3:4B`, `nomic-embed-text`, …) was removed.
- All generation sites now route through `resolveTaskCall(taskType)` which returns
  `{ model, thinkingMode }` from one source of truth:
  `PipelineOrchestrator` (exploration/chat), `AnalysisPipeline` (analysis),
  `Summarizer` (summary), `ReRankingService` (rerank), `DescriptionFilter`
  (chat), `SemanticChunker` (chat title), `background.js` legacy + display paths.
- `EmbeddingService.resolveEmbedModel()` throws if `profile.embedModel` is empty
  (no `embeddinggemma` guess). Endpoint-agnostic: we cannot know a valid embed id.
- `EndpointHealthMonitor.selectRecommendedModel()` now suggests the first
  non-embedding model (was a hardcoded Qwen priority list) — suggestion only;
  the user still chooses.

### B.2 Thinking is per-task, hardcoded by us, not user-exposed
- Policy map `AIConfig.thinkingPolicy` (single source):
  `{ summary.synthesis, analysis, extraction, exploration → on }`,
  `{ summary.extraction, category, tags, chat, rerank → off }`.
- The Summary task (system core) uses thinking **only for the assembly steps**
  (chapter synthesis + final synthesis); per-chunk extraction stays off — best
  quality/latency balance on a small local LLM.
- The hardcoded `<think:6124c78e>\n\n` directive previously injected into the summary
  prompts was **removed** — it fought the API `enable_thinking` flag and is why
  thinking never engaged.
- `AIClient._providerExtras` sends `chat_template_kwargs.enable_thinking` for
  local-style stacks: `ollama`/`lmstudio` presets **and `custom` when baseUrl is
  localhost/127.0.0.1**. Cloud hosts (api.openai.com, *.openai.azure.com, …) get
  no extras (strict APIs reject unknown body fields). Per-task thinking value
  comes from the policy map; an explicit caller `thinkingMode` still wins.

### B.3 Archive (verified no live dependency)
- `AIModelSelector.js` and `background.selectBestModel()` (Qwen/Lexi/Gemma
  priority chains) archived to `services/archive/` and `tests/.../archive/`.
  Verified: `AIModelSelector` was instantiated only in tests; `selectBestModel`
  only at a legacy "Simple AI prompt" branch (now uses `resolveTaskModel`) and a
  `getOllamaInfo` display path (now `models[0]`). No production inference relied
  on them.

### B.4 Live e2e validation (2026-08-26, against Toolbox `127.0.0.1:8000`)
Probe used the REAL `AIClient` / `AIConfiguration` / `ProviderProfile` modules
(no mocks), driving a real profile (custom preset, `model: qwen-4b`,
`embedModel: embedding`):
- `resolveTaskModel('summary')` → `qwen-4b` (no hardcoded `qwen3:4B`). ✅
- `summary.synthesis` → `{qwen-4b, thinking:on}`; `summary.extraction` →
  `{qwen-4b, thinking:off}`; `analysis` → `{qwen-4b, thinking:on}`. ✅
- Live `generate` with `thinkingMode:'on'` returned the correct answer
  (`"4"`) after reasoning; `thinkingMode:'off'` returned instantly. ✅
- Live `embeddings('embedding', …)` → 768-dim vector. ✅
- Unset model → `"No AI model configured…"` fail-loud (as designed). ✅

### B.5 Bug found + fixed during e2e: thinking responses
- `AIClient.chat` returned empty `content` when the model replied with
  `reasoning_content` (OpenAI thinking format) and the answer landed in
  `content` only after reasoning consumed the budget. Two fixes:
  1. Added `stripThinking()` (exported) as a safety net for providers that
     embed `` in `content` — strips the block, returns the post-think answer.
  2. **`maxTokens` must be generous on thinking tasks** — a small cap truncates
     reasoning and yields empty `content`. Summary synthesis already uses
     `maxTokens: 12000`; analysis/exploration pass no cap (no truncation). Do
     NOT add low `maxTokens` caps to any `thinking:on` task.
