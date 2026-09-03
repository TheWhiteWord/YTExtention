// concurrency.test.js — Live integration test for system-wide concurrency control
//
// Verifies the full chain: AIClient.generate() → concurrencyManager.callLLM() → semaphore
// against a live endpoint. Checks:
//   1. maxConcurrentLLM = 3: 4 concurrent calls peak at exactly 3 active
//   2. maxConcurrentLLM = 1: 3 concurrent calls peak at exactly 1 active (strict serialization)
//   3. getStatus() reports 'busy' with correct queueLength when saturated, 'idle' when clear
//
// Usage: node tests/live/concurrency.test.js
// Requirements: live server at 127.0.0.1:8000 with qwen-0.8b model

import { saveActiveProfile } from '../../services/ProviderProfile.js';
import { aiClient } from '../../services/AIClient.js';
import { initConcurrencyManager, concurrencyManager } from '../../services/ConcurrencyManager.js';

const BASE_URL = 'http://127.0.0.1:8000';
const MODEL = 'qwen-0.8b';
const EMBED_MODEL = 'embedding';
const PROMPT = 'What is 2+2?';
// Long prompt to ensure calls take seconds, creating a wide overlap window
const LONG_PROMPT = 'Write a detailed 500-word essay covering the history of computing: Turing, von Neumann, the transistor, the internet, and modern AI.';

// ── State ──────────────────────────────────────────────────────────────────
const report = [];
let failed = false;

function check(label, condition, detail = '') {
  const status = condition ? 'PASS' : 'FAIL';
  if (!condition) failed = true;
  report.push({ status, label, detail });
  console.log(`  [${status}] ${label}${detail ? ' — ' + detail : ''}`);
}

function section(title) {
  console.log(`\n══ ${title} ══`);
}

// ── Helpers ─────────────────────────────────────────────────────────────────

// Instrument the LLM semaphore to track actual concurrency
function instrumentSemaphore() {
  const sem = concurrencyManager.llmSemaphore;
  const originalAcquireWithTimeout = sem.acquireWithTimeout.bind(sem);

  let activeCount = 0;
  let peakConcurrency = 0;

  sem.acquireWithTimeout = function(ms) {
    return originalAcquireWithTimeout(ms).then(release => {
      activeCount++;
      peakConcurrency = Math.max(peakConcurrency, activeCount);
      return () => {
        activeCount--;
        release();
      };
    });
  };

  return {
    getPeak: () => peakConcurrency,
    getActive: () => activeCount
  };
}

async function healthCheck() {
  try {
    const response = await fetch(`${BASE_URL}/v1/models`, { method: 'GET' });
    if (!response.ok) return false;
    const data = await response.json();
    const models = data.data || data.models || [];
    return models.some(m => (m.id || m.name) === MODEL);
  } catch (_) {
    return false;
  }
}

// ── Tests ──────────────────────────────────────────────────────────────────

async function testParallelism() {
  section('Test 1: maxConcurrentLLM = 3, fire 4 concurrent calls');

  initConcurrencyManager({ maxConcurrentLLM: 3 });
  const tracker = instrumentSemaphore();

  const calls = Array.from({ length: 4 }, () =>
    aiClient.generate(MODEL, PROMPT).catch(err => ({ error: err.message }))
  );

  await Promise.all(calls);

  const peak = tracker.getPeak();
  check('Peak concurrency is exactly 3', peak === 3, `peak=${peak}`);

  const errors = calls.filter(c => c.error);
  check('All 4 calls completed without error', errors.length === 0,
    errors.length > 0 ? `${errors.length} failed: ${errors[0].error}` : '');
}

async function testSerialization() {
  section('Test 2: maxConcurrentLLM = 1, fire 3 concurrent calls');

  initConcurrencyManager({ maxConcurrentLLM: 1 });
  const tracker = instrumentSemaphore();

  const calls = Array.from({ length: 3 }, () =>
    aiClient.generate(MODEL, PROMPT).catch(err => ({ error: err.message }))
  );

  await Promise.all(calls);

  const peak = tracker.getPeak();
  check('Peak concurrency is exactly 1', peak === 1, `peak=${peak}`);

  const errors = calls.filter(c => c.error);
  check('All 3 calls completed without error', errors.length === 0,
    errors.length > 0 ? `${errors.length} failed: ${errors[0].error}` : '');
}

async function testBusyStatus() {
  section('Test 3: getStatus() reports busy when saturated');

  initConcurrencyManager({ maxConcurrentLLM: 1 });

  // Fire first call with a long prompt (acquires the only slot, stays in-flight)
  const p1 = aiClient.generate(MODEL, LONG_PROMPT);

  // Fire second call (will wait in queue since slot is taken)
  const p2 = aiClient.generate(MODEL, LONG_PROMPT);

  // Check status while first is in flight and second is queued
  const status1 = concurrencyManager.getStatus();
  check('Status is busy when semaphore saturated', status1.state === 'busy',
    `state=${status1.state}`);
  check('Queue length is 1 (one waiter)', status1.queueLength === 1,
    `queueLength=${status1.queueLength}`);

  // Wait for both to complete
  await Promise.all([p1, p2]);

  // Check status after all calls complete
  const status2 = concurrencyManager.getStatus();
  check('Status is idle when semaphore clear', status2.state === 'idle',
    `state=${status2.state}`);
  check('Queue length is 0 after completion', status2.queueLength === 0,
    `queueLength=${status2.queueLength}`);
}

// ---------------------------------------------------------------------------
// Test 4 — Embedding concurrency gating
// ---------------------------------------------------------------------------
async function testEmbeddingParallelism() {
  section('Test 4: maxConcurrentEmbed = 2, fire 4 concurrent embedding calls');

  initConcurrencyManager({ maxConcurrentLLM: 1, maxConcurrentEmbed: 2 });

  // Instrument the embedding semaphore
  const sem = concurrencyManager.embedSemaphore;
  const originalAcquire = sem.acquireWithTimeout.bind(sem);
  let activeCount = 0;
  let peakConcurrency = 0;
  sem.acquireWithTimeout = function(ms) {
    return originalAcquire(ms).then(release => {
      activeCount++;
      peakConcurrency = Math.max(peakConcurrency, activeCount);
      return () => {
        activeCount--;
        release();
      };
    });
  };

  const embedText = 'This is a sample text for embedding generation.';

  const calls = Array.from({ length: 4 }, () =>
    aiClient.embeddings(EMBED_MODEL, embedText).catch(err => ({ error: err.message }))
  );

  await Promise.all(calls);

  const peak = peakConcurrency;
  check('Embedding peak concurrency is exactly 2', peak === 2, `peak=${peak}`);

  const errors = calls.filter(c => c.error);
  check('All 4 embedding calls completed without error', errors.length === 0,
    errors.length > 0 ? `${errors.length} failed: ${errors[0].error}` : '');
}

// ---------------------------------------------------------------------------
// Test 5 — Embedding traffic does NOT trigger LLM busy state
// ---------------------------------------------------------------------------
async function testEmbeddingDoesNotAffectLLMStatus() {
  section('Test 5: Embedding saturation does not report LLM busy');

  initConcurrencyManager({ maxConcurrentLLM: 1, maxConcurrentEmbed: 1 });

  // Saturate the embedding semaphore
  const embedText = 'This is a much longer sample text for embedding generation that should take a non-trivial amount of time to process and keep the embedding semaphore occupied for a measurable duration.';
  const p1 = aiClient.embeddings(EMBED_MODEL, embedText);

  // Fire a second embedding call (waits in queue)
  const p2 = aiClient.embeddings(EMBED_MODEL, embedText);

  // LLM status should be IDLE even though embedding is saturated
  const status = concurrencyManager.getStatus();
  check('LLM status is idle when only embedding is busy', status.state === 'idle',
    `state=${status.state}`);
  check('LLM queue length is 0 when only embedding is busy', status.queueLength === 0,
    `queueLength=${status.queueLength}`);

  await Promise.all([p1, p2]);
}

function finish() {
  section('Test Summary');
  const passed = report.filter(r => r.status === 'PASS').length;
  const total = report.length;
  console.log(`  ${passed}/${total} checks passed`);
  if (failed) {
    console.log(`\n  ❌ FAILURES:`);
    for (const r of report.filter(r => r.status === 'FAIL')) {
      console.log(`     • ${r.label}${r.detail ? ' — ' + r.detail : ''}`);
    }
    console.log(`\n✗ concurrency test FAILED`);
    process.exit(1);
  } else {
    console.log(`\n✓ concurrency test passed — semaphore chain works end-to-end`);
    process.exit(0);
  }
}

async function main() {
  console.log(`\n🔬 Concurrency Live Integration Test`);
  console.log(`   server: ${BASE_URL} | model: ${MODEL}`);

  // Pre-flight checks
  section('Pre-flight: Health check');
  const healthy = await healthCheck();
  check('Server is running and model is available', healthy,
    healthy ? '' : `GET ${BASE_URL}/v1/models failed or model '${MODEL}' not found`);
  if (!healthy) return finish();

  // Configure profile
  section('Configure provider profile');
  try {
    await saveActiveProfile({
      preset: 'custom',
      baseUrl: BASE_URL,
      model: MODEL,
      embedModel: EMBED_MODEL
    });
    check('Profile configured', true);
  } catch (e) {
    check('Profile configured', false, e.message);
    return finish();
  }

  // Run tests
  await testParallelism();
  await testSerialization();
  await testBusyStatus();
  await testEmbeddingParallelism();
  await testEmbeddingDoesNotAffectLLMStatus();

  finish();
}

// Global timeout — prevent hanging
const TIMEOUT = 60_000; // 60s
setTimeout(() => {
  console.error(`\n✗ Test timed out after ${TIMEOUT / 1000}s`);
  process.exit(1);
}, TIMEOUT);

main().catch((e) => {
  console.error('✗ concurrency test crashed:', e);
  process.exit(1);
});
