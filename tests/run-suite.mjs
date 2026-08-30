#!/usr/bin/env node
/**
 * Per-suite isolated runner (S3 test isolation).
 *
 * Each suite is executed in its OWN Node process so that globals leaked by one
 * suite (e.g. JSDOM's `global.window`) CANNOT pollute a later suite — the root
 * cause of the old `npm run test` exit-124 hang (a JSDOM suite set global.window,
 * which silently disabled the IndexedDB mock install in the next suite, routing
 * it to a never-resolving native indexedDB.open).
 *
 * This file is the CHILD entrypoint. The parent (run-all.js) spawns it once per
 * suite. Because this file — not the suite file — is process.argv[1], each
 * suite's own `if (import.meta.url === file://${process.argv[1]})` self-executor
 * guard is FALSE on import, so suites never run (or process.exit) on their own.
 * Only this harness drives the suite, exactly once.
 *
 * Protocol: emit exactly one `::SUITE_RESULT:: <json>` line on stdout, then exit
 * with the suite's pass/fail code. The parent parses that sentinel line.
 *
 * Usage: node tests/run-suite.mjs <relativePath> <exportName>
 *   <relativePath> e.g. tests/unit/summary/assemble-pipeline.test.js
 *   <exportName>  e.g. AssemblePipelineTestSuite
 */

const [, , suitePath, exportName] = process.argv;

if (!suitePath || !exportName) {
  console.error('::SUITE_RESULT:: ' + JSON.stringify({ error: 'usage: run-suite.mjs <path> <export>' }));
  process.exit(2);
}

function emitResult(payload) {
  // Single sentinel line; all other stdout from the suite is left intact above.
  console.log('::SUITE_RESULT:: ' + JSON.stringify(payload));
}

try {
  const mod = await import(new URL(suitePath, 'file://' + process.cwd() + '/'));
  const SuiteClass = mod[exportName];
  if (!SuiteClass) {
    emitResult({ error: `export ${exportName} not found in ${suitePath}` });
    process.exit(2);
  }

  const instance = new SuiteClass();

  // Normalize the run entrypoint across suite styles:
  //  - most: runAllTests() -> { total, passed, failed, successRate, results }
  //  - some: runAll() -> boolean/number, then getResults()
  let summary;
  if (typeof instance.runAllTests === 'function') {
    summary = await instance.runAllTests();
  } else if (typeof instance.runAll === 'function') {
    await instance.runAll();
    summary = typeof instance.getResults === 'function' ? instance.getResults() : null;
  }

  if (!summary || typeof summary !== 'object') {
    emitResult({ error: `suite ${exportName} returned no summary object` });
    process.exit(2);
  }

  const total = summary.total ?? (summary.passed + summary.failed);
  const passed = summary.passed ?? 0;
  const failed = summary.failed ?? (total - passed);
  const successRate = total > 0 ? Math.round((passed / total) * 100) : 0;

  emitResult({
    category: summary.category || exportName,
    total,
    passed,
    failed,
    duration: summary.duration ?? 0,
    successRate,
    results: Array.isArray(summary.results) ? summary.results : []
  });

  process.exit(failed > 0 ? 1 : 0);
} catch (err) {
  emitResult({ error: err && err.stack ? err.stack : String(err) });
  process.exit(1);
}
