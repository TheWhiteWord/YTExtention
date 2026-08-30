# Plan 015 — Embedding Model Selection (Work Item 1)

**Branch:** `015-embedding` · **Spec:** `specs/015-embedding-model-selection/spec.md`
**Strategy:** one fix, behavior-preserving, with a real test gate. Build in
layers — fix the resolver, soften the dimension guard, add the test, verify.

---

## Task 1 — Make `resolveEmbedModel()` require a named model (reverses auto-detect)

**File:** `services/EmbeddingService.js:18-26`

The empty-field auto-detect path is removed (decision: embed model is required).
Replace the `return ''` branch with an actionable throw:

- If `profile.baseUrl` is unset/empty → throw actionable
  `"No AI endpoint configured. Open Settings → AI Endpoint and set the base URL, then save."`
- Else if `profile.embedModel` is empty → throw actionable
  `"No embeddings model configured. Open Settings → AI Connection and set the Embeddings Model (required), then save."`
- Else → `return profile.embedModel`.

(Work Item 1 first shipped auto-detect — this reverses it. The dimension guard
softening from the original Task 2 stays; WI2 turns it into a re-index signal.)

**Check:** `node tests/run-suite.mjs tests/unit/services/embedding-service.test.js <Class>`

## Task 2 — Soften the dimension guard

**File:** `services/EmbeddingService.js:27-28, 99-101`

- Remove the hardcoded `EMBEDDING_DIMENSIONS = 768` constant as a *hard* gate.
- Track `static resolvedDimensions = null`. On first successful embedding,
  record `resolvedDimensions = embeddingArray.length`.
- `generateEmbedding` validates: response is a non-empty array of finite numbers
  (keeps the real failure — empty/garbage vector). It no longer rejects on
  length ≠ 768.
- `normalize()` keeps its length check but against `this.resolvedDimensions`
  (set) — if a later call returns a different length, that is a real
  inconsistency; log a warning rather than hard-crash the whole run on the first
  mismatch during a single save (revisit if it causes churn — see Task 5 pitfall).

**Check:** a faked 1536-dim vector passes `generateEmbedding`'s validation.

## Task 3 — Log the resolved model once per multi-level run

**File:** `services/EmbeddingService.js` — `generateMultiLevelEmbeddings` (entry, ~307)

Add one `console.log` stating the effective embed model:
`profile.embedModel || '<endpoint-default>'`. This is the diagnostic the user
needs when auto-detect returns something unexpected. Keep it to a single line per
run (not per chunk).

**Check:** save log shows the effective model id (or `<endpoint-default>`).

## Task 4 — Unit test for the resolver + dimension guard

**New file:** `tests/unit/services/embedding-service.test.js` (hand-rolled
suite, self-exit — matches the repo's pattern).

Approach: inject a fake `aiClient` + fake `getActiveProfile` (the module imports
them at top level, so use the existing in-memory `ProviderProfile` override or a
small stub module). Cover:

1. `embedModel` empty + `baseUrl` set → `generateEmbedding` returns non-null
   `Float32Array` of the stub's returned length (stub returns 1536 dims to prove
   the softened guard).
2. `embedModel` set → stub received that exact id.
3. `baseUrl` unset (default profile) → `generateEmbedding` throws with
   "No AI endpoint configured".
4. Empty/non-array response from stub → throws ("Invalid embedding response").

Register in `tests/run-all.js` if the runner auto-discovers unit suites;
otherwise run via `node tests/run-suite.mjs tests/unit/services/embedding-service.test.js <Class>`.

**Check:** `node tests/run-suite.mjs tests/unit/services/embedding-service.test.js <Class>`
exits 0; `npm run test -- --unit` still green for the broader set.

## Task 5 — Verify end-to-end against the live endpoint (bounded)

Use the in-memory `ProviderProfile` recipe (see skill `references/e2e-via-inmemory-profile.md`)
with `embedModel: ''` pointed at the live Toolbox/llama-swap base. Confirm:
- a real embedding vector returns (auto-detect path works),
- the logged effective model shows `<endpoint-default>` or the endpoint's real
  default id.

**Pitfall to watch:** if the live endpoint's default embedding dim differs from
any previously-saved entries, retrieval consistency is a *separate* Work Item —
do not expand Task 5 into a re-index. Note it in the spec and stop.

---

## Verification sequence

1. `node --check services/EmbeddingService.js`
2. `node tests/run-suite.mjs tests/unit/services/embedding-service.test.js <Class>`
   → exit 0 (the real RED→GREEN gate for the resolver fix)
3. `timeout 180 npm run test` → confirm no new red suite; prove any pre-existing
   red was already red (`git stash` → re-run suite → `git stash pop`).
4. Live bounded probe (Task 5) with `embedModel: ''`.

## Commit

Group as one commit: `fix(015): resolve embed model empty→auto-detect, soften 768 dim guard`.
Commit verified-green (tests pass) before adding the next Work Item.

## Open items for later Work Items (this spec)

- **Work Item 2 (design recorded in spec.md):** Required Embeddings Model in
  Settings + re-index on model/dimension change. Schema-tag every embedding
  (`embeddingModel` + `embeddingDim`); detect at embed time; yellow-triangle box
  + "Re-index embeddings" button in Settings; background sweep; search filters to
  current model+dim until re-indexed. Implementation deferred — keep spec open.
- Batch-embed + retry/backoff tuning for the embedding path.
