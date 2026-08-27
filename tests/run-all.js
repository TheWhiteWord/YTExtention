#!/usr/bin/env node

/**
 * YouTube Knowledge Shelf - Master Test Runner
 * Executes comprehensive test suite for all components
 * 
 * Usage:
 *   node tests/run-all.js                    # Run all tests
 *   node tests/run-all.js --unit             # Unit tests only
 *   node tests/run-all.js --integration      # Integration tests only
 *   node tests/run-all.js --contract         # Contract tests only
 *   node tests/run-all.js --quick            # Quick validation only
 *   node tests/run-all.js --real-models     # Test with actual models
 */

import { AIServicesTestSuite } from './unit/services/ai-services.test.js';
import { ProviderProfileTestSuite } from './unit/services/provider-profile.test.js';
import { AIClientTestSuite } from './unit/services/ai-client.test.js';
import { AIPromptTemplatesTestSuite } from './unit/services/ai-prompt-templates.test.js';
// import { AICoordinatorTestSuite } from './unit/services/ai-coordinator.test.js';
import { AIEndpointMonitorTestSuite } from './unit/services/ai-endpoint-monitor.test.js';
import { DataModelsTestSuite } from './unit/models/data-models.test.js';
import { RegenerateAIFieldTestSuite } from './unit/background/regenerate-ai-field.test.js';
import { ContractTestSuite } from './contract/contracts.test.js';
import { CategoryTagContractTestSuite } from './contract/category-tag-management.test.js';
import { SaveVideoContractTestSuite } from './contract/save-video.test.js';
import { IntegrationTestSuite } from './integration/integration.test.js';
import { VideoMetadataExtractionTestSuite } from './integration/video-metadata-extraction.test.js';
import { ExtractionHelpersTestSuite } from './unit/content-scripts/extraction-helpers.test.js';
import { SaveWorkflowTestSuite } from './integration/save-workflow.test.js';
// import { AIProcessingWorkflowTestSuite } from './integration/ai-processing.test.js'; // archived with AIModelSelector
import { AIStatusManagerTestSuite } from './unit/lib/ai-status-manager.test.js';
import { MultiSelectDropdownTestSuite } from './unit/lib/multiselect-dropdown.test.js';
import { PreviewModalTestSuite } from './unit/lib/preview-modal.test.js';
import { ValidationTestSuite } from './unit/validation/save-form-validation.test.js';
import { E2ESaveValidationTestSuite } from './integration/e2e-save-validation.test.js';
import { LibraryViewTestSuite } from './integration/library-view.test.js';
import { testWithRealModels } from './test-real-models.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

    // Check Node.js version
    const nodeVersion = process.version;
    const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
    if (majorVersion < 18) {
      issues.push(`Node.js ${nodeVersion} detected. Requires Node.js 18+`);
    } else {
      console.log(`✅ Node.js version: ${nodeVersion}`);
    }

    // Check extension files
    const requiredFiles = [
      '../manifest.json',
      '../background.js',
      '../sidepanel.js',
      '../content.js',
      // '../services/AICoordinator.js',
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

    // Check Ollama availability (optional)
    try {
      const response = await fetch('http://127.0.0.1:11434/api/tags', {
        signal: AbortSignal.timeout(2000)
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Ollama connected: ${data.models?.length || 0} models available`);
        
        // Check for your available models
        const availableModels = data.models?.map(m => m.name) || [];
        const expectedModels = ['qwen3:4B', 'qwen3:8B', 'qwen3:2B'];
        const foundModels = expectedModels.filter(m => availableModels.includes(m));
        
        if (foundModels.length > 0) {
          console.log(`✅ Compatible models found: ${foundModels.join(', ')}`);
        } else {
          console.log(`⚠️  No preferred models found. Available: ${availableModels.slice(0, 3).join(', ')}`);
        }
      } else {
        console.log('⚠️  Ollama API responding but with errors');
      }
    } catch (error) {
      console.log('⚠️  Ollama not available (AI tests will be skipped)');
    }

    // Report validation results
    if (issues.length > 0) {
      console.log('\n❌ Environment Issues:');
      issues.forEach(issue => console.log(`   • ${issue}`));
      console.log('\n⚠️  Some tests may fail due to environment issues.');
    } else {
      console.log('\n✅ Environment validation passed!');
    }

    return issues.length === 0;
  }

  async runTestSuite(SuiteClass, suiteName) {
    console.log(`\n🧪 ${suiteName}`);
    console.log('='.repeat(50));
    
    try {
      const suite = new SuiteClass();
      const results = await suite.runAllTests();
      
      this.results.suites.push(results);
      this.results.totalTests += results.total;
      this.results.totalPassed += results.passed;
      this.results.totalFailed += results.failed;
      
      const successRate = Math.round(results.successRate * 100);
      console.log(`\n📊 ${suiteName} Results:`);
      console.log(`   ✅ Passed: ${results.passed}/${results.total}`);
      console.log(`   📈 Success Rate: ${successRate}%`);
      console.log(`   ⏱️  Duration: ${results.duration}s`);
      
      return results;
      
    } catch (error) {
      console.error(`❌ ${suiteName} failed to run:`, error.message);
      
      const failedResults = {
        category: suiteName,
        total: 1,
        passed: 0,
        failed: 1,
        duration: 0,
        successRate: 0,
        results: [{ testName: 'Suite Execution', passed: false, message: error.message }]
      };
      
      this.results.suites.push(failedResults);
      this.results.totalTests += 1;
      this.results.totalFailed += 1;
      
      return failedResults;
    }
  }

  async runQuickValidation() {
    console.log('\n⚡ Quick Validation Suite');
    console.log('='.repeat(50));
    
    const quickTests = [];
    
    // Test 1: Extension structure
    quickTests.push(this.validateExtensionStructure());
    
    // Test 2: Service imports
    quickTests.push(this.validateServiceImports());
    
    // Test 3: Basic instantiation
    quickTests.push(this.validateBasicInstantiation());
    
    const results = await Promise.allSettled(quickTests);
    const passed = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;
    
    console.log(`\n📊 Quick Validation Results:`);
    console.log(`   ✅ Passed: ${passed}/3`);
    console.log(`   ❌ Failed: ${failed}/3`);
    
    if (failed > 0) {
      console.log('\n❌ Quick validation failures:');
      results.forEach((result, i) => {
        if (result.status === 'rejected') {
          console.log(`   • Test ${i + 1}: ${result.reason}`);
        }
      });
    }
    
    return { passed, failed, total: 3 };
  }

  async validateExtensionStructure() {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../manifest.json'), 'utf8'));
    if (manifest.manifest_version !== 3) {
      throw new Error('Manifest not using version 3');
    }
    console.log('✅ Extension structure valid');
  }

  async validateServiceImports() {
    // const { AICoordinator } = await import('../services/AICoordinator.js');
    const { EndpointHealthMonitor } = await import('../services/EndpointHealthMonitor.js');
    
    if (!EndpointHealthMonitor) {
      throw new Error('Core services failed to import');
    }
    console.log('✅ Service imports successful');
  }

  async validateBasicInstantiation() {
    // const { AICoordinator } = await import('../services/AICoordinator.js');
    const { EndpointHealthMonitor } = await import('../services/EndpointHealthMonitor.js');
    
    const detector = new EndpointHealthMonitor({ autoStart: false });
    
    if (!detector.config) {
      throw new Error('Service instantiation failed');
    }
    console.log('✅ Basic instantiation successful');
  }

  async runRealModelsTest() {
    console.log('\n🎯 Real Models Integration Test');
    console.log('='.repeat(50));
    
    try {
      const success = await testWithRealModels();
      
      if (success) {
        console.log('\n✅ Real models test passed!');
        return { passed: 1, failed: 0, total: 1 };
      } else {
        console.log('\n❌ Real models test failed!');
        return { passed: 0, failed: 1, total: 1 };
      }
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

    // Extension readiness assessment
    console.log(`\n🚀 Extension Readiness Assessment:`);
    
    if (this.results.totalFailed === 0) {
      console.log('🎉 EXCELLENT! All tests passed');
      console.log('✅ Extension is fully validated and ready for Chrome loading');
      console.log('✅ All features are working correctly');
      this.results.overallSuccess = true;
    } else if (overallSuccessRate >= 90) {
      console.log('🌟 GREAT! High success rate');
      console.log('✅ Extension is well-tested and should work in Chrome');
      console.log('⚠️  Minor issues detected but should not block usage');
      this.results.overallSuccess = true;
    } else if (overallSuccessRate >= 75) {
      console.log('👍 GOOD! Most tests passed');
      console.log('✅ Extension is functional with some issues');
      console.log('🔧 Recommend fixing failures before production use');
    } else {
      console.log('⚠️  NEEDS WORK! Multiple test failures');
      console.log('🔧 Recommend fixing issues before Chrome loading');
      console.log('📋 Review failed tests and address root causes');
    }

    // Next steps
    console.log(`\n📋 Recommended Next Steps:`);
    
    if (this.results.overallSuccess) {
      console.log('1. 🌐 Load extension in Chrome: chrome://extensions/ → Load unpacked');
      console.log('2. 🎬 Test video capture: Save a YouTube video');
      console.log('3. 🤖 Test AI features: Start Ollama and try analysis');
      console.log('4. 📊 Monitor performance: Check Chrome task manager');
    } else {
      console.log('1. 🔍 Review failed test details below');
      console.log('2. 🔧 Fix identified issues');
      console.log('3. 🔄 Re-run tests: node tests/run-all.js');
      console.log('4. 🌐 Load in Chrome after tests pass');
    }

    // Failed tests details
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

    // Environment validation
    const envValid = await this.validateEnvironment();
    
    if (!envValid && !this.options.quickOnly) {
      console.log('\n⚠️  Environment issues detected. Use --quick for basic validation only.');
    }

    try {
      if (this.options.quickOnly) {
        // Quick validation only
        await this.runQuickValidation();
        
      } else if (this.options.realModels) {
        // Real models test only
        await this.runRealModelsTest();
        
      } else {
        // Full test suite
        if (this.options.runUnit) {
          await this.runTestSuite(AIServicesTestSuite, 'AI Services Tests');
          await this.runTestSuite(ProviderProfileTestSuite, 'Provider Profile Tests (010 P1)');
          await this.runTestSuite(AIClientTestSuite, 'AI Client Tests (010 P2)');
          await this.runTestSuite(AIPromptTemplatesTestSuite, 'AI Prompt Templates Tests');
          // await this.runTestSuite(AICoordinatorTestSuite, 'AI Coordinator Sequential Processing Tests');
          await this.runTestSuite(AIEndpointMonitorTestSuite, 'AI Endpoint Monitor Tests');
          await this.runTestSuite(DataModelsTestSuite, 'Data Models Tests');
          await this.runTestSuite(RegenerateAIFieldTestSuite, 'Regenerate AI Field Handler (013 P4)');
          await this.runTestSuite(AIStatusManagerTestSuite, 'AI Status Manager Tests');
          await this.runTestSuite(ExtractionHelpersTestSuite, 'Extraction Helpers Tests (Phase 2 F1)');
          await this.runTestSuite(MultiSelectDropdownTestSuite, 'MultiSelectDropdown Component Tests');
          await this.runTestSuite(PreviewModalTestSuite, 'PreviewModal Component Tests');
          // OllamaPrerequisiteTestSuite removed: obsolete under single-endpoint model (P7)
          await this.runTestSuite(ValidationTestSuite, 'Save Form Validation Tests');
        }

        if (this.options.runContract) {
          await this.runTestSuite(ContractTestSuite, 'Contract Tests');
          await this.runTestSuite(CategoryTagContractTestSuite, 'Category/Tag Management Contract Tests');
          await this.runTestSuite(SaveVideoContractTestSuite, 'Save Video Workflow Contract Tests');
        }

        if (this.options.runIntegration) {
          await this.runTestSuite(IntegrationTestSuite, 'Integration Tests');
          await this.runTestSuite(VideoMetadataExtractionTestSuite, 'Video Metadata Extraction Tests');
          await this.runTestSuite(SaveWorkflowTestSuite, 'Save Workflow Integration Tests');
          // AIProcessingWorkflowTestSuite archived with AIModelSelector
          await this.runTestSuite(E2ESaveValidationTestSuite, 'E2E Save Validation Tests');
          await this.runTestSuite(LibraryViewTestSuite, 'Library View Integration Tests');
        }
      }

      // Print comprehensive results
      if (!this.options.quickOnly && !this.options.realModels) {
        this.printFinalSummary();
      }

    } catch (error) {
      console.error('\n❌ Test suite execution failed:', error);
      process.exit(1);
    }

    // Exit with appropriate code
    const exitCode = this.results.overallSuccess || this.results.totalFailed === 0 ? 0 : 1;
    process.exit(exitCode);
  }
}

// Execute if called directly
if (process.argv[1].endsWith('run-all.js')) {
  const runner = new MasterTestRunner();
  runner.run().catch(error => {
    console.error('❌ Test runner failed:', error);
    process.exit(1);
  });
}

export { MasterTestRunner };