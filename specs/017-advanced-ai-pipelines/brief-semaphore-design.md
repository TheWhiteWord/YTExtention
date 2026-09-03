# Brief: Semaphore Implementation for System-Wide Concurrency Control

> **Spec**: 017-advanced-ai-pipelines  
> **Date**: 2026-09-03  
> **Status**: Requirements brief for specialist design

---

## Goal

Design a correct, production-ready `Semaphore` class that gates concurrent AI inference calls in a Chrome MV3 extension. The Semaphore is the low-level primitive behind `ConcurrencyManager`, which serializes LLM chat calls and embedding calls to prevent VRAM overload on local inference stacks (Ollama/llama.cpp).

We need a **complete, self-contained implementation** — not a description of one. The specialist must deliver code that can be dropped into `lib/Semaphore.js` as-is.

---

## What It Does

The Semaphore limits how many async operations may run concurrently. When a caller wants to run an AI call, they `acquire()` a slot. If all slots are taken, the caller waits in a FIFO queue until a slot frees up (or until a timeout elapses). When the operation finishes, it calls the returned `release()` function to free the slot for the next waiter.

Two Semaphores are managed by `ConcurrencyManager`:
- **LLM semaphore** — default `maxConcurrent = 1` for local inference (serialize all LLM chat calls)
- **Embedding semaphore** — default `maxConcurrent = Infinity` (unlimited, embeddings use a smaller model and don't compete for the same VRAM)

---

## How It's Used (Consumers)

### 1. `ConcurrencyManager.js` (primary consumer)

```javascript
// Construction
this.llmSemaphore = new Semaphore(settings.maxConcurrentLLM ?? 1);
this.embedSemaphore = new Semaphore(settings.maxConcurrentEmbed ?? Infinity);

// Usage pattern — wrap an async fn with acquire/release
async _callWithSemaphore(semaphore, fn) {
  const release = await semaphore.acquireWithTimeout(30000); // 30s timeout
  try {
    return await fn();
  } finally {
    release();
  }
}

// Status reporting — reads current state
getStatus() {
  if (this.llmSemaphore.isFull()) {
    return { state: 'busy', queueLength: this.llmSemaphore.queueLength };
  }
  return { state: 'idle', queueLength: 0 };
}
```

Key observations:
- `acquireWithTimeout(ms)` must return a **release function** (not a token or object)
- `isFull()` is called as a method
- `queueLength` is accessed as a **property/getter** (not a method call)
- `maxConcurrent` can be `Infinity` (the embedding default)

### 2. `AIClient.js` — wraps all LLM chat calls

```javascript
async generate(model, prompt, options = {}) {
  const result = await concurrencyManager.callLLM(() =>
    this.chat(model, [{ role: 'user', content: prompt }], options)
  );
  return { content: result.content, raw: result.raw };
}

async embeddings(model, text, options = {}) {
  // ...
  const response = await concurrencyManager.callEmbedding(() =>
    this._fetchWithRetry('embeddings', ...)
  );
  // ...
}
```

### 3. `EmbeddingService.js` — wraps all embedding calls

```javascript
static async generateEmbedding(text) {
  // ...
  const data = await concurrencyManager.callEmbedding(() =>
    aiClient.embeddings(model, text)
  );
  // ...
}
```

### 4. `EndpointHealthMonitor.js` — reads semaphore state

```javascript
const concurrencyStatus = concurrencyManager.getStatus();
if (concurrencyStatus.state === 'busy') {
  // Skip health check, emit 'busy' event
  return { success: true, connected: true, status: 'busy', queue: concurrencyStatus.queueLength };
}
```

---

## API Contract (Exact Surface)

The Semaphore must expose:

| Member | Type | Description |
|--------|------|-------------|
| `constructor(maxConcurrent)` | method | `maxConcurrent` is a positive integer or `Infinity` |
| `acquire()` | method → `Promise<() => void>` | Returns a Promise that resolves to a **release function**. If a slot is free, resolves immediately. Otherwise queues the caller. |
| `acquireWithTimeout(ms)` | method → `Promise<() => void>` | Like `acquire()`, but rejects with an Error if no slot becomes available within `ms` milliseconds. Must remove the caller from the queue on timeout. |
| `isFull()` | method → `boolean` | Returns `true` if all slots are currently taken (`current >= max`) |
| `queueLength` | getter → `number` | Number of callers currently waiting in the queue |

Internal (but must exist):
- `_release()` — returns the release function that decrements `current` and hands the next slot to the first waiter

---

## Behavioral Requirements

### FIFO Ordering
Waiters must be served in the order they called `acquire()`. The first caller to wait gets the first slot that frees up.

### Release Semantics
- `release()` must decrement the current count by exactly 1
- After decrementing, if the queue is non-empty, the next waiter must be dequeued and given a slot **immediately** (its Promise resolves)
- The release function returned to the new waiter must itself release correctly when called

### Timeout Behavior
- `acquireWithTimeout(ms)` must start a timer when called
- If the timer fires before a slot is acquired, the caller must be **removed from the queue** and the Promise must reject with an Error
- If a slot is acquired before the timer fires, the timer must be cleared
- The error message should include the timeout duration (e.g., `"AI is busy — request timed out after 30000ms"`)

### Infinity Handling
- When `maxConcurrent` is `Infinity`, `acquire()` must always resolve immediately (never queue)
- `isFull()` must return `false` when `maxConcurrent` is `Infinity`
- `queueLength` must be `0` when `maxConcurrent` is `Infinity`

### Edge Cases to Handle
- Multiple rapid `acquire()` calls when slots are available — each should get its own slot
- `release()` called when the queue is empty — should just decrement, no error
- `acquireWithTimeout()` where the timer fires but the caller was already dequeued by a release — must not double-resolve or throw
- `maxConcurrent = 1` (the LLM default) — must strictly serialize: only one operation at a time

---

## Constraints

1. **No external dependencies** — pure JavaScript, runs in a Chrome extension service worker (ES2020+, no Node.js APIs)
2. **ES module export** — must be exportable as `export class Semaphore { ... }` (or default export)
3. **No async constructor** — construction must be synchronous
4. **No event emitters or callbacks** — the API is Promise-based only
5. **Thread safety not required** — JavaScript is single-threaded; no need for locks or atomics
6. **Memory safety** — the queue must not grow unboundedly; callers that time out must be removed

---

## What We Need From You

Deliver a **complete `lib/Semaphore.js` implementation** that:

1. Satisfies the exact API contract above
2. Handles all behavioral requirements and edge cases
3. Is self-contained (no imports, no external state)
4. Includes a brief explanation of your design choices (why this approach over alternatives)
5. Includes a short test or reasoning that proves correctness for:
   - FIFO ordering
   - Timeout rejection + queue cleanup
   - Infinity handling
   - Release-then-dequeue chain

Do **not** modify `ConcurrencyManager.js`, `AIClient.js`, `EmbeddingService.js`, or `EndpointHealthMonitor.js`. The Semaphore must be a drop-in replacement that works with the existing consumer code unchanged.

---

## Non-Goals

- Fairness policies beyond FIFO (no priority queues, no starvation prevention)
- Re-entrancy (a single caller calling `acquire()` twice without releasing)
- Cancellation tokens (timeout is the only cancellation mechanism)
- Metrics or observability (the consumers read `isFull()` and `queueLength` directly)
- Dynamic `maxConcurrent` changes at runtime (set once at construction)

---

## Context: Why This Exists

On local inference (Ollama/llama.cpp), parallel LLM calls compete for a single GPU context. When saving a video, the summarization pipeline fires multiple LLM calls simultaneously. The model can't handle concurrent requests, causing:

1. **"AI offline" false positives** — the health check fails because the model is busy, not actually offline
2. **VRAM exhaustion** — `Cannot fit llm` errors or OOM crashes
3. **Degraded quality** — context switching overhead makes parallel slower than serial

The Semaphore serializes these calls so only one LLM call runs at a time (for local inference), while allowing embeddings to run concurrently (they use a smaller model).

---

## Output Format

Please provide:

1. **The complete `Semaphore.js` code** (ready to paste into `lib/Semaphore.js`)
2. **Design rationale** (2-4 sentences on why this implementation is correct)
3. **Correctness argument** (how you verified FIFO, timeout, Infinity, and release chain)
4. **Any assumptions or caveats** (things the integrator should know)
