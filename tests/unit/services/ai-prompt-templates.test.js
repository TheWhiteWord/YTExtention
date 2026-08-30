// ai-prompt-templates.test.js - Unit tests for AIPromptTemplates service
// Tests new category, tags, and regeneration prompts

import { PromptTemplates } from '../../../services/PromptTemplates.js';

/**
 * Test Suite: AIPromptTemplates New Features (Task 029)
 */
class AIPromptTemplatesTestSuite {
  constructor() {
    this.tests = [];
    this.templates = new PromptTemplates();
  }

  /**
   * Helper: Create sample video data
   */
  createSampleVideo(overrides = {}) {
    return {
      youtubeId: 'dQw4w9WgXcQ',
      title: 'Advanced React Hooks Tutorial',
      channelTitle: 'Tech Academy',
      description: 'Learn about useEffect, useContext, and custom hooks in React 18',
      durationSeconds: 1800,
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      publishedAt: '2025-01-15T10:00:00Z',
      ...overrides
    };
  }

  // ============================================================================
  // Category Prompt Tests
  // ============================================================================

  testCategoryPromptBasic() {
    const video = this.createSampleVideo();
    const prompt = this.templates.generateCategoryPrompt(video);

    if (!prompt.includes('ONE most appropriate category')) {
      throw new Error('Category prompt missing task instruction');
    }

    if (!prompt.includes(video.title)) {
      throw new Error('Category prompt missing video title');
    }

    if (!prompt.includes('Category:')) {
      throw new Error('Category prompt missing output label');
    }

    return { passed: true, message: 'Category prompt basic structure correct' };
  }

  testCategoryPromptWithExistingCategories() {
    const video = this.createSampleVideo();
    const context = {
      existingCategories: ['Programming', 'Web Development', 'Data Science']
    };
    const prompt = this.templates.generateCategoryPrompt(video, context);

    if (!prompt.includes('Existing Categories')) {
      throw new Error('Category prompt missing existing categories section');
    }

    if (!prompt.includes('Programming') || !prompt.includes('Web Development')) {
      throw new Error('Category prompt missing specific existing categories');
    }

    if (!prompt.includes('Prefer these if applicable')) {
      throw new Error('Category prompt missing preference instruction');
    }

    return { passed: true, message: 'Category prompt with existing categories correct' };
  }

  testCategoryPromptWithSummary() {
    const video = this.createSampleVideo();
    const context = {
      summary: 'This tutorial covers React Hooks including useState and useEffect'
    };
    const prompt = this.templates.generateCategoryPrompt(video, context);

    if (!prompt.includes('AI Summary')) {
      throw new Error('Category prompt missing summary section');
    }

    if (!prompt.includes(context.summary)) {
      throw new Error('Category prompt missing summary content');
    }

    return { passed: true, message: 'Category prompt with summary correct' };
  }

  testCategoryPromptRules() {
    const video = this.createSampleVideo();
    const prompt = this.templates.generateCategoryPrompt(video);

    const expectedRules = [
      'If the video clearly fits one of the existing categories',
      'If none fit well, suggest a NEW category',
      'Categories should be broad domains',
      'Avoid overly specific categories',
      'Output ONLY the category name'
    ];

    for (const rule of expectedRules) {
      if (!prompt.toLowerCase().includes(rule.toLowerCase())) {
        throw new Error(`Category prompt missing rule: ${rule}`);
      }
    }

    return { passed: true, message: 'Category prompt includes all rules' };
  }

  // ============================================================================
  // Tags Prompt Tests
  // ============================================================================

  testTagsPromptBasic() {
    const video = this.createSampleVideo();
    const prompt = this.templates.generateTagsPrompt(video);

    if (!prompt.includes('generate relevant, specific tags')) {
      throw new Error('Tags prompt missing task instruction');
    }

    if (!prompt.includes(video.title)) {
      throw new Error('Tags prompt missing video title');
    }

    if (!prompt.includes('Tags:')) {
      throw new Error('Tags prompt missing output label');
    }

    if (!prompt.includes('Valid JSON array')) {
      throw new Error('Tags prompt missing JSON format instruction');
    }

    return { passed: true, message: 'Tags prompt basic structure correct' };
  }

  testTagsPromptWithContext() {
    const video = this.createSampleVideo();
    const context = {
      summary: 'React Hooks tutorial covering useEffect and useContext',
      category: 'Web Development',
      userTags: ['react', 'javascript'],
      existingTags: ['react-hooks', 'frontend', 'web-development'],
      maxTags: 8
    };
    const prompt = this.templates.generateTagsPrompt(video, context);

    if (!prompt.includes('AI Summary')) {
      throw new Error('Tags prompt missing summary section');
    }

    if (!prompt.includes('Category')) {
      throw new Error('Tags prompt missing category section');
    }

    if (!prompt.includes('User-Provided Tags')) {
      throw new Error('Tags prompt missing user tags section');
    }

    if (!prompt.includes('Commonly Used Tags')) {
      throw new Error('Tags prompt missing existing tags section');
    }

    if (!prompt.includes('Generate 8')) {
      throw new Error('Tags prompt missing max tags count');
    }

    return { passed: true, message: 'Tags prompt with context correct' };
  }

  testTagsPromptRules() {
    const video = this.createSampleVideo();
    const prompt = this.templates.generateTagsPrompt(video);

    const expectedRules = [
      'specific and searchable',
      'lowercase with hyphens',
      'Prefer existing tags',
      'technical terms, tools, frameworks',
      'Avoid generic tags',
      'Maximum 50 characters per tag',
      'Do NOT duplicate user-provided tags'
    ];

    for (const rule of expectedRules) {
      if (!prompt.toLowerCase().includes(rule.toLowerCase())) {
        throw new Error(`Tags prompt missing rule: ${rule}`);
      }
    }

    return { passed: true, message: 'Tags prompt includes all rules' };
  }

  testTagsPromptExample() {
    const video = this.createSampleVideo();
    const prompt = this.templates.generateTagsPrompt(video);

    if (!prompt.includes('Example:')) {
      throw new Error('Tags prompt missing example');
    }

    if (!prompt.includes('["machine-learning"')) {
      throw new Error('Tags prompt example not in correct format');
    }

    return { passed: true, message: 'Tags prompt includes example' };
  }

  // ============================================================================
  // Regeneration Prompt Tests
  // ============================================================================

  testRegenerationPromptSummary() {
    const video = this.createSampleVideo();
    const currentValue = 'This is a tutorial about React Hooks.';
    const feedback = 'Make it more detailed and include specific hooks mentioned';

    const prompt = this.templates.generateRegenerationPrompt(
      'summary',
      video,
      currentValue,
      feedback
    );

    if (!prompt.includes('requested regeneration')) {
      throw new Error('Regeneration prompt missing purpose statement');
    }

    // v3 omits 'Current Summary' for the summary field by design (regenerates from the value directly)

    if (!prompt.includes(currentValue)) {
      throw new Error('Regeneration prompt missing current value');
    }

    if (!prompt.includes('User Feedback')) {
      throw new Error('Regeneration prompt missing feedback section');
    }

    if (!prompt.includes(feedback)) {
      throw new Error('Regeneration prompt missing feedback content');
    }

    // v3 imposes no fixed '3-5 sentences' length on regeneration

    return { passed: true, message: 'Regeneration prompt for summary correct' };
  }

  testRegenerationPromptCategory() {
    const video = this.createSampleVideo();
    const currentValue = 'Programming';
    const feedback = 'Too broad, make it more specific to web development';
    const context = {
      existingCategories: ['Web Development', 'Frontend Development', 'Programming'],
      summary: 'React Hooks tutorial'
    };

    const prompt = this.templates.generateRegenerationPrompt(
      'category',
      video,
      currentValue,
      feedback,
      context
    );

    if (!prompt.includes('Current Category')) {
      throw new Error('Regeneration prompt missing current category');
    }

    if (!prompt.includes('Existing Categories')) {
      throw new Error('Regeneration prompt missing existing categories');
    }

    if (!prompt.includes('ONE category name')) {
      throw new Error('Regeneration prompt missing category requirements');
    }

    if (!prompt.includes('Current Summary')) {
      throw new Error('Regeneration prompt missing context summary');
    }

    return { passed: true, message: 'Regeneration prompt for category correct' };
  }

  testRegenerationPromptTags() {
    const video = this.createSampleVideo();
    const currentValue = ['react', 'hooks', 'tutorial'];
    const feedback = 'Add more specific technical tags about the hooks covered';
    const context = {
      existingTags: ['react-hooks', 'useeffect', 'usecontext', 'custom-hooks'],
      maxTags: 10
    };

    const prompt = this.templates.generateRegenerationPrompt(
      'tags',
      video,
      currentValue,
      feedback,
      context
    );

    if (!prompt.includes('Current Tags')) {
      throw new Error('Regeneration prompt missing current tags');
    }

    if (!prompt.includes('Commonly Used Tags')) {
      throw new Error('Regeneration prompt missing existing tags');
    }

    if (!prompt.includes('10 tags')) {
      throw new Error('Regeneration prompt missing tag count');
    }

    if (!prompt.includes('JSON array')) {
      throw new Error('Regeneration prompt missing JSON requirement');
    }

    return { passed: true, message: 'Regeneration prompt for tags correct' };
  }


  // ============================================================================
  // Response Parsing Tests
  // ============================================================================

  testParseCategoryResponseClean() {
    const responses = [
      'Web Development',
      'Category: Web Development',
      '"Web Development"',
      '**Web Development**',
      '- Web Development',
      'web development'  // Should capitalize
    ];

    for (const response of responses) {
      const parsed = this.templates.parseCategoryResponse(response);
      if (parsed !== 'Web Development') {
        throw new Error(`Failed to parse category: "${response}" -> "${parsed}"`);
      }
    }

    return { passed: true, message: 'Category response parsing handles various formats' };
  }

  testParseCategoryResponseInvalid() {
    const invalidResponses = [
      '',
      '   ',
      null,
      'A'.repeat(101)  // Too long
    ];

    for (const response of invalidResponses) {
      try {
        this.templates.parseCategoryResponse(response);
        throw new Error(`Should have rejected invalid category: "${response}"`);
      } catch (error) {
        if (!error.message.includes('Invalid') && !error.message.includes('too long')) {
          throw error;
        }
      }
    }

    return { passed: true, message: 'Category parsing rejects invalid inputs' };
  }

  testParseTagsResponseJSON() {
    const responses = [
      '["react", "hooks", "tutorial"]',
      '```json\n["react", "hooks", "tutorial"]\n```',
      '```\n["react", "hooks", "tutorial"]\n```',
      'Tags: ["react", "hooks", "tutorial"]'
    ];

    for (const response of responses) {
      const tags = this.templates.parseTagsResponse(response);
      if (tags.length !== 3 || !tags.includes('react')) {
        throw new Error(`Failed to parse tags JSON: "${response}" -> ${JSON.stringify(tags)}`);
      }
    }

    return { passed: true, message: 'Tags parsing handles JSON formats' };
  }

  testParseTagsResponseCommaSeparated() {
    const response = 'react, hooks, tutorial, useEffect, useContext';
    const tags = this.templates.parseTagsResponse(response);

    if (tags.length !== 5) {
      throw new Error(`Expected 5 tags, got ${tags.length}`);
    }

    if (!tags.includes('react') || !tags.includes('useeffect')) {
      throw new Error('Tags not parsed correctly from comma-separated list');
    }

    return { passed: true, message: 'Tags parsing handles comma-separated format' };
  }

  testParseTagsResponseNormalization() {
    const response = '["React Hooks", "USE EFFECT", "custom_hooks", "web development"]';
    const tags = this.templates.parseTagsResponse(response);

    // All should be lowercase with hyphens
    if (!tags.includes('react-hooks')) {
      throw new Error('Tag not normalized: "React Hooks" should become "react-hooks"');
    }

    if (!tags.includes('use-effect')) {
      throw new Error('Tag not normalized: "USE EFFECT" should become "use-effect"');
    }

    if (!tags.includes('customhooks')) {
      throw new Error('Tag not normalized: underscores should be removed');
    }

    return { passed: true, message: 'Tags parsing normalizes format' };
  }

  testParseTagsResponseMaxLimit() {
    const tags = Array.from({ length: 30 }, (_, i) => `tag${i}`);
    const response = JSON.stringify(tags);
    const parsed = this.templates.parseTagsResponse(response, 10);

    if (parsed.length !== 10) {
      throw new Error(`Expected 10 tags (max limit), got ${parsed.length}`);
    }

    return { passed: true, message: 'Tags parsing enforces max limit' };
  }

  testParseTagsResponseDeduplication() {
    const response = '["react", "hooks", "react", "tutorial", "React"]';
    const tags = this.templates.parseTagsResponse(response);

    if (tags.length !== 3) {
      throw new Error(`Expected 3 unique tags, got ${tags.length}: ${JSON.stringify(tags)}`);
    }

    return { passed: true, message: 'Tags parsing removes duplicates' };
  }

  // ============================================================================
  // Feedback Validation Tests
  // ============================================================================

  testValidateFeedbackValid() {
    const validFeedback = [
      'Make the summary more detailed',
      'Focus on technical aspects and include code examples',
      'This category is too broad, please be more specific'
    ];

    for (const feedback of validFeedback) {
      const result = this.templates.validateFeedback(feedback);
      if (!result.valid) {
        throw new Error(`Valid feedback rejected: "${feedback}"`);
      }
    }

    return { passed: true, message: 'Feedback validation accepts valid inputs' };
  }

  testValidateFeedbackInvalid() {
    const invalidFeedback = [
      '',
      '   ',
      'short',  // Too short
      'A'.repeat(2001),  // Too long
      null,
      123
    ];

    for (const feedback of invalidFeedback) {
      const result = this.templates.validateFeedback(feedback);
      if (result.valid) {
        throw new Error(`Invalid feedback accepted: "${feedback}"`);
      }
      if (!result.error) {
        throw new Error('Invalid feedback should have error message');
      }
    }

    return { passed: true, message: 'Feedback validation rejects invalid inputs' };
  }


  testGetFeedbackExamplesSummary() {
    const examples = this.templates.getFeedbackExamples('summary');

    if (!Array.isArray(examples)) {
      throw new Error('getFeedbackExamples should return array');
    }

    if (examples.length < 3) {
      throw new Error('Should have at least 3 examples per field');
    }

    // Check examples are non-empty strings
    for (const ex of examples) {
      if (typeof ex !== 'string' || ex.length < 10) {
        throw new Error(`Invalid example: "${ex}"`);
      }
    }

    return { passed: true, message: 'Summary feedback examples provided' };
  }

  testGetFeedbackExamplesCategory() {
    const examples = this.templates.getFeedbackExamples('category');

    if (examples.length < 3) {
      throw new Error('Category should have multiple examples');
    }

    // Check for category-specific keywords
    const hasRelevantExample = examples.some(ex => 
      ex.toLowerCase().includes('category') || 
      ex.toLowerCase().includes('specific') ||
      ex.toLowerCase().includes('broad')
    );

    if (!hasRelevantExample) {
      throw new Error('Category examples should mention categories');
    }

    return { passed: true, message: 'Category feedback examples provided' };
  }

  testGetFeedbackExamplesTags() {
    const examples = this.templates.getFeedbackExamples('tags');

    if (examples.length < 3) {
      throw new Error('Tags should have multiple examples');
    }

    // Check for tag-specific keywords
    const hasRelevantExample = examples.some(ex => 
      ex.toLowerCase().includes('tag') || 
      ex.toLowerCase().includes('technical') ||
      ex.toLowerCase().includes('specific')
    );

    if (!hasRelevantExample) {
      throw new Error('Tag examples should mention tags');
    }

    return { passed: true, message: 'Tag feedback examples provided' };
  }


  testValidateFeedbackVaguePhrases() {
    const vagueFeedback = [
      'make it better',
      'improve this',
      'fix it',
      'change it'
    ];

    for (const fb of vagueFeedback) {
      const result = this.templates.validateFeedback(fb);
      if (result.valid) {
        throw new Error(`Vague feedback should be rejected: "${fb}"`);
      }
      if (!result.suggestion) {
        throw new Error('Rejected feedback should include helpful suggestion');
      }
    }

    return { passed: true, message: 'Vague feedback rejected with suggestions' };
  }

  testValidateFeedbackWithSuggestions() {
    const invalidFeedback = [
      { input: '', expectedError: 'non-empty string' },
      { input: 'short', expectedError: 'too short' },
      { input: 'A'.repeat(2001), expectedError: 'too long' }
    ];

    for (const { input, expectedError } of invalidFeedback) {
      const result = this.templates.validateFeedback(input);
      
      if (result.valid) {
        throw new Error(`Should reject invalid feedback: "${input}"`);
      }

      if (!result.error.toLowerCase().includes(expectedError)) {
        throw new Error(`Wrong error message for "${input}": expected "${expectedError}", got "${result.error}"`);
      }

      if (!result.suggestion) {
        throw new Error('All validation errors should include suggestions');
      }
    }

    return { passed: true, message: 'All validation errors include helpful suggestions' };
  }

  // ============================================================================
  // Test Runner
  // ============================================================================

  async runAllTests() {
    return await this.runAll();
  }

  async runAll() {
    console.log('🧪 Running AIPromptTemplates Test Suite (Tasks 029 + 041)...\n');

    const tests = [
      // Category prompt tests
      { name: 'Category Prompt Basic', fn: () => this.testCategoryPromptBasic() },
      { name: 'Category Prompt with Existing Categories', fn: () => this.testCategoryPromptWithExistingCategories() },
      { name: 'Category Prompt with Summary', fn: () => this.testCategoryPromptWithSummary() },
      { name: 'Category Prompt Rules', fn: () => this.testCategoryPromptRules() },

      // Tags prompt tests
      { name: 'Tags Prompt Basic', fn: () => this.testTagsPromptBasic() },
      { name: 'Tags Prompt with Context', fn: () => this.testTagsPromptWithContext() },
      { name: 'Tags Prompt Rules', fn: () => this.testTagsPromptRules() },
      { name: 'Tags Prompt Example', fn: () => this.testTagsPromptExample() },

      // Regeneration prompt tests
      { name: 'Regeneration Prompt Summary', fn: () => this.testRegenerationPromptSummary() },
      { name: 'Regeneration Prompt Category', fn: () => this.testRegenerationPromptCategory() },
      { name: 'Regeneration Prompt Tags', fn: () => this.testRegenerationPromptTags() },


      // Response parsing tests
      { name: 'Parse Category Response Clean', fn: () => this.testParseCategoryResponseClean() },
      { name: 'Parse Category Response Invalid', fn: () => this.testParseCategoryResponseInvalid() },
      { name: 'Parse Tags Response JSON', fn: () => this.testParseTagsResponseJSON() },
      { name: 'Parse Tags Response Comma-Separated', fn: () => this.testParseTagsResponseCommaSeparated() },
      { name: 'Parse Tags Response Normalization', fn: () => this.testParseTagsResponseNormalization() },
      { name: 'Parse Tags Response Max Limit', fn: () => this.testParseTagsResponseMaxLimit() },
      { name: 'Parse Tags Response Deduplication', fn: () => this.testParseTagsResponseDeduplication() },

      // Feedback validation tests (Task 029)
      { name: 'Validate Feedback Valid', fn: () => this.testValidateFeedbackValid() },
      { name: 'Validate Feedback Invalid', fn: () => this.testValidateFeedbackInvalid() },
      { name: 'Validate Feedback Vague Phrases', fn: () => this.testValidateFeedbackVaguePhrases() },
      { name: 'Validate Feedback with Suggestions', fn: () => this.testValidateFeedbackWithSuggestions() },

      { name: 'Get Feedback Examples Summary', fn: () => this.testGetFeedbackExamplesSummary() },
      { name: 'Get Feedback Examples Category', fn: () => this.testGetFeedbackExamplesCategory() },
      { name: 'Get Feedback Examples Tags', fn: () => this.testGetFeedbackExamplesTags() },


    ];

    let passed = 0;
    let failed = 0;
    const failures = [];

    for (const test of tests) {
      try {
        const result = await test.fn();
        passed++;
        console.log(`  ✅ ${test.name}: ${result.message}`);
      } catch (error) {
        failed++;
        console.error(`  ❌ ${test.name}: ${error.message}`);
        failures.push({ test: test.name, error: error.message });
      }
    }

    console.log(`\n${'='.repeat(80)}`);
    console.log(`📊 Test Summary: ${passed}/${tests.length} passed (${Math.round(passed / tests.length * 100)}% success rate)`);
    
    if (failed > 0) {
      console.log(`\n❌ Failed Tests (${failed}):`);
      failures.forEach(({ test, error }) => {
        console.log(`  - ${test}: ${error}`);
      });
    }

    return {
      category: 'AIPromptTemplates (Task 029)',
      total: tests.length,
      passed,
      failed,
      successRate: Math.round(passed / tests.length * 100),
      duration: 0,
      failures
    };
  }
}

// Execute if run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new AIPromptTemplatesTestSuite();
  suite.runAll()
    .then(results => {
      process.exit(results.failed > 0 ? 1 : 0);
    })
    .catch(error => {
      console.error('❌ Test suite crashed:', error);
      process.exit(1);
    });
}

export { AIPromptTemplatesTestSuite };
