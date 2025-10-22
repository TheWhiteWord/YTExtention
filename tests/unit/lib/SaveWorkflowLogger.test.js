/**
 * Unit Tests: SaveWorkflowLogger
 * Tests logging utility with emoji prefixes, level filtering, and collapsible groups
 */

import { SaveWorkflowLogger } from '../../../lib/SaveWorkflowLogger.js';

export class SaveWorkflowLoggerTestSuite {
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

  // Test: Logger instantiation with defaults
  async testDefaultInstantiation() {
    const logger = new SaveWorkflowLogger();
    
    if (logger.context !== 'save-workflow') {
      throw new Error(`Expected context 'save-workflow', got '${logger.context}'`);
    }
    
    if (logger.getLogLevel() !== 'INFO') {
      throw new Error(`Expected default level 'INFO', got '${logger.getLogLevel()}'`);
    }
  }

  // Test: Logger with custom context
  async testCustomContext() {
    const logger = new SaveWorkflowLogger('background', 'DEBUG');
    
    if (logger.context !== 'background') {
      throw new Error(`Expected context 'background', got '${logger.context}'`);
    }
    
    if (logger.getLogLevel() !== 'DEBUG') {
      throw new Error(`Expected level 'DEBUG', got '${logger.getLogLevel()}'`);
    }
  }

  // Test: Log level changes
  async testLogLevelChange() {
    const logger = new SaveWorkflowLogger('test', 'INFO');
    
    logger.setLogLevel('DEBUG');
    if (logger.getLogLevel() !== 'DEBUG') {
      throw new Error('Failed to change log level to DEBUG');
    }
    
    logger.setLogLevel('ERROR');
    if (logger.getLogLevel() !== 'ERROR') {
      throw new Error('Failed to change log level to ERROR');
    }
  }

  // Test: Invalid log level defaults to INFO
  async testInvalidLogLevel() {
    const logger = new SaveWorkflowLogger('test', 'INVALID');
    
    if (logger.getLogLevel() !== 'INFO') {
      throw new Error('Invalid log level should default to INFO');
    }
  }

  // Test: Static properties exist
  async testStaticProperties() {
    if (!SaveWorkflowLogger.LEVELS) {
      throw new Error('Missing LEVELS static property');
    }
    
    if (!SaveWorkflowLogger.EMOJIS) {
      throw new Error('Missing EMOJIS static property');
    }
    
    if (SaveWorkflowLogger.LEVELS.ERROR !== 0) {
      throw new Error('ERROR level should be 0');
    }
    
    if (SaveWorkflowLogger.EMOJIS.SUCCESS !== '✅') {
      throw new Error('SUCCESS emoji should be ✅');
    }
  }

  // Test: Group depth tracking
  async testGroupDepth() {
    const logger = new SaveWorkflowLogger('test', 'DEBUG');
    
    if (logger.groupDepth !== 0) {
      throw new Error('Initial group depth should be 0');
    }
    
    logger.group('Test Group');
    if (logger.groupDepth !== 1) {
      throw new Error('Group depth should be 1 after opening group');
    }
    
    logger.groupEnd();
    if (logger.groupDepth !== 0) {
      throw new Error('Group depth should be 0 after closing group');
    }
  }

  // Test: Methods exist
  async testMethodsExist() {
    const logger = new SaveWorkflowLogger();
    
    const methods = ['error', 'warn', 'info', 'debug', 'success', 'group', 'groupCollapsed', 'groupEnd', 'groupEndAll'];
    
    for (const method of methods) {
      if (typeof logger[method] !== 'function') {
        throw new Error(`Missing method: ${method}`);
      }
    }
  }

  // Test: Case-insensitive log levels
  async testCaseInsensitiveLogLevels() {
    const logger = new SaveWorkflowLogger('test', 'info');
    
    if (logger.getLogLevel() !== 'INFO') {
      throw new Error('Should handle lowercase log level');
    }
    
    logger.setLogLevel('debug');
    if (logger.getLogLevel() !== 'DEBUG') {
      throw new Error('Should handle lowercase in setLogLevel');
    }
  }

  async runAll() {
    console.log('\n📋 SaveWorkflowLogger Test Suite');
    console.log('='.repeat(50));

    await this.runTest('Default instantiation', () => this.testDefaultInstantiation());
    await this.runTest('Custom context', () => this.testCustomContext());
    await this.runTest('Log level change', () => this.testLogLevelChange());
    await this.runTest('Invalid log level handling', () => this.testInvalidLogLevel());
    await this.runTest('Static properties', () => this.testStaticProperties());
    await this.runTest('Group depth tracking', () => this.testGroupDepth());
    await this.runTest('Methods exist', () => this.testMethodsExist());
    await this.runTest('Case-insensitive log levels', () => this.testCaseInsensitiveLogLevels());

    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
    console.log('\n' + '='.repeat(50));
    console.log(`✅ Passed: ${this.passed} | ❌ Failed: ${this.failed} | ⏱️  ${duration}s`);

    return {
      passed: this.passed,
      failed: this.failed,
      total: this.passed + this.failed,
      duration: parseFloat(duration),
      results: this.results
    };
  }
}

// Allow running standalone
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new SaveWorkflowLoggerTestSuite();
  await suite.runAll();
}
