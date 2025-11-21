// CommandParser.test.js - Unit tests for command parsing logic
// Tests: Command syntax, parameter extraction, depth flags, error handling

import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';

/**
 * CommandParserTestSuite
 */
class CommandParserTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    
    // Minimal dependencies for parsing test
    this.mockDependencies = {
      embeddingStore: {},
      videoEntryRepo: {},
      studyRepo: {},
      ollamaClient: {},
      ragService: {}
    };
  }

  async runAll() {
    console.log('\n🧪 Command Parser Tests');
    console.log('=' .repeat(70));

    await this.testCommandParsing();

    this.printSummary();
  }

  async testCommandParsing() {
    console.log('\n📝 Test: Command Parsing');
    console.log('-'.repeat(70));

    try {
      const orchestrator = new PipelineOrchestrator(this.mockDependencies);

      // Test cases
      const cases = [
        {
          command: "/analyze 'machine learning'",
          expected: { command: "analyze", parameters: { topic: "machine learning" }, depth: "standard" }
        },
        {
          command: "/analyze 'neural networks' --depth=deep",
          expected: { command: "analyze", parameters: { topic: "neural networks" }, depth: "deep" }
        },
        {
          command: "/analyze video-123,video-456 'comparison'",
          expected: { command: "analyze", parameters: { videoIds: ["video-123", "video-456"], topic: "comparison" }, depth: "standard" }
        },
        {
          command: "/compare video-1,video-2 'topic'",
          expected: { command: "compare", parameters: { videoIds: ["video-1", "video-2"], topic: "topic" }, depth: "standard" }
        },
        {
          command: "/connections video-123",
          expected: { command: "connections", parameters: { videoId: "video-123" }, depth: "standard" }
        },
        {
          command: "/timeline 'web development'",
          expected: { command: "timeline", parameters: { topic: "web development" }, depth: "standard" }
        },
        {
          command: "/gaps 'data science'",
          expected: { command: "gaps", parameters: { topic: "data science" }, depth: "standard" }
        }
      ];

      for (const testCase of cases) {
        const result = await orchestrator._parseCommand(testCase.command);
        
        // Verify command
        if (result.command !== testCase.expected.command) {
          throw new Error(`Expected command ${testCase.expected.command}, got ${result.command}`);
        }

        // Verify depth
        if (result.depth !== testCase.expected.depth) {
          throw new Error(`Expected depth ${testCase.expected.depth}, got ${result.depth}`);
        }

        // Verify parameters
        const expectedParams = testCase.expected.parameters;
        const actualParams = result.parameters;
        
        for (const key in expectedParams) {
          if (Array.isArray(expectedParams[key])) {
            if (JSON.stringify(expectedParams[key]) !== JSON.stringify(actualParams[key])) {
              throw new Error(`Expected param ${key}=${JSON.stringify(expectedParams[key])}, got ${JSON.stringify(actualParams[key])}`);
            }
          } else {
            if (expectedParams[key] !== actualParams[key]) {
              throw new Error(`Expected param ${key}=${expectedParams[key]}, got ${actualParams[key]}`);
            }
          }
        }
        
        console.log(`   ✓ "${testCase.command}" parsed correctly`);
      }

      // Test invalid command
      try {
        await orchestrator._parseCommand("not a command");
        throw new Error("Should fail on invalid command format");
      } catch (e) {
        if (e.message !== "Invalid command format") throw e;
        console.log(`   ✓ Invalid format rejected`);
      }

      // Test unknown command
      try {
        await orchestrator._parseCommand("/unknown");
        throw new Error("Should fail on unknown command");
      } catch (e) {
        if (!e.message.startsWith("Unknown command")) throw e;
        console.log(`   ✓ Unknown command rejected`);
      }

      this.pass('Command parsing edge cases');
    } catch (error) {
      this.fail('Command parsing edge cases', error.message);
    }
  }

  pass(testName) {
    this.testResults.push({ name: testName, passed: true });
    this.passed++;
  }

  fail(testName, error) {
    console.log(`❌ FAILED: ${error}`);
    this.testResults.push({ name: testName, passed: false, error });
    this.failed++;
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 CommandParser Test Summary');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${this.passed + this.failed}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    
    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.testResults.filter(r => !r.passed).forEach(r => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
    }
    console.log('='.repeat(70) + '\n');
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new CommandParserTestSuite();
  suite.runAll().then(() => {
    process.exit(suite.failed > 0 ? 1 : 0);
  });
}
