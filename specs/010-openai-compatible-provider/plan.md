# Implementation Plan: OpenAI-Compatible Provider Layer

**Feature Branch**: `010-openai-compatible-provider`
**Spec**: [spec.md](./spec.md)
**Created**: 2026-08-25
**Status**: Draft

> This plan translates the spec into a phased build. Each phase names its
> falsification test. Detail exists only where the thinking is done.

---

## Current State (code survey, 2026-08-25)

| Fact | Evidence | Consequence |
|---|---|---|
| All HTTP funnels through one client with 5 methods | `services/OllamaAPIClient.js`: `getTags`, `generate`, `embeddings`, `chat`, `isAvailable`; singleton `ollamaClient` imported by ~10 files | Swap the protocol inside the client; callers change little |
| `chat()` already speaks OpenAI tool-call shapes | options.tools documented as "OpenAI-compatible format" | Pipelines need near-zero changes for chat |
| `generate()` and `embeddings()` use Ollama-native payloads | `/api/generate` `{model, prompt, options.num_predict}`; `/api/embeddings` `{model, prompt}` | These two methods get rewritten to `/v1/chat/completions` + `/v1/embeddings` |
| Model names per task are hardcoded | `AIConfiguration.js` `models.summary.preferred = 'qwen3:4B'` etc., consumed by `AIModelSelector` | Task routing must resolve against the profile's selected model(s), not a fixed name |
| No AI connection UI exists | URL lives only in code; `SettingsTab` handles content preferences only, prefs round-trip via background `get-preferences` | New connection section in Settings + new preference keys |
| Ollama-specific UI strings and flows | "Powered by Ollama", "Chat requires Ollama" notice, Ollama Setup Guide modal, `AIStatusManager` heartbeat in background.js | Copy becomes preset-aware; detection stack gated behind Ollama preset |

## Target Architecture

```
sidepanel/SettingsTab ──► provider profile {preset, baseUrl, apiKey?, model, embedModel}
        │                          stored in chrome.storage via background
        ▼
services/AIConfiguration ── resolves ACTIVE PROFILE (defaults if unset)
        │
        ▼
services/AIClient (replaces OllamaAPIClient; same 5-method surface)
        │   ├─ chat()       → POST {base}/v1/chat/completions
        │   ├─ generate()   → POST {base}/v1/chat/completions (single-user-message wrapper)
        │   ├─ embeddings() → POST {base}/v1/embeddings
        │   ├─ listModels() → GET  {base}/v1/models
        │   └─ isAvailable(){base}/v1/models HEAD/GET probe
        ▼
All pipelines/services (imports unchanged except module path)
```

**Presets** (constants module): `toolbox` (`http://127.0.0.1:8000/v1`), `ollama`
(`http://127.0.0.1:11434/v1`), `lmstudio` (`http://127.0.0.1:1234/v1`), `custom`
(all fields blank). Preset fills fields; fields stay editable. Only the `ollama`
preset carries `enhancedDetection: true`.

**Auth header rule**: `Authorization: Bearer <key>` sent only when apiKey is set.
Local endpoints unaffected.

---

## Phases

### P1 — Profile storage & configuration resolution ☑
Provider profile type + storage read/write; `AIConfiguration` resolves the active
profile over defaults; silent migration maps existing installs onto the `ollama`
preset (FR-9).
**Falsification test**: ☑ PASSED — fresh state yields exactly pre-010 behaviour
(default profile = legacy Ollama URL, `getOllamaUrl('chat')` returns
`http://127.0.0.1:11434/api/chat`); after saving a Toolbox profile, resolution
returns Toolbox values. 31 new assertions pass.
**Defects found during verification**: initial fallback storage was rebuilt per
call (no persistence within a context) — fixed to module-level store before commit.
**Regression check**: existing unit-suite failure set diffed identical
before/after change; pre-existing failures are environmental (suites fetch live
Ollama) or stale assertions from October — filed for later triage, not 010 work.

### P2 — Universal client ☑
New `AIClient` with the same method signatures as `OllamaAPIClient`; Ollama-native
payloads replaced by OpenAI-compatible ones; auth header rule; timeout/retry logic
carried over and capped.
**Falsification test**: ☑ PASSED — live calls against Toolbox (`127.0.0.1:8000/v1`)
succeeded for model list (10 models), chat, generate-equivalent, embeddings
(768 dims, `embedding` model), availability probe. 26 offline stub-based assertions
also pass.
**Defects found during verification**:
1. Thinking-model trap: qwen3.5 defaults to reasoning; without a control the token
   budget burns in `reasoning_content` and content comes back empty. Toolbox-only
   `thinking_mode` param added behind `_providerExtras()` preset gate, defaulting
   to `'off'`; callers opt in with `thinkingMode:'on'`. Strict endpoints (OpenAI)
   reject unknown fields — extras must never be sent unconditionally.
2. Retry loop treated its own non-retriable HTTP errors as network failures and
   retried 400s up to the cap; fixed with an explicit fatal-error flag.
3. Initial retry used the global reconnect counter (`maxConsecutiveFailures=10`),
   far too high for request-scoped retries; capped at 2.
**Model policy note**: profile default workhorse set to `qwen-4b` per user decision
(summaries require ≥4B class); one-model resolution keeps VRAM-light behaviour,
per-task overrides remain possible later inside `resolveTaskModel`.

### P3 — Caller migration ☑
Re-pointed all non-archive imports to `AIClient`; response shapes updated
(`response.response` → `response.content`, ~40 sites); hardcoded `'qwen3:4B'`
model literals replaced by `resolveTaskModel()`; Summarizer's raw fetch to
`127.0.0.1:11434` rewritten through the client; EmbeddingService resolves its
embed model from the profile.
**Falsification test**: ☑ PASSED — grep proves zero non-archive references to
`OllamaAPIClient`/`ollamaClient`; full-suite per-suite results diffed identical
to the pre-P3 baseline (14/14 suites); live Summarizer round-trip via the
profile on Toolbox returned `SUMMARY-PATH-OK`.
**Defects found during verification**:
1. `listModels()` initially read only the OpenAI shape (`data.data`); legacy
   Ollama-shaped responses (`{models:[{name}]}`) from old test mocks returned
   empty lists. Client now accepts both shapes — also a robustness win for
   real endpoints that deviate.
2. Test dependency keys (`ollamaClient:`) no longer matched the renamed
   constructor params, silently degrading intent detection to its fallback;
   fixed in the affected suites (PipelineOrchestrator, ai-model-selector mock
   extended for `/v1/models`, Summarizer instantiation assertion relaxed since
   the model is now resolved lazily).

### P4 — Settings UI & permissions ☑
AI Connection card in the settings tab: preset dropdown (fields auto-fill, stay
editable), base URL with origin-only rule, optional API key (password field),
model picker fed by `/v1/models` with refresh button and manual-entry fallback,
optional embeddings model field, Test & Save flow. Background gained three
message handlers (`get/save-provider-profile`, `list-provider-models`); save runs
a non-fatal reachability probe. Manifest: fixed host permissions reduced to
YouTube; `optional_host_permissions` for http/https; runtime permission request
gated to non-local origins — localhost needs no prompt.
**Falsification test**: ☑ PASSED — data path verified live (save Toolbox profile →
probe reachable → listModels 10 entries); subsequently confirmed **in-browser by
the user**: extension reloaded, model dropdown populated after ↻, Test & Save
succeeded against running Toolbox.
**Defects found during browser verification (user-reported, fixed)**:
1. Dynamic `import()` is disallowed in MV3 service workers — provider modules
   moved to static imports in background.js.
2. Archived `AICoordinator` was still instantiated inside VideoEntryRepository,
   probing Ollama at every worker boot; removed.
3. Runtime-permission approach for localhost failed in practice (no reliable user
   gesture through message passing → CORS preflight rejected by FastAPI);
   localhost/127.0.0.1 restored to fixed host_permissions — granted at install.
   Remote origins keep optional permissions + runtime request.
4. Remaining hardcoded `127.0.0.1:11434/api/generate` calls in background.js
   migrated to aiClient; dead fallback/403/retry machinery deleted (~370 lines).

### P5 — Detection gating & copy sweep ☑
Provider-neutral copy sweep across sidepanel.html/sidepanel.js/background.js/
ChatTab.js: 'Powered by your local AI', 'Chat requires an AI connection — set
one up in Settings', 'AI offline. Start your AI endpoint…', neutralized setup
modal. Internal identifiers (ollamaStatus etc.) deliberately unchanged — no
user benefit, high churn. Detection path needed no gating work: getOllamaModels
already routes through aiClient.listModels() on the active profile, so the
health/status machinery serves every provider; the Ollama-specific detection
services (OllamaDetection/OllamaAvailabilityService/PrerequisiteChecker) are
no longer referenced by any non-archive code path.
**Falsification test**: ☑ PASSED — grep proves zero user-facing
Ollama-specific strings remain in live UI paths; full suite identical to
baseline; all touched files syntax-checked.
**Bonus cleanup**: dead archived-AICoordinator comment block and hardcoded
'test-ollama-direct' handler replaced with a universal 'test-ai-direct'
probe via resolveTaskModel().

### P6 — End-to-end verification & cleanup ☐
Full journey: save video → summary → semantic search → chat, twice (Toolbox, then
cloud or LM Studio if available). Then cleanup: move `OllamaAPIClient.js` to
`services/archive/`, update `manifest.json` host_permissions (drop fixed
`127.0.0.1:11434`, keep youtube), record measured results in this file.
**Falsification test**: the spec's Success Criteria 1–4 each demonstrated once.

---

## Amendment A — Single-Endpoint Model (2026-08-26)

User decision after live use: Ollama auto-detection makes logs and logic messy;
the extension should manage exactly one configured endpoint. Spec amended
(FR-3, FR-3a, FR-5 note, Health Monitoring section). Scope of the amendment:

**A1 — Preset list revision ☑**
Shipped presets reduced to `ollama`, `lmstudio`, `custom`; Toolbox preset removed
from shipped code. Saved custom endpoints appear in the dropdown by name.

**A2 — Named custom endpoints ☑**
saveCustomEndpoint/listSavedEndpoints/deleteCustomEndpoint in ProviderProfile;
update-in-place by id; baseUrl normalized like profiles. Only saved entries
deletable (built-ins aren't in the store).

**A3 — Periodic health monitoring ☑**
bootstrapAIStatus sets a 30s interval probing the active endpoint via
aiClient.isAvailable(); broadcasts online/offline through AIStatusManager.
check-ollama-status message handler now live-probes the profile too, so the
sidepanel dot reflects reality on demand.

**A4 — Detection retirement ☐ (final cleanup folded into P6)**
Remaining live references to OllamaDetection / OllamaAvailabilityService /
OllamaPrerequisiteChecker to be archived with Phase-9 leftovers in P6.

**A5 — Settings UI for the above ☑**
Preset dropdown merges shipped presets + saved endpoints (`saved:<id>` values);
🗑 delete button appears only for saved entries; "Save as (name)" field on
Custom saves a named entry; selecting a saved entry loads its fields and
Test & Save updates it in place. Deleting reverts selection to plain Custom.
**Defect found & fixed**: applyPreset('custom') failed its own validation
(empty baseUrl) making 'Custom' unselectable from scratch — bare-custom is now
a reset-to-blank that bypasses connection validation.

**A4 — Detection retirement ☐ → RESOLVED by P7 below**
Remaining live references to OllamaDetection / OllamaAvailabilityService /
OllamaPrerequisiteChecker are removed in P7 (unify on one health monitor).

---

## Amendment P7 — Unify on a single endpoint-agnostic health monitor (2026-08-26)

Investigation (no code yet): the four `services/Ollama*.js` files were measured.
Findings:

- `OllamaAvailabilityService` (676 LOC): heartbeat, retry/backoff, latency
  analytics, model list, event emitter, status cache. Its `performHealthCheck()`
  calls `aiClient.listModels()` — OpenAI-compatible, reads the **active profile**.
  Only the constructor's *default* baseUrl is Ollama-flavored, and it's overridden
  by options. → **logic is universal, name is misleading.**
- `OllamaStatusCache` (42 LOC): trivial shared `{connected, models}` cache. →
  **endpoint-agnostic, rename only.**
- `OllamaDetection` (918 LOC): core probes hit raw `/api/tags` (Ollama-native) and
  emit `ollama-*` DOM events. → **Ollama-specific probe layer; redundant with the
  service's `aiClient.listModels` path.**
- `OllamaPrerequisiteChecker` (600 LOC): "is Ollama installed/running → setup
  guide" UX, hardcodes `127.0.0.1:11434`. → **obsolete under single-endpoint
  model (user configures any endpoint, no auto-discovery).**

Decisive fact: **none of the four are imported by production code**
(`background.js`, `sidepanel*`, `lib/AIStatusManager.js`). Only tests/examples
consume them. Meanwhile Amendment A3 built a *second, thinner* monitor
(`setInterval → aiClient.isAvailable()`) in `background.js`. That duplication is
the "detector doesn't work well with the health check" symptom: two monitors
thinking they own the status.

**P7 plan (user-approved):**

**P7.1 — Rename & generalize (no logic rewrite)**
`OllamaAvailabilityService` → `EndpointHealthMonitor`; `OllamaStatusCache` →
`AIStatusCache`. Constructor default baseUrl stops forcing Ollama; it reads the
active profile via `aiClient` like everything else. Git rename + internal refs.

**P7.2 — Wire the rich monitor as the single source**
Instantiate `EndpointHealthMonitor` once in the background worker. Its `start()`
does initial check + `startHeartbeat()` (reuses `AIConfig.monitoring.*`). On state
change it emits `connected`/`disconnected` → push into `AIStatusManager`
(the same sink the dot already reads). Remove the A3 `setInterval` block.
Adds backoff + a `reconnect` event so the dot flips to green the moment the
endpoint returns, without waiting a full cycle.

**P7.3 — Delete the obsolete Ollama-specific files**
`OllamaDetection.js` + `OllamaPrerequisiteChecker.js` and their test files
(`ollama-availability` stays, renamed). Setup guidance already replaced by the
provider-neutral "AI Server Setup Required" modal in `sidepanel.html`.
Net deletion ≈ 1500 LOC of dead/duplicate code.

**P7.4 — Tests**
`ollama-availability.test.js` → `ai-endpoint-monitor.test.js` (rename + s/ollama/
endpoint); remove `ollama-detection` / `ollama-prerequisite` test files. Update
`tests/run-all.js`, integration, e2e, and `examples/enhanced-ai-coordinator.js`
references.

**P7.5 — Verify**
`npm run test` green, `node --check` on touched files, **then hand to user for
in-browser health check** (endpoint up → green; kill it → dot goes red within a
cycle; restart → flips green without manual refresh) **before committing.**

---

## Checkpoints

| After | Stop and reassess if |
|---|---|
| P2 | Toolbox rejects any payload shape — protocol assumptions wrong, revisit before migrating callers |
| P4 | Runtime permission flow blocks service-worker fetches — Chrome may require different permission strategy |
| P6 | Embedding dimension mismatch vs existing IndexedDB vectors — reindex strategy needed (out of scope unless hit) |

## Commitment Horizon

P1–P3 are committed. P4–P6 proceed in order but dissolve or reshape if earlier
phases teach something (e.g. if P2 reveals Toolbox-only request quirks, P2 grows
and P5 shrinks). Nothing beyond P6 is implied.

## Out of Scope (forward references)

- Toolbox extended controls (thinking mode/budget, preset profiles) — see spec 🔭 note
- Advanced sampling UI: deferred until a real need appears. Sampling resolves as
  *explicit caller > Qwen recommendation > none*, per task; a UI would add a fourth,
  ambiguous voice. When built, it must be per-task-type and slot into the documented
  merge order. Thinking on/off likewise stays task-owned in pipeline code.
- Re-indexing existing embedding vectors across providers — only if checkpoint P6 triggers it
