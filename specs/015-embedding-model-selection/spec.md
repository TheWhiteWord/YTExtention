# Spec 015 — Embedding Model Selection

**Branch:** `015-embedding`
**Scope:** Make the embeddings model selector robust enough that embeddings
actually run for both configuration modes the Settings UI already supports:
(a) named embed model, and (b) empty embed model → endpoint auto-detect.

This spec is **open** — further embedding-related work lands here as new
top-level sections. What is below is Work Item 1 only.

---

## Context

The Settings UI has two valid states for the **Embeddings Model** field
(`sidepanel/SettingsTab.js` ↔ `aiEmbedModel`):

1. **Named** — user types a model id (e.g. `nomic-embed-text`,
   `text-embedding-3-small`). This is required by local setups that expose a
   single mixed endpoint and need the model named explicitly.
2. **Empty** — user leaves it blank. Intent: let the endpoint pick its own
   default embedding model. This is what makes cloud / dedicated-embedding
   endpoints and local stacks without a named default *just work* with no
   manual model id.

The profile schema (`services/ProviderProfile.js`) already documents `''` as
"server-side default" and `services/AIClient.embeddings()` already forwards the
model only `if (model)` — so the empty-model path is fully supported at the HTTP
layer. **The break is upstream, in `EmbeddingService.resolveEmbedModel()`.**

### Root cause (verified against code)

`services/EmbeddingService.js:18-26`:

```js
async function resolveEmbedModel() {
  const profile = await getActiveProfile();
  if (!profile.embedModel) {
    throw new Error('No embeddings model configured. ...set the Embeddings Model...');
  }
  return profile.embedModel;
}
```

It hard-throws the moment `embedModel` is empty — which is exactly the
"auto-detect" state the settings UI intentionally permits. So **mode (b) is
non-functional**: the empty field does not trigger auto-detection, it triggers
a loud failure. Every embed call (`generateEmbedding` → `aiClient.embeddings`,
line 90) routes through this guard, so the whole embedding pipeline is dead
whenever the field is blank.

Secondary issues observed while tracing the path:

- **Dimension assumption is brittle.** `EMBEDDING_DIMENSIONS = 768` is
  hardcoded (`EmbeddingService.js:28`) and `generateEmbedding` throws if the
  returned vector length differs (line 99-101). OpenAI `text-embedding-3-small`
  is 1536, `3-large` is 3072; many providers return other sizes. A correct
  auto-detect path will return *whatever the endpoint serves*, which will be
  rejected by the 768 guard for any non-embeddinggemma model.
- **No runtime carrier for the resolved model.** The resolved id is not logged
  or recorded, so when auto-detect misbehaves the user gets an opaque error with
  no way to see which model the endpoint actually used.
- **Failure handling differs per call site** — the save/re-analysis blocks
  (`background.js:1430`, `1852`) swallow embedding errors ("enhancement"),
  but `generateEmbedding` itself returns `null` on failure (line 122-125) and
  `generateMultiLevelEmbeddings` re-throws on a null leaf — two contradictory
  degradation contracts.

---

## Work Item 1 — Robust embed-model resolution (auto-detect + named)

### Goal
Embeddings run in **both** configuration modes. When the field is empty, the
endpoint's default embedding model is used (no model id sent, per
`AIClient.embeddings` contract). When the field is set, that id is used.

### Decisions (locked)

- **Keep the two-mode design.** No third mode. Empty = auto-detect, non-empty =
  explicit. This matches the Settings UI and the `AIClient.embeddings` contract
  (`model && { model }`).
- **`resolveEmbedModel()` returns `''` (not throw) when `profile.embedModel` is
  empty.** The "not configured" failure moves to a single, honest check:
  embeddings require `baseUrl` to be set. If the profile has no `baseUrl`, fail
  loud ("no endpoint configured"). If `baseUrl` is set but `embedModel` is
  empty, return `''` and let the endpoint supply its default.
- **`aiClient.embeddings('', text)` already omits `model`** — verified at
  `AIClient.js:251-256`. No change needed there. The fix is solely in
  `EmbeddingService.resolveEmbedModel()` + the dimension guard.
- **Dimension guard softened, not removed.** Stop hard-failing on a non-768
  vector. Capture the actual dimension from the first successful embedding and
  (a) validate against *that* rather than a constant, (b) record it for
  diagnostics. Vectors of any length are accepted; a zero-length / non-array
  response still fails (that means the endpoint returned nothing, which is a
  real error). This is a *capability* fix, not a quality regression — a vector of
  the "wrong" size is still a usable embedding for the library.

### Acceptance criteria

1. With `embedModel` **empty** and a valid `baseUrl`, `resolveEmbedModel()`
   returns `''` and `EmbeddingService.generateEmbedding(text)` produces a
   non-null `Float32Array` (length = whatever the endpoint returns). No throw.
2. With `embedModel` **set** to a valid id, that id is passed to
   `aiClient.embeddings` and a non-null vector is returned.
3. With `baseUrl` **unset** (default profile), `generateEmbedding` fails loud
   with an actionable message — no silent `null` that masks "not configured".
4. A returned vector of length ≠ 768 (e.g. 1536) is **accepted**, not thrown.
5. The resolved model id (explicit or `"<endpoint-default>"`) is logged once per
   `generateMultiLevelEmbeddings` run so mis-detection is diagnosable.
6. The two save/re-analysis embedding blocks (`background.js:1430`, `1852`)
   still treat a genuine embedding failure as non-fatal ("enhancement") — and
   now they actually reach the endpoint instead of dying at `resolveEmbedModel`.

### Out of scope (this item)
- Actual semantic-search retrieval quality, re-indexing existing entries whose
  dimension changed, multi-embedding-model routing. Tracked as later Work Items
  in this same spec.
- Preset defaults (`ProviderProfile.PRESETS.ollama.embedModel = 'nomic-embed-text'`)
  are left as-is; they seed the field, they do not force it.

---

## ⚠️ STANDALONE NOTE — further Work Items go HERE, not in other specs

This spec is the home for branch `015-embedding`'s remaining work. When the next
embedding item is scoped (e.g. re-indexing on dimension change, retrieval
consistency, batch embed), add it as a new top-level `## Work Item N` section
above this note. Do **not** prune this note until the branch's embedding work is
fully captured.

---

## Reference map (verified paths)

- `services/EmbeddingService.js:18-26` — `resolveEmbedModel()` (the bug)
- `services/EmbeddingService.js:27-28` — `MAX_TEXT_LENGTH`, `EMBEDDING_DIMENSIONS` (768 constant)
- `services/EmbeddingService.js:90` — `aiClient.embeddings(await resolveEmbedModel(), text)`
- `services/EmbeddingService.js:99-101` — dimension hard-fail guard
- `services/AIClient.js:251-256` — `embeddings(model, text)` omits `model` when falsy
- `services/ProviderProfile.js:13` — `embedModel: ''` = server-side default (documented)
- `services/ProviderProfile.js:25-53` — `PRESETS` seed `embedModel` (ollama → `nomic-embed-text`)
- `sidepanel/SettingsTab.js:150,219,247,317,335,352` — `aiEmbedModel` read/write
- `background.js:1430` and `1852` — `generateMultiLevelEmbeddings` call sites (swallow errors)
- `tests/integration/embedding-search.test.js` — integration test that mocks `embeddings`
  (no direct unit test for `EmbeddingService` exists yet — one is added in the plan)
