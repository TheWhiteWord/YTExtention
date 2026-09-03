// semaphore.test.js — Unit tests for lib/Semaphore.js
// Verifies: FIFO serialization, timeout cleanup, Infinity mode.

import { Semaphore } from '../../../lib/Semaphore.js';

class SemaphoreTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error?.message || 'Unknown error');
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed += 1;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed += 1;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Test 1 — FIFO serialization (load-bearing case for maxConcurrent = 1)
  // ---------------------------------------------------------------------------
  async testFIFOSerialization() {
    const sem = new Semaphore(1);
    const order = [];

    const run = async (id) => {
      const release = await sem.acquire();
      order.push(`start:${id}`);
      await new Promise(r => setTimeout(r, 10));
      order.push(`end:${id}`);
      release();
    };

    await Promise.all([run(1), run(2), run(3)]);

    const expected = ['start:1', 'end:1', 'start:2', 'end:2', 'start:3', 'end:3'];
    if (JSON.stringify(order) !== JSON.stringify(expected)) {
      throw new Error(`FIFO order broken: ${JSON.stringify(order)}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Test 2 — Timeout rejects and cleans up the queue
  // ---------------------------------------------------------------------------
  async testTimeoutCleanup() {
    const sem = new Semaphore(1);
    const release = await sem.acquire(); // occupy the only slot

    let timedOut = false;
    const p = sem.acquireWithTimeout(50).catch(() => { timedOut = true; });

    await new Promise(r => setTimeout(r, 100)); // let timeout fire
    await p;

    if (!timedOut) throw new Error('Expected timeout rejection');
    if (sem.queueLength !== 0) throw new Error(`Queue not cleaned up: ${sem.queueLength}`);

    // Verify the slot is still acquirable after timeout
    release();
    const release2 = await sem.acquire();
    if (!sem.isFull()) throw new Error('Slot should be occupied');
    release2();
    if (sem.isFull()) throw new Error('Slot should be free after release');
  }

  // ---------------------------------------------------------------------------
  // Test 3 — Infinity mode never queues
  // ---------------------------------------------------------------------------
  async testInfinityMode() {
    const sem = new Semaphore(Infinity);
    const releases = await Promise.all(
      Array.from({ length: 100 }, () => sem.acquire())
    );

    if (sem.isFull()) throw new Error('isFull() should be false with Infinity');
    if (sem.queueLength !== 0) throw new Error('No queue with Infinity');
    releases.forEach(r => r());
  }

  // ---------------------------------------------------------------------------
  // Test 4 — Constructor rejects invalid values
  // ---------------------------------------------------------------------------
  async testConstructorValidation() {
    let threw0 = false;
    try { new Semaphore(0); } catch (_) { threw0 = true; }
    if (!threw0) throw new Error('Semaphore(0) should throw RangeError');

    let threwNeg = false;
    try { new Semaphore(-1); } catch (_) { threwNeg = true; }
    if (!threwNeg) throw new Error('Semaphore(-1) should throw RangeError');

    let threwStr = false;
    try { new Semaphore('one'); } catch (_) { threwStr = true; }
    if (!threwStr) throw new Error('Semaphore("one") should throw RangeError');

    // Valid: positive integer and Infinity
    new Semaphore(1);
    new Semaphore(Infinity);
  }

  // ---------------------------------------------------------------------------
  // Test 5 — Double-release is idempotent
  // ---------------------------------------------------------------------------
  async testDoubleReleaseIdempotent() {
    const sem = new Semaphore(1);
    const release = await sem.acquire();

    release();
    release(); // should be a silent no-op

    if (sem.isFull()) throw new Error('Slot should still be free after double-release');
    if (sem.queueLength !== 0) throw new Error('Queue should be empty');

    // Slot should be re-acquirable
    const release2 = await sem.acquire();
    release2();
  }

  async runAllTests() {
    console.log('\n🧪 Semaphore Tests');
    console.log('='.repeat(50));

    await this.runTest('FIFO serialization (maxConcurrent = 1)', () => this.testFIFOSerialization());
    await this.runTest('Timeout rejects + queue cleanup', () => this.testTimeoutCleanup());
    await this.runTest('Infinity mode never queues', () => this.testInfinityMode());
    await this.runTest('Constructor rejects invalid values', () => this.testConstructorValidation());
    await this.runTest('Double-release is idempotent', () => this.testDoubleReleaseIdempotent());

    const duration = Math.round((Date.now() - this.startTime) / 1000);
    const total = this.results.length;
    const successRate = total > 0 ? this.passed / total : 1;

    return {
      category: 'Semaphore Tests',
      total,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate,
      results: this.results
    };
  }
}

export { SemaphoreTestSuite };
