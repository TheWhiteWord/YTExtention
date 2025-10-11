// tests/services/dynamic-summarizer.test.js
// Converted from TypeScript test to vanilla JavaScript

/**
 * Dynamic Summarizer Service Tests
 * Tests the AI-powered video analysis with 6 directional templates
 */

class DynamicSummarizerTests {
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

  async testDynamicSummarizerClass() {
    try {
      // Import the service
      const { DynamicSummarizer } = await import('../../services/DynamicSummarizer.js');
      
      const summarizer = new DynamicSummarizer();
      
      // Test class instantiation
      this.log('DynamicSummarizer instantiation', summarizer instanceof DynamicSummarizer);
      
      // Test methods exist
      this.log('generateSummary method exists', typeof summarizer.generateSummary === 'function');
      this.log('promptTemplates property exists', summarizer.promptTemplates !== undefined);
      
      return true;
    } catch (error) {
      this.log('DynamicSummarizer class test', false, error.message);
      return false;
    }
  }

  async testDirectionalAnalysis() {
    try {
      const { DynamicSummarizer, AIPromptTemplates } = await import('../../services/DynamicSummarizer.js');
      
      const templates = new AIPromptTemplates();
      
      // Test all 6 directions
      const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
      const videoData = {
        title: 'Test Video: JavaScript Fundamentals',
        description: 'Learn the basics of JavaScript programming',
        duration: '15:30',
        channelName: 'Tech Education'
      };
      
      for (const direction of directions) {
        const prompt = templates.generateDirectionalPrompt(videoData, direction, {});
        this.log(`${direction} direction prompt`, typeof prompt === 'string' && prompt.length > 0);
      }
      
      return true;
    } catch (error) {
      this.log('Directional analysis test', false, error.message);
      return false;
    }
  }

  async testAIPromptGeneration() {
    try {
      const { AIPromptTemplates } = await import('../../services/DynamicSummarizer.js');
      
      const templates = new AIPromptTemplates();
      
      const videoData = {
        title: 'Advanced React Patterns',
        description: 'Deep dive into React hooks and context',
        tags: ['react', 'javascript', 'frontend'],
        duration: '25:45'
      };
      
      // Test technical analysis
      const technicalPrompt = templates.technical(videoData, {});
      this.log('Technical prompt generation', 
        technicalPrompt.includes('technical') && technicalPrompt.includes(videoData.title)
      );
      
      // Test educational analysis  
      const educationalPrompt = templates.educational(videoData, {});
      this.log('Educational prompt generation',
        educationalPrompt.includes('learning') && educationalPrompt.includes(videoData.title)
      );
      
      return true;
    } catch (error) {
      this.log('AI prompt generation test', false, error.message);
      return false;
    }
  }

  async testSummaryGeneration() {
    try {
      const { DynamicSummarizer } = await import('../../services/DynamicSummarizer.js');
      
      const summarizer = new DynamicSummarizer();
      
      const videoData = {
        title: 'Node.js Best Practices',
        description: 'Learn how to structure Node.js applications',
        channelName: 'Code Academy',
        duration: '18:20'
      };
      
      const context = {
        direction: 'technical',
        userContext: { experienceLevel: 'intermediate' }
      };
      
      // Note: This would require Ollama to be running for full test
      // For now, just test that the method exists and handles the call structure
      this.log('Summary generation method structure', 
        typeof summarizer.generateSummary === 'function'
      );
      
      // Test method signature
      const methodString = summarizer.generateSummary.toString();
      this.log('Method accepts videoData parameter',
        methodString.includes('videoData')
      );
      this.log('Method accepts context parameter',
        methodString.includes('context')
      );
      this.log('Method accepts options parameter',
        methodString.includes('options')
      );
      
      return true;
    } catch (error) {
      this.log('Summary generation test', false, error.message);
      return false;
    }
  }

  async runAllTests() {
    console.log('🧠 Running Dynamic Summarizer Tests...\n');
    
    await this.testDynamicSummarizerClass();
    await this.testDirectionalAnalysis();
    await this.testAIPromptGeneration();
    await this.testSummaryGeneration();
    
    console.log('\n📊 Dynamic Summarizer Test Results:');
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
export default DynamicSummarizerTests;

// Also export as named export
export { DynamicSummarizerTests };

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const tests = new DynamicSummarizerTests();
  tests.runAllTests();
}