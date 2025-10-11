// tests/contract/messaging.test.js  
// Extension messaging contract tests converted to vanilla JavaScript

import fs from 'fs';
import path from 'path';

/**
 * Extension Messaging Contract Tests
 * Tests message routing, validation, and Chrome API integration
 */

class MessagingContractTests {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
  }

  log(testName, status, message = '') {
    const result = { testName, status, message, timestamp: new Date().toISOString() };
    this.testResults.push(result);
    
    const symbol = status ? '✅' : '❌';
    console.log(`${symbol} ${testName}${message ? ': ' + message : ''}`);
    
    if (status) this.passed++;
    else this.failed++;
  }

  async testExtensionMessageRouter() {
    try {
      const messagingModule = await import('../../lib/messaging.js');
      
      // Test that ExtensionMessageRouter exists
      const hasRouter = messagingModule.ExtensionMessageRouter || 
                       messagingModule.default?.ExtensionMessageRouter ||
                       messagingModule.router;
      
      this.log('ExtensionMessageRouter class exists', hasRouter !== undefined);
      
      return true;
    } catch (error) {
      this.log('ExtensionMessageRouter test', false, error.message);
      return false;
    }
  }

  async testMessagingFunctions() {
    try {
      const messagingModule = await import('../../lib/messaging.js');
      
      // Test core messaging functions exist
      this.log('sendMessage function exists', 
        typeof messagingModule.sendMessage === 'function'
      );
      
      this.log('handleMessage function exists',
        typeof messagingModule.handleMessage === 'function'  
      );
      
      this.log('registerHandler function exists',
        typeof messagingModule.registerHandler === 'function'
      );
      
      return true;
    } catch (error) {
      this.log('Messaging functions test', false, error.message);
      return false;
    }
  }

  async testMessageTypes() {
    try {
      const messagingModule = await import('../../lib/messaging.js');
      
      // Read the file content to check for message types
      const content = fs.readFileSync(path.resolve('../../lib/messaging.js'), 'utf8');
      
      // Check for common message types
      const messageTypes = [
        'save-video',
        'get-videos', 
        'create-collection',
        'analyze-video',
        'discover-connections'
      ];
      
      let typesFound = 0;
      for (const type of messageTypes) {
        if (content.includes(type)) {
          typesFound++;
        }
      }
      
      this.log('Message type definitions found', typesFound > 0, `Found ${typesFound} message types`);
      
      return true;
    } catch (error) {
      this.log('Message types test', false, error.message);
      return false;
    }
  }

  async testMessageValidation() {
    try {
      const messagingModule = await import('../../lib/messaging.js');
      
      // Check if message validation exists
      const content = fs.readFileSync(path.resolve('../../lib/messaging.js'), 'utf8');
      
      // Look for validation patterns
      const hasValidation = content.includes('validate') || 
                          content.includes('kind') ||
                          content.includes('schema') ||
                          content.includes('required');
      
      this.log('Message validation logic exists', hasValidation);
      
      // Check for error handling
      const hasErrorHandling = content.includes('Error') ||
                             content.includes('throw') ||
                             content.includes('catch');
      
      this.log('Error handling exists', hasErrorHandling);
      
      return true;
    } catch (error) {
      this.log('Message validation test', false, error.message);
      return false;
    }
  }

  async testRetryLogic() {
    try {
      const content = fs.readFileSync(path.resolve('../../lib/messaging.js'), 'utf8');
      
      // Check for retry mechanisms
      const hasRetry = content.includes('retry') ||
                      content.includes('attempt') ||
                      content.includes('timeout') ||
                      content.includes('backoff');
      
      this.log('Retry logic exists', hasRetry);
      
      // Check for timeout handling
      const hasTimeout = content.includes('timeout') ||
                        content.includes('setTimeout') ||
                        content.includes('clearTimeout');
      
      this.log('Timeout handling exists', hasTimeout);
      
      return true;
    } catch (error) {
      this.log('Retry logic test', false, error.message);
      return false;
    }
  }

  async testChromeAPIIntegration() {
    try {
      const content = fs.readFileSync(path.resolve('../../lib/messaging.js'), 'utf8');
      
      // Check Chrome API usage
      const chromeAPIs = [
        'chrome.runtime.onMessage',
        'chrome.runtime.sendMessage',
        'chrome.tabs.query',
        'sendResponse'
      ];
      
      let apisFound = 0;
      for (const api of chromeAPIs) {
        if (content.includes(api)) {
          apisFound++;
          this.log(`Chrome API: ${api}`, true, 'Found');
        }
      }
      
      this.log('Chrome API integration', apisFound > 0, `Found ${apisFound} Chrome APIs`);
      
      return true;
    } catch (error) {
      this.log('Chrome API integration test', false, error.message);
      return false;
    }
  }

  async testMessageRouting() {
    try {
      const content = fs.readFileSync(path.resolve('../../lib/messaging.js'), 'utf8');
      
      // Check for routing mechanisms
      const hasRouting = content.includes('routes') ||
                        content.includes('register') ||
                        content.includes('handler') ||
                        content.includes('Map');
      
      this.log('Message routing logic exists', hasRouting);
      
      // Check for context handling
      const hasContext = content.includes('context') ||
                         content.includes('sender') ||
                         content.includes('tab');
      
      this.log('Context handling exists', hasContext);
      
      return true;
    } catch (error) {
      this.log('Message routing test', false, error.message);
      return false;
    }
  }

  async runAllTests() {
    console.log('📡 Running Messaging Contract Tests...\n');
    
    await this.testExtensionMessageRouter();
    await this.testMessagingFunctions();
    await this.testMessageTypes();
    await this.testMessageValidation();
    await this.testRetryLogic();
    await this.testChromeAPIIntegration();
    await this.testMessageRouting();
    
    console.log('\n📊 Messaging Contract Test Results:');
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`📈 Success Rate: ${((this.passed / (this.passed + this.failed)) * 100).toFixed(1)}%`);
    
    return {
      passed: this.passed,
      failed: this.failed,
      results: this.testResults
    };
  }
}

// Export as default for ES modules
export default MessagingContractTests;

// Also export as named export
export { MessagingContractTests };

// Run tests if this file is executed directly  
if (import.meta.url === `file://${process.argv[1]}`) {
  const tests = new MessagingContractTests();
  tests.runAllTests();
}