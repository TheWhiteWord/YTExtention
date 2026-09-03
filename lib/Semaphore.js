/**
 * Semaphore — FIFO async concurrency primitive for Chrome MV3 service workers.
 *
 * Gates concurrent AI inference calls to prevent VRAM overload on local
 * inference stacks (Ollama / llama.cpp). Designed as the low-level primitive
 * behind ConcurrencyManager.
 *
 * @example
 *   const sem = new Semaphore(1); // serialize LLM calls
 *   const release = await sem.acquireWithTimeout(30_000);
 *   try { return await llmCall(); } finally { release(); }
 */
export class Semaphore {
  /**
   * @param {number} maxConcurrent - Positive integer or Infinity.
   *   Pass Infinity to disable gating (embeddings use-case).
   */
  constructor(maxConcurrent) {
    if (
      (typeof maxConcurrent !== 'number') ||
      maxConcurrent <= 0
    ) {
      throw new RangeError(`Semaphore: maxConcurrent must be a positive number, got ${maxConcurrent}`);
    }

    /** @type {number} */
    this._max = maxConcurrent;

    /** @type {number} — slots currently occupied */
    this._current = 0;

    /**
     * FIFO queue of resolve callbacks. Each entry is a function that,
     * when called, resolves the waiting acquire() promise with a release fn.
     * @type {Array<() => void>}
     */
    this._queue = [];
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Acquire a slot. Resolves immediately if one is available, otherwise queues
   * the caller and resolves when a slot is released to it.
   *
   * @returns {Promise<() => void>} Resolves to a release function.
   */
  acquire() {
    // Fast path: Infinity mode always has a slot.
    if (this._current < this._max) {
      this._current++;
      return Promise.resolve(this._release());
    }

    // Slow path: no slot available — enqueue caller.
    return new Promise((resolve) => {
      this._queue.push(() => {
        // _current was already incremented by the releasing side.
        resolve(this._release());
      });
    });
  }

  /**
   * Acquire a slot with a timeout. Behaves like acquire(), but rejects if no
   * slot becomes available within `ms` milliseconds. Removes the caller from
   * the queue on timeout so it doesn't hold up later waiters.
   *
   * @param {number} ms - Timeout in milliseconds.
   * @returns {Promise<() => void>} Resolves to a release function, or rejects
   *   with an Error on timeout.
   */
  acquireWithTimeout(ms) {
    // Fast path: Infinity or a free slot — no timer needed.
    if (this._current < this._max) {
      this._current++;
      return Promise.resolve(this._release());
    }

    return new Promise((resolve, reject) => {
      let settled = false;

      // The waiter callback placed in the queue.
      const waiter = () => {
        // Guard: timer may have already fired and removed us, but a race
        // between clearTimeout and the JS task queue could theoretically
        // deliver this after settled=true. Skip silently.
        if (settled) {
          // We were handed a slot we can't use; give it back.
          this._current--;
          this._dequeueNext();
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(this._release());
      };

      this._queue.push(waiter);

      const timer = setTimeout(() => {
        if (settled) return; // Slot was acquired just before timer fired.
        settled = true;

        // Remove this waiter from the queue so the slot it would have
        // received goes to the next caller instead.
        const idx = this._queue.indexOf(waiter);
        if (idx !== -1) {
          this._queue.splice(idx, 1);
        }

        reject(new Error(`AI is busy — request timed out after ${ms}ms`));
      }, ms);
    });
  }

  /**
   * Returns true if all slots are currently occupied.
   * Always returns false when maxConcurrent is Infinity.
   *
   * @returns {boolean}
   */
  isFull() {
    return this._current >= this._max;
  }

  /**
   * Number of callers currently waiting in the queue.
   * Always 0 when maxConcurrent is Infinity.
   *
   * @returns {number}
   */
  get queueLength() {
    return this._queue.length;
  }

  // ---------------------------------------------------------------------------
  // Internal
  // ---------------------------------------------------------------------------

  /**
   * Returns a release function bound to this semaphore instance. Each call to
   * acquire() or acquireWithTimeout() hands one of these to its caller.
   *
   * The release function:
   *   1. Decrements _current by exactly 1.
   *   2. If the queue is non-empty, dequeues the next waiter and hands it a
   *      slot immediately (its Promise resolves synchronously in the
   *      microtask queue).
   *
   * @returns {() => void}
   */
  _release() {
    let released = false;
    return () => {
      if (released) return; // Idempotent: guard against double-release.
      released = true;
      this._current--;
      this._dequeueNext();
    };
  }

  /**
   * If the queue has a waiter, increment _current and invoke its callback so
   * its waiting Promise resolves with a release function.
   */
  _dequeueNext() {
    if (this._queue.length > 0) {
      this._current++;
      const next = this._queue.shift(); // FIFO
      // Schedule in a microtask so the releasing caller's `finally` block
      // completes before the next acquire resolves. Matches Promise semantics.
      Promise.resolve().then(next);
    }
  }
}

export default Semaphore;
