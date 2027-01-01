#!/usr/bin/env node

/**
 * YouTube Knowledge Shelf - Master Test Runner  (S3: per-suite isolation)
 *
 * Each registered suite runs in its OWN Node child process via
 * `tests/run-suite.mjs`. Globals leaked by one suite (e.g. JSDOM setting
 * `global.window`) therefore CANNOT pollute a later suite — which is what
 * previously caused the whole `npm run test` run to hang at exit 124 (a JSDOM
 * suite left global.window set, the next IndexedDB-backed suite silently failed
 * to install its mock and awaited a never-resolving indexedDB.open).
 *
 * A per-suite timeout bounds each child, so a single wedged suite fails THAT
 * suite instead of killing the entire run. Legacy `process.exit` self-executors
 * inside suites do not fire here because run-suite.mjs — not the suite file — is
 * the child entrypoint.
 *
 * Usage:
 *   node tests/run-all.js                    # Run all suites (unit+contract+integration)
 *   node tests/run-all.js --unit             # Unit suites only
 *   node tests/run-all.js --integration      # Integration suites only
 *   node tests/run-all.js --contract         # Contract suites only
 *   node tests/run-all.js --quick            # Environment validation only
 *   node tests/run-all.js --real-models      # Test with actual models
 */

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { testWithRealModels } from './test-real-models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Per-suite hard timeout (ms). A suite that exceeds this fails ITS OWN process
// instead of hanging the whole run. Generous, since some suites hit live mocks.
const SUITE_TIMEOUT_MS = 120_000;

// Registry: relative suite file + its exported class name + the CLI filter group.
// group: 'unit' | 'contract' | 'integration'
const SUITES = [
  { file: 'tests/unit/services/ai-services.test.js', export: 'AIServicesTestSuite', group: 'unit', name: 'AI Services Tests' },
  { file: 'tests/unit/services/provider-profile.test.js', export: 'ProviderProfileTestSuite', group: 'unit', name: 'Provider Profile Tests (010 P1)' },
  { file: 'tests/unit/services/ai-client.test.js', export: 'AIClientTestSuite', group: 'unit', name: 'AI Client Tests (010 P2)' },
  { file: 'tests/unit/services/embedding-service.test.js', export: 'EmbeddingServiceTestSuite', group: 'unit', name: 'Embedding Service Tests (015)' },
  { file: 'tests/unit/services/ai-prompt-templates.test.js', export: 'AIPromptTemplatesTestSuite', group: 'unit', name: 'AI Prompt Templates Tests' },
  { file: 'tests/unit/services/ai-endpoint-monitor.test.js', export: 'AIEndpointMonitorTestSuite', group: 'unit', name: 'AI Endpoint Monitor Tests' },
  { file: 'tests/unit/models/data-models.test.js', export: 'DataModelsTestSuite', group: 'unit', name: 'Data Models Tests' },
  { file: 'tests/unit/background/regenerate-ai-field.test.js', export: 'RegenerateAIFieldTestSuite', group: 'unit', name: 'Regenerate AI Field Handler (013 P4)' },
  { file: 'tests/unit/background/studies-update.test.js', export: 'StudiesUpdateTestSuite', group: 'unit', name: 'Studies Update Handler' },
  { file: 'tests/unit/background/execute-chat.test.js', export: 'ExecuteChatTestSuite', group: 'unit', name: 'Execute Chat Handler (018 live chat)' },
  { file: 'tests/unit/background/execute-agent-command.test.js', export: 'ExecuteAgentCommandTestSuite', group: 'unit', name: 'Execute Agent Command Handler (018 agent action bar)' },
  { file: 'tests/unit/background/execute-agent-command-context.test.js', export: 'ExecuteAgentCommandContextTestSuite', group: 'unit', name: 'Agent Command Context Pass-through' },
  { file: 'tests/unit/background/save-embedding-sections.test.js', export: 'SaveEmbeddingSectionsTestSuite', group: 'unit', name: 'Save Embedding Sections & Errors' },
  { file: 'tests/unit/background/preview-study-ai-edit.test.js', export: 'PreviewStudyAiEditTestSuite', group: 'unit', name: 'Preview Study AI Edit' },
  { file: 'tests/unit/background/preview-video-ai-edit.test.js', export: 'PreviewVideoAiEditTestSuite', group: 'unit', name: 'Preview Video AI Edit' },
  { file: 'tests/unit/background/draft-storage.test.js', export: 'DraftStorageTestSuite', group: 'unit', name: 'Draft Storage Bridge' },
  { file: 'tests/unit/lib/ai-status-manager.test.js', export: 'AIStatusManagerTestSuite', group: 'unit', name: 'AI Status Manager Tests' },
  { file: 'tests/unit/lib/semaphore.test.js', export: 'SemaphoreTestSuite', group: 'unit', name: 'Semaphore Tests' },
  { file: 'tests/unit/content-scripts/extraction-helpers.test.js', export: 'ExtractionHelpersTestSuite', group: 'unit', name: 'Extraction Helpers Tests (Phase 2 F1)' },
  { file: 'tests/unit/lib/multiselect-dropdown.test.js', export: 'MultiSelectDropdownTestSuite', group: 'unit', name: 'MultiSelectDropdown Component Tests' },
  { file: 'tests/unit/lib/preview-modal.test.js', export: 'PreviewModalTestSuite', group: 'unit', name: 'PreviewModal Component Tests' },
  { file: 'tests/unit/validation/save-form-validation.test.js', export: 'ValidationTestSuite', group: 'unit', name: 'Save Form Validation Tests' },

  { file: 'tests/contract/contracts.test.js', export: 'ContractTestSuite', group: 'contract', name: 'Contract Tests' },
  { file: 'tests/contract/category-tag-management.test.js', export: 'CategoryTagContractTestSuite', group: 'contract', name: 'Category/Tag Management Contract Tests' },
  { file: 'tests/contract/save-video.test.js', export: 'SaveVideoContractTestSuite', group: 'contract', name: 'Save Video Workflow Contract Tests' },

  { file: 'tests/integration/integration.test.js', export: 'IntegrationTestSuite', group: 'integration', name: 'Integration Tests' },
  { file: 'tests/integration/video-metadata-extraction.test.js', export: 'VideoMetadataExtractionTestSuite', group: 'integration', name: 'Video Metadata Extraction Tests' },
  { file: 'tests/integration/save-workflow.test.js', export: 'SaveWorkflowTestSuite', group: 'integration', name: 'Save Workflow Integration Tests' },
  { file: 'tests/integration/e2e-save-validation.test.js', export: 'E2ESaveValidationTestSuite', group: 'integration', name: 'E2E Save Validation Tests' },
  { file: 'tests/integration/library-view.test.js', export: 'LibraryViewTestSuite', group: 'integration', name: 'Library View Integration Tests' },
  { file: 'tests/integration/CategoryScoping.test.js', export: 'CategoryScopingTestSuite', group: 'integration', name: 'Category Scoping Tests (017 Task 5)' },
  { file: 'tests/integration/sidepanel-save-roundtrip.test.js', export: 'SidepanelSaveRoundtripTestSuite', group: 'integration', name: 'Sidepanel Save Round-Trip (real background handlers)' },
  { file: 'tests/integration/tag-dedup-counting.test.js', export: 'TagDedupCountingTestSuite', group: 'integration', name: 'Tag Dedup & Counting' },
  { file: 'tests/integration/clear-data-reset.test.js', export: 'ClearDataResetTestSuite', group: 'integration', name: 'Clear Data & Settings Reset' }
];

class MasterTestRunner {
  constructor() {
    this.results = {
      startTime: Date.now(),
      suites: [],
      totalTests: 0,
      totalPassed: 0,
      totalFailed: 0,
      overallSuccess: false
    };
    this.args = process.argv.slice(2);
    this.options = this.parseArguments();
  }

  parseArguments() {
    return {
      runUnit: this.args.includes('--unit') || this.args.length === 0,
      runIntegration: this.args.includes('--integration') || this.args.length === 0,
      runContract: this.args.includes('--contract') || this.args.length === 0,
      quickOnly: this.args.includes('--quick'),
      realModels: this.args.includes('--real-models'),
      verbose: this.args.includes('--verbose') || this.args.includes('-v')
    };
  }

  async validateEnvironment() {
    console.log('🔍 Pre-Test Environment Validation');
    console.log('='.repeat(50));

    const issues = [];

    const nodeVersion = process.version;
    const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
    if (majorVersion < 18) {
      issues.push(`Node.js ${nodeVersion} detected. Requires Node.js 18+`);
    } else {
      console.log(`✅ Node.js version: ${nodeVersion}`);
    }

    const requiredFiles = [
      '../manifest.json',
      '../background.js',
      '../sidepanel.js',
      '../content.js',
      '../services/EndpointHealthMonitor.js',
      '../models/VideoEntryRepository.js'
    ];
    for (const file of requiredFiles) {
      const filePath = path.resolve(__dirname, file);
      if (!fs.existsSync(filePath)) {
        issues.push(`Required file missing: ${file}`);
      }
    }
    if (issues.length === 0) {
      console.log('✅ All required extension files present');
    }

    // Ollama availability (optional — does not block the run).
    try {
      const response = await fetch('http://127.0.0.1:11434/api/tags', {
        signal: AbortSignal.timeout(2000)
      });
      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Ollama connected: ${data.models?.length || 0} models available`);
      } else {
        console.log('⚠️  Ollama API responding but with errors');
      }
    } catch (error) {
      console.log('⚠️  Ollama not available (AI tests will be skipped)');
    }

    if (issues.length > 0) {
      console.log('\n❌ Environment Issues:');
      issues.forEach(issue => console.log(`   • ${issue}`));
      console.log('\n⚠️  Some tests may fail due to environment issues.');
    } else {
      console.log('\n✅ Environment validation passed!');
    }

    return issues.length === 0;
  }

  /**
   * Run one suite in an isolated child process. Returns the normalized summary
   * (or a synthetic failure entry on timeout / crash).
   */
  runSuiteChild(suite) {
    return new Promise((resolve) => {
      const child = spawn(process.execPath, [
        path.join(__dirname, 'run-suite.mjs'),
        suite.file,
        suite.export
      ], { cwd: path.resolve(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });

      let stdout = '';
      let stderr = '';
      let killed = false;
      const timer = setTimeout(() => {
        killed = true;
        child.kill('SIGKILL');
      }, SUITE_TIMEOUT_MS);

      child.stdout.on('data', (d) => { stdout += d.toString(); });
      child.stderr.on('data', (d) => { stderr += d.toString(); });

      child.on('close', (code) => {
        clearTimeout(timer);
        // The child emits exactly one sentinel line: `::SUITE_RESULT:: <json>`.
        const m = stdout.match(/::SUITE_RESULT::\s*(\{.*\})\s*$/m);
        if (killed) {
          resolve(this.failEntry(suite, `timed out after ${SUITE_TIMEOUT_MS}ms (child killed)`));
          return;
        }
        if (m) {
          try {
            const r = JSON.parse(m[1]);
            if (r.error) {
              resolve(this.failEntry(suite, r.error));
            } else {
              resolve({
                category: suite.name,
                total: r.total, passed: r.passed, failed: r.failed,
                duration: r.duration, successRate: r.successRate / 100,
                results: r.results
              });
            }
            return;
          } catch (e) { /* fall through */ }
        }
        // No sentinel: surface whatever the child printed.
        const tail = (stderr || stdout).trim().split('\n').slice(-8).join('\n');
        resolve(this.failEntry(suite, `child exited ${code} with no result sentinel.\n${tail}`));
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve(this.failEntry(suite, `failed to spawn child: ${err.message}`));
      });
    });
  }

  failEntry(suite, message) {
    return {
      category: suite.name,
      total: 1, passed: 0, failed: 1, duration: 0, successRate: 0,
      results: [{ testName: 'Suite Execution', passed: false, message }]
    };
  }

  async runTestSuite(suite) {
    console.log(`\n🧪 ${suite.name}`);
    console.log('='.repeat(50));

    const result = await this.runSuiteChild(suite);

    this.results.suites.push(result);
    this.results.totalTests += result.total;
    this.results.totalPassed += result.passed;
    this.results.totalFailed += result.failed;

    const successRate = Math.round(result.successRate * 100);
    console.log(`\n📊 ${suite.name} Results:`);
    console.log(`   ✅ Passed: ${result.passed}/${result.total}`);
    console.log(`   📈 Success Rate: ${successRate}%`);
    console.log(`   ⏱️  Duration: ${result.duration}s`);

    return result;
  }

  async runRealModelsTest() {
    console.log('\n🎯 Real Models Integration Test');
    console.log('='.repeat(50));
    try {
      const success = await testWithRealModels();
      if (success) {
        console.log('\n✅ Real models test passed!');
        return { passed: 1, failed: 0, total: 1 };
      }
      console.log('\n❌ Real models test failed!');
      return { passed: 0, failed: 1, total: 1 };
    } catch (error) {
      console.log(`\n❌ Real models test error: ${error.message}`);
      return { passed: 0, failed: 1, total: 1 };
    }
  }

  printFinalSummary() {
    const duration = Math.round((Date.now() - this.results.startTime) / 1000);
    const overallSuccessRate = this.results.totalTests > 0
      ? Math.round((this.results.totalPassed / this.results.totalTests) * 100)
      : 0;

    console.log('\n' + '='.repeat(70));
    console.log('🎯 COMPREHENSIVE TEST SUITE RESULTS');
    console.log('='.repeat(70));

    console.log(`\n📊 Overall Statistics:`);
    console.log(`   🧪 Total Tests: ${this.results.totalTests}`);
    console.log(`   ✅ Total Passed: ${this.results.totalPassed}`);
    console.log(`   ❌ Total Failed: ${this.results.totalFailed}`);
    console.log(`   📈 Success Rate: ${overallSuccessRate}%`);
    console.log(`   ⏱️  Total Duration: ${duration}s`);

    console.log(`\n📋 Suite Breakdown:`);
    this.results.suites.forEach(suite => {
      const suiteSuccessRate = Math.round(suite.successRate * 100);
      const status = suite.failed === 0 ? '✅' : suiteSuccessRate >= 80 ? '⚠️' : '❌';
      console.log(`   ${status} ${suite.category}: ${suite.passed}/${suite.total} (${suiteSuccessRate}%)`);
    });

    console.log(`\n🚀 Extension Readiness Assessment:`);
    if (this.results.totalFailed === 0) {
      console.log('🎉 EXCELLENT! All tests passed');
      this.results.overallSuccess = true;
    } else if (overallSuccessRate >= 90) {
      console.log('🌟 GREAT! High success rate');
      this.results.overallSuccess = true;
    } else if (overallSuccessRate >= 75) {
      console.log('👍 GOOD! Most tests passed');
    } else {
      console.log('⚠️  NEEDS WORK! Multiple test failures');
    }

    if (this.results.totalFailed > 0) {
      console.log(`\n🔍 Failed Tests Details:`);
      this.results.suites.forEach(suite => {
        if (suite.failed > 0) {
          console.log(`\n   ${suite.category} Failures:`);
          (suite.results || [])
            .filter(test => !test.passed)
            .forEach(test => {
              console.log(`     ❌ ${test.testName}: ${test.message || 'No details'}`);
            });
        }
      });
    }

    console.log('\n' + '='.repeat(70));
    console.log('🧪 YouTube Knowledge Shelf Test Suite Complete');
    console.log('📈 Comprehensive validation of vanilla JavaScript extension');
    console.log('='.repeat(70));
  }

  async run() {
    console.log('🧪 YouTube Knowledge Shelf - Comprehensive Test Suite');
    console.log('====================================================');
    console.log(`📅 Started: ${new Date().toLocaleString()}`);
    console.log(`🎯 Mode: ${this.options.quickOnly ? 'Quick Validation' : 'Full Suite'}`);

    await this.validateEnvironment();

    try {
      if (this.options.quickOnly) {
        // Quick validation only: environment already checked above.
      } else if (this.options.realModels) {
        await this.runRealModelsTest();
      } else {
        if (this.options.runUnit) {
          for (const s of SUITES.filter(s => s.group === 'unit')) {
            await this.runTestSuite(s);
          }
        }
        if (this.options.runContract) {
          for (const s of SUITES.filter(s => s.group === 'contract')) {
            await this.runTestSuite(s);
          }
        }
        if (this.options.runIntegration) {
          for (const s of SUITES.filter(s => s.group === 'integration')) {
            await this.runTestSuite(s);
          }
        }
      }

      if (!this.options.quickOnly && !this.options.realModels) {
        this.printFinalSummary();
      }
    } catch (error) {
      console.error('\n❌ Test suite execution failed:', error);
      process.exit(1);
    }

    const exitCode = this.results.overallSuccess || this.results.totalFailed === 0 ? 0 : 1;
    process.exit(exitCode);
  }
}

if (process.argv[1].endsWith('run-all.js')) {
  const runner = new MasterTestRunner();
  runner.run().catch(error => {
    console.error('❌ Test runner failed:', error);
    process.exit(1);
  });
}

export { MasterTestRunner };
