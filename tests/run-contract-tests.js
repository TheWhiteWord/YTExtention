/**
 * Contract Test Runner
 * ====================
 * 
 * Runs all TDD contract tests for Phase 3.4
 * These tests MUST FAIL before implementation and PASS after implementation
 * 
 * Usage:
 *   node tests/run-contract-tests.js
 * 
 * Exit Codes:
 *   0 = All tests failed as expected (TDD success)
 *   1 = Some tests passed unexpectedly (potential problem)
 *   2 = Test execution error
 */

import { spawn } from 'child_process';
import path from 'path';

class ContractTestRunner {
  constructor() {
    this.testSuites = [
      {
        name: 'Extension Message Contracts',
        file: 'tests/contract/extension-messages.test.js',
        description: 'Message passing schemas between popup, background, and content scripts'
      },
      {
        name: 'UI Interface Contracts',
        file: 'tests/contract/ui-interfaces.test.js',
        description: 'Three-tier UI interface schemas and progressive enhancement'
      },
      {
        name: 'Tier Progression Integration',
        file: 'tests/integration/tier-progression.test.js',
        description: 'Smooth transitions between Tier 1, 2, and 3 functionality'
      },
      {
        name: 'AI Service Integration',
        file: 'tests/integration/ai-coordination.test.js',
        description: 'Integration between existing AI services and new UI layer'
      }
    ];
    
    this.results = [];
    this.totalTests = 0;
    this.totalFailures = 0;
  }

  async runAllTests() {
    console.log('🧪 YouTube Knowledge Shelf - Contract Test Suite (TDD Phase)');
    console.log('============================================================');
    console.log('');
    console.log('🎯 TDD APPROACH: These tests validate contracts NOT YET IMPLEMENTED');
    console.log('✅ SUCCESS = All tests FAIL (contracts not implemented)');
    console.log('❌ CONCERN = Tests PASS (implementation may already exist)');
    console.log('');

    for (const suite of this.testSuites) {
      console.log(`\n🔍 Running: ${suite.name}`);
      console.log(`📝 ${suite.description}`);
      console.log('─'.repeat(60));

      try {
        const result = await this.runTestSuite(suite);
        this.results.push(result);
        this.totalTests += result.totalTests;
        this.totalFailures += result.failures;
        
        console.log(`📊 ${suite.name}: ${result.failures}/${result.totalTests} tests failed`);
        
        if (result.failures === result.totalTests) {
          console.log('✅ TDD SUCCESS: All tests failed as expected');
        } else if (result.failures === 0) {
          console.log('⚠️  UNEXPECTED: All tests passed - implementation may exist');
        } else {
          console.log('🔍 MIXED: Some tests passed - partial implementation detected');
        }
        
      } catch (error) {
        console.log(`❌ ERROR running ${suite.name}: ${error.message}`);
        this.results.push({
          suite: suite.name,
          error: error.message,
          totalTests: 0,
          failures: 0
        });
      }
    }

    this.printFinalSummary();
    return this.determineFinalStatus();
  }

  async runTestSuite(suite) {
    return new Promise((resolve, reject) => {
      const testProcess = spawn('node', [suite.file], {
        cwd: process.cwd(),
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';

      testProcess.stdout.on('data', (data) => {
        const output = data.toString();
        stdout += output;
        // Don't echo output - we'll parse it
      });

      testProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      testProcess.on('close', (code) => {
        try {
          const result = this.parseTestOutput(stdout, suite.name);
          result.exitCode = code;
          result.stderr = stderr;
          resolve(result);
        } catch (parseError) {
          reject(new Error(`Failed to parse test output: ${parseError.message}`));
        }
      });

      testProcess.on('error', (error) => {
        reject(new Error(`Failed to run test: ${error.message}`));
      });
    });
  }

  parseTestOutput(output, suiteName) {
    const result = {
      suite: suiteName,
      totalTests: 0,
      failures: 0,
      passes: 0,
      successRate: 0
    };

    // Parse test summary from output
    const summaryMatch = output.match(/✅ Passed: (\d+)[\s\S]*❌ Failed: (\d+)[\s\S]*📈 Success Rate: ([\d.]+)%/);
    
    if (summaryMatch) {
      result.passes = parseInt(summaryMatch[1]);
      result.failures = parseInt(summaryMatch[2]);
      result.totalTests = result.passes + result.failures;
      result.successRate = parseFloat(summaryMatch[3]);
    } else {
      // Fallback: count test lines
      const testLines = output.split('\n').filter(line => 
        line.includes('✅') || line.includes('❌')
      );
      result.totalTests = testLines.length;
      result.failures = testLines.filter(line => line.includes('❌')).length;
      result.passes = testLines.filter(line => line.includes('✅')).length;
      result.successRate = result.totalTests > 0 ? (result.passes / result.totalTests) * 100 : 0;
    }

    return result;
  }

  printFinalSummary() {
    console.log('\n');
    console.log('📊 FINAL CONTRACT TEST SUMMARY');
    console.log('==============================');
    console.log('');

    // Summary table
    console.log('Test Suite                      | Tests | Failed | Passed | Status');
    console.log('─'.repeat(70));
    
    this.results.forEach(result => {
      if (result.error) {
        console.log(`${result.suite.padEnd(30)} | ERROR | ------ | ------ | ❌`);
      } else {
        const status = result.failures === result.totalTests ? '✅ TDD OK' : 
                      result.passes === result.totalTests ? '⚠️  ALL PASS' : '🔍 MIXED';
        console.log(`${result.suite.padEnd(30)} | ${result.totalTests.toString().padStart(5)} | ${result.failures.toString().padStart(6)} | ${result.passes.toString().padStart(6)} | ${status}`);
      }
    });

    console.log('─'.repeat(70));
    console.log(`TOTALS${' '.repeat(25)} | ${this.totalTests.toString().padStart(5)} | ${this.totalFailures.toString().padStart(6)} | ${(this.totalTests - this.totalFailures).toString().padStart(6)} |`);
    console.log('');

    // TDD Status Assessment
    if (this.totalFailures === this.totalTests && this.totalTests > 0) {
      console.log('🎯 TDD STATUS: PERFECT');
      console.log('All contract tests are failing as expected.');
      console.log('This confirms that the contracts are properly defined but not yet implemented.');
      console.log('');
      console.log('✅ Ready for implementation phases (3.5-3.7)');
    } else if (this.totalFailures === 0 && this.totalTests > 0) {
      console.log('⚠️  TDD STATUS: UNEXPECTED');
      console.log('All contract tests are passing, which suggests implementation already exists.');
      console.log('This may indicate:');
      console.log('  1. Implementation was done before tests (not ideal TDD)');
      console.log('  2. Tests need to be more comprehensive');
      console.log('  3. Contract validation is not working correctly');
    } else if (this.totalTests > 0) {
      console.log('🔍 TDD STATUS: PARTIAL');
      console.log('Some tests are passing and some are failing.');
      console.log('This suggests partial implementation or incomplete contracts.');
      console.log('Review individual test results above for details.');
    } else {
      console.log('❌ TDD STATUS: ERROR');
      console.log('No tests were executed successfully.');
      console.log('Check test files and execution environment.');
    }
    
    console.log('');
    console.log('📋 NEXT STEPS:');
    console.log('1. Verify all tests fail for correct TDD approach');
    console.log('2. Begin implementation in Phase 3.5 (New Interface Development)');
    console.log('3. Re-run these tests during implementation to track progress');
    console.log('4. All tests should pass when implementation is complete');
  }

  determineFinalStatus() {
    // TDD Success: All tests should fail initially
    if (this.totalFailures === this.totalTests && this.totalTests > 0) {
      return 0; // Success - all tests failed as expected
    }
    
    // Some tests passed unexpectedly
    if (this.totalTests > 0) {
      return 1; // Concern - some tests passed when they should fail
    }
    
    // No tests executed or execution errors
    return 2; // Error
  }
}

// Auto-run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const runner = new ContractTestRunner();
  runner.runAllTests().then(exitCode => {
    process.exit(exitCode);
  }).catch(error => {
    console.error('❌ Contract test runner failed:', error.message);
    process.exit(2);
  });
}

export { ContractTestRunner };