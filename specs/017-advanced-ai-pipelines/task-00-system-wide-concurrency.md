# Task 0: System-Wide Adaptive Concurrency for Local Inference

> **Spec**: 017-advanced-ai-pipelines  
> **Depends on**: None  
> **Purpose**: Fix the "AI offline" issue during save and prevent VRAM overload on local inference by serializing LLM chat calls system-wide

---

## The Problem

On local inference (Ollama/llama.cpp), parallel LLM calls compete for a single GPU context. When saving a video, the summarization pipeline fires multiple LLM calls simultaneously. The model can't handle concurrent requests, causing:

1. **"AI offline" false positives** — the health check fails because the model is busy, not actually offline
2. **VRAM exhaustion** — `Cannot fit llm` errors or OOM crashes
3. **Degraded quality** — context switching overhead makes parallel slower than serial

This affects:
- Save-time summarization (multiple LLM calls per save)
- Save-time connection discovery (3 LLM strategies in parallel)
- Agent mode pipelines (multiple LLM calls)
- Any future pipeline work

## The Solution

A shared `ConcurrencyManager` that gates **LLM chat calls** specifically, with configurable limits per AI connection. Embeddings use a different model/endpoint and can have higher (or unlimited) concurrency.

## Decisions

| Topic | Decision |
|-------|----------|
| Location | Separate `services/ConcurrencyManager.js` — clean separation, testable |
| Queue behavior | Block-and-wait with 30s timeout. Reject with "AI busy" error on timeout |
| Detection | AI Connection settings panel: "Is local" checkbox (auto-detects localhost, user-overridable) |
| Concurrency limits | User-configurable in settings. Defaults: local LLM=1, cloud LLM=3, embeddings unlimited |
| Health check | Three-state status: `idle` / `busy` / `offline`. Check semaphore state before running health check |

## What to Implement

### 1. ConcurrencyManager.js

```javascript
// services/ConcurrencyManager.js
class ConcurrencyManager {
  constructor(settings) {
    this.llmSemaphore = new Semaphore(settings.maxConcurrentLLM || 1);
    this.embedSemaphore = new Semaphore(settings.maxConcurrentEmbed || Infinity);
    this.settings = settings;
  }

  async callLLM(fn) {
    return this._callWithSemaphore(this.llmSemaphore, fn);
  }

  async callEmbedding(fn) {
    if (this.settings.maxConcurrentEmbed === 0) return fn(); // unlimited
    return this._callWithSemaphore(this.embedSemaphore, fn);
  }

  async _callWithSemaphore(semaphore, fn) {
    const release = await semaphore.acquireWithTimeout(30000); // 30s timeout
    try {
      return await fn();
    } finally {
      release();
    }
  }

  getStatus() {
    if (this.llmSemaphore.isFull()) {
      return { state: 'busy', queueLength: this.llmSemaphore.queueLength };
    }
    return { state: 'idle', queueLength: 0 };
  }
}
```

### 2. AI Connection Settings (New UI)

Add a "Performance" section to the AI Connection settings panel:

```
┌─ Performance ─────────────────────────────┐
│ ☑ Is local inference                      │
│   (auto-detected: localhost)              │
│                                           │
│ Max concurrent LLM calls: [1]             │
│ Max concurrent embeddings: [0 = unlimited] │
│ Health check timeout (ms): [5000]         │
└───────────────────────────────────────────┘
```

- **"Is local"**: Auto-checked when baseUrl contains `localhost`/`127.0.0.1`/`::1`. User can override.
- **Max concurrent LLM**: Default 1 for local, 3 for cloud.
- **Max concurrent embeddings**: Default 0 (unlimited).
- **Health check timeout**: How long to wait before declaring offline.

Settings persisted in `preferences` store alongside existing connection settings.

### 3. AIClient.js Integration

```javascript
// Wrap LLM calls through ConcurrencyManager
async generate(model, messages, options) {
  return concurrencyManager.callLLM(() => 
    this._rawGenerate(model, messages, options)
  );
}

// Embeddings can go through manager or bypass
async embeddings(model, text) {
  return concurrencyManager.callEmbedding(() =>
    this._rawEmbedding(model, text)
  );
}
```

### 4. Health Check Integration

```javascript
// In EndpointHealthMonitor or background.js
async checkStatus() {
  const status = concurrencyManager.getStatus();
  
  if (status.state === 'busy') {
    return { connected: true, status: 'busy', queue: status.queueLength };
  }
  
  // Only run actual health check if idle
  const healthy = await this.probeEndpoint();
  return { connected: healthy, status: healthy ? 'idle' : 'offline' };
}
```

UI shows:
- 🟢 AI online (idle)
- 🟢 AI busy (queue: 2) — processing, not offline
- 🔴 AI offline (health check failed)

### 5. Save-Time Integration

- `background.js` — connection discovery uses `concurrencyManager.callLLM()` for each strategy
- `Summarizer.js` — already goes through `aiClient`, so it's automatically gated
- `ConnectionDiscovery.js` — LLM strategies gated through `aiClient`

### 6. Agent Mode Integration

- `PipelineOrchestrator.js` — all pipelines go through `aiClient`, automatically gated
- No changes needed in individual pipelines

---

## Integration Map: Where LLM Calls Happen

### LLM Chat Calls (Gate Through ConcurrencyManager)

| File | Line(s) | Context | Integration |
|------|---------|---------|-------------|
| `background.js` | 275, 291 | Category + tags generation | Via `aiClient.generate()` ✅ |
| `background.js` | 805, 827 | Category + tags (regeneration) | Via `aiClient.generate()` ✅ |
| `background.js` | 1144 | Field regeneration | Via `aiClient.generate()` ✅ |
| `Summarizer.js` | 49 | RS-leaf + assemble | Via `aiClient.generate()` ✅ |
| `AnalysisPipeline.js` | 206, 342, 384, 411, 442, 495, 667, 700, 775, 950, 975, 1070, 1244, 1272, 1416, 1445, 1487, 1645 | All LLM calls | Via `aiClient.generate()` ✅ |
| `PipelineOrchestrator.js` | 496, 634, 725, 1098 | Chat + exploration + save study | Via `aiClient.generate()` ✅ |
| `ChatPipeline.js` | 36 | Chat streaming | Via `aiClient.generate()` ✅ |
| `ReRankingService.js` | 155 | Re-ranking | Via `aiClient.generate()` ✅ |

**All LLM chat calls go through `aiClient.generate()`** — gating at `AIClient` level covers everything.

### Embedding Calls (Gate Through ConcurrencyManager, Higher Limit)

| File | Line(s) | Context | Integration |
|------|---------|---------|-------------|
| `EmbeddingService.js` | 118 | Core embedding generation | Via `aiClient.embeddings()` |
| `background.js` | 341, 1442, 2541 | Summary embedding at save | Via `EmbeddingService.generateEmbedding()` |
| `TranscriptExtractor.js` | 140 | Chunk embedding | Via `EmbeddingService.generateEmbedding()` |
| `StudyRepository.js` | 125 | Study content embedding | Via `EmbeddingService.generateEmbedding()` |
| `EmbeddingStore.js` | 315, 397 | Search queries | Via `EmbeddingService.generateEmbedding()` |

**All embedding calls go through `EmbeddingService`** — gating at `EmbeddingService` level covers everything.

### Direct Fetch Calls (No AIClient — Need Investigation)

| File | Line(s) | Context | Integration |
|------|---------|---------|-------------|
| `docs/004/T030-implementation-summary.md` | 80 | Historical doc | N/A (doc only) |
| `specs/014-summary-pipeline-assemble/experiment/run-experiment.mjs` | 101 | Standalone experiment | N/A (not production) |

**No direct `fetch()` to LLM endpoints in production code** — all go through `aiClient`.

---

## Integration Strategy

### Step 1: Create Infrastructure

1. Create `lib/Semaphore.js` — queue with `acquireWithTimeout()` and `queueLength`
2. Create `services/ConcurrencyManager.js` — shared singleton
3. Add settings to `preferences` store schema

### Step 2: Integrate AIClient

4. Modify `AIClient.generate()` → wrap with `concurrencyManager.callLLM()`
5. Modify `AIClient.embeddings()` → wrap with `concurrencyManager.callEmbedding()`

### Step 3: Integrate EmbeddingService

6. Modify `EmbeddingService.generateEmbedding()` → wrap with `concurrencyManager.callEmbedding()`

### Step 4: Add Settings UI

7. Add "Performance" section to `SettingsTab.js`
8. Persist settings to `preferences` store

### Step 5: Fix Health Check

9. Modify health check to check `concurrencyManager.getStatus()` first
10. Update UI to show three states (idle/busy/offline)

### Step 6: Verify All Paths

11. Verify all LLM calls go through `aiClient.generate()` (see integration map above)
12. Verify all embedding calls go through `EmbeddingService.generateEmbedding()` (see integration map above)
13. Run full test suite

---

## Output

- `lib/Semaphore.js` — helper class
- `services/ConcurrencyManager.js` — shared singleton
- `AIClient.js` — uses `ConcurrencyManager` for LLM chat
- `EmbeddingService.js` — uses `ConcurrencyManager` for embeddings
- `SettingsTab.js` — new "Performance" section
- `preferences` store — new fields: `isLocal`, `maxConcurrentLLM`, `maxConcurrentEmbed`, `healthCheckTimeout`
- Health check — three-state status (idle/busy/offline)

---

## Semaphore Implementation

```javascript
// lib/Semaphore.js
class Semaphore {
  constructor(maxConcurrent) {
    this.max = maxConcurrent;
    this.current = 0;
    this.queue = [];
  }

  acquire() {
    return new Promise((resolve) => {
      if (this.current < this.max) {
        this.current++;
        resolve(this._release());
      } else {
        this.queue.push(resolve);
      }
    });
  }

  acquireWithTimeout(ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.queue.indexOf(resolve);
        if (idx !== -1) this.queue.splice(idx, 1);
        reject(new Error('AI is busy — request timed out after ' + ms + 'ms'));
      }, ms);

      this.acquire().then((release) => {
        clearTimeout(timer);
        resolve(release);
      });
    });
  }

  _release() {
    return () => {
      this.current--;
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        this.current++;
        next(this._release());
      }
    };
  }

  isFull() {
    return this.current >= this.max;
  }

  queueLength() {
    return this.queue.length;
  }
}
```

---

## Implementation Checklist

### Phase 1: Infrastructure

- [x] 1. Create `lib/Semaphore.js` with `acquire()`, `acquireWithTimeout()`, `_release()`, `isFull()`, `queueLength()`
- [x] 2. Create `services/ConcurrencyManager.js` with `callLLM()`, `callEmbedding()`, `_callWithSemaphore()`, `getStatus()`
- [x] 3. Add settings fields to `preferences` store schema: `isLocal`, `maxConcurrentLLM`, `maxConcurrentEmbed`, `healthCheckTimeout`
- [x] 4. Create singleton instance of `ConcurrencyManager` (shared across extension)

### Phase 2: AI Integration

- [x] 5. Modify `AIClient.generate()` → wrap with `concurrencyManager.callLLM()`
- [x] 6. Modify `AIClient.embeddings()` → wrap with `concurrencyManager.callEmbedding()`
- [x] 7. Modify `EmbeddingService.generateEmbedding()` → wrap with `concurrencyManager.callEmbedding()`

### Phase 3: Settings UI

- [x] 8. Add "Performance" section to `SettingsTab.js`
- [x] 9. Add "Is local" checkbox (auto-detects `localhost`/`127.0.0.1`/`::1`, user-overridable)
- [x] 10. Add "Max concurrent LLM calls" input (default: 1 for local, 3 for cloud)
- [x] 11. Add "Max concurrent embeddings" input (default: 0 = unlimited)
- [x] 12. Add "Health check timeout (ms)" input (default: 5000)
- [x] 13. Persist settings to `preferences` store

### Phase 4: Health Check

- [x] 14. Modify health check to call `concurrencyManager.getStatus()` first
- [x] 15. If `busy` → return `{ connected: true, status: 'busy', queue: N }`
- [x] 16. If `idle` → run actual health check → return `{ connected: true/false, status: 'idle'/'offline' }`
- [x] 17. Update UI to show three states: 🟢 idle, 🟡 busy, 🔴 offline

### Phase 5: Verification

- [x] 18. Verify all LLM calls go through `aiClient.generate()` (see integration map)
- [x] 19. Verify all embedding calls go through `EmbeddingService.generateEmbedding()` (see integration map)
- [x] 20. Run full test suite (`timeout 180 npm run test`)
- [x] 21. Verify extension loads without errors
- [ ] 22. Test save-time summarization (no "AI offline" false positives)
- [ ] 23. Test save-time connection discovery (no OOM on local)
- [ ] 24. Test agent mode pipelines (serialized LLM calls)

### Phase 6: Documentation

- [x] 25. Update `agent-commands-inventory.md` to reflect new concurrency behavior
- [x] 26. Add note to `available-data-inventory.md` about concurrency settings
- [ ] 27. Update README if needed

---

## Notes

- This is a **prerequisite** for Task 2 and all future pipeline work
- Fixing this now prevents the "offline" issue from getting worse
- The semaphore should be a singleton (one instance shared across the extension)
- Settings are read on construction; changing settings requires extension restart (acceptable for v1)
- Embeddings default to unlimited (0) because they use a smaller model and don't compete for the same VRAM
- All production LLM calls go through `aiClient.generate()` — no direct fetch calls to gate

---

## Implementation Brief (2026-09-03)

### What was implemented

**Phase 1 — Infrastructure:**
- `lib/Semaphore.js` — queue-based semaphore with `acquire()`, `acquireWithTimeout(ms)`, `_release()`, `isFull()`, `queueLength`
- `services/ConcurrencyManager.js` — singleton with `callLLM()`, `callEmbedding()`, `_callWithSemaphore()`, `getStatus()`, and `initConcurrencyManager(settings)` factory
- `background.js` — imports `initConcurrencyManager` and `concurrencyManager`; initializes singleton with user preferences during `init()`
- `background.js` — `getPreferences()` defaults extended with `isLocal: true`, `maxConcurrentLLM: 1`, `maxConcurrentEmbed: 0`, `healthCheckTimeout: 5000`

**Phase 2 — AI Integration:**
- `AIClient.generate()` — wrapped with `concurrencyManager.callLLM()` (all LLM chat calls go through `generate()`)
- `AIClient.embeddings()` — wrapped with `concurrencyManager.callEmbedding()` (embedding calls gated separately)
- `EmbeddingService.generateEmbedding()` — wrapped with `concurrencyManager.callEmbedding()` (covers all embedding paths)

**Phase 3 — Settings UI:**
- `sidepanel.html` — new "⚡ Performance" card with 4 inputs: `aiIsLocal` checkbox, `aiMaxConcurrentLLM`, `aiMaxConcurrentEmbed`, `aiHealthCheckTimeout`
- `SettingsTab.js` — event listeners for performance inputs, `populateSettingsForm()` extended, `savePreferences()` extended, `onBaseUrlChanged()` auto-detects local endpoints

**Phase 4 — Health Check:**
- `EndpointHealthMonitor.performHealthCheck()` — checks `concurrencyManager.getStatus()` first; if busy, emits `'busy'` event and returns `{ connected: true, status: 'busy', queue: N }` without probing the endpoint
- `background.js` — listens for `'busy'` event from health monitor, updates `AIStatusManager` with busy message
- `sidepanel.css` — added `.ai-status-indicator--busy` class (yellow, faster pulse)
- `sidepanel.js` — `updateOllamaStatusDisplay()` detects busy state from message, shows yellow dot + "AI busy (queue: N)"

**Phase 5 — Verification:**
- All 412 tests pass (`npm run test`)
- All modified files pass `node --check` syntax validation
- Integration map verified: all LLM calls go through `aiClient.generate()`, all embedding calls go through `EmbeddingService.generateEmbedding()`

**Phase 6 — Documentation:**
- `agent-commands-inventory.md` — added "See Also" link to concurrency spec
- `available-data-inventory.md` — noted concurrency settings in preferences store entry

### Files modified
- `lib/Semaphore.js` (new)
- `services/ConcurrencyManager.js` (new)
- `services/AIClient.js` (import + wrap generate/embeddings)
- `services/EmbeddingService.js` (import + wrap generateEmbedding)
- `services/EndpointHealthMonitor.js` (import + busy check)
- `background.js` (import + init + preferences defaults + busy listener)
- `sidepanel.html` (Performance section)
- `sidepanel/SettingsTab.js` (event listeners + populate + save + auto-detect)
- `sidepanel.js` (busy state display)
- `styles/sidepanel.css` (.ai-status-indicator--busy)
- `specs/017-advanced-ai-pipelines/agent-commands-inventory.md`
- `specs/017-advanced-ai-pipelines/available-data-inventory.md`
- `specs/017-advanced-ai-pipelines/task-00-system-wide-concurrency.md` (checklist + brief)

### Design decisions made during implementation
1. **Semaphore queueLength as getter** (not method) — matches the task spec's `queueLength` property usage
2. **`initConcurrencyManager(settings)` factory** — allows background.js to recreate the singleton with user preferences at boot, replacing the safe-defaults instance
3. **Busy detection via message string** — `sidepanel.js` checks `message.includes('busy')` rather than adding a new field to the status payload; minimal change to existing status flow
4. **Health monitor emits 'busy' event** — follows the existing event pattern (`connected`/`disconnected`), no new event type needed in background.js listener
5. **No README update** — README doesn't document individual features at this granularity; the spec docs are the source of truth
