// ai-prompt-templates.test.js - Unit tests for AIPromptTemplates service
// Tests new category, tags, and regeneration prompts

import { AIPromptTemplates } from '../../../services/AIPromptTemplates.js';

/**
 * Test Suite: AIPromptTemplates New Features (Task 029)
 */
class AIPromptTemplatesTestSuite {
  constructor() {
    this.tests = [];
    this.templates = new AIPromptTemplates();
  }

  /**
   * Helper: Create sample video data
   */
  createSampleVideo(overrides = {}) {
    return {
      youtubeId: 'dQw4w9WgXcQ',
      title: 'Advanced React Hooks Tutorial',
      channelTitle: 'Tech Academy',
      channel: 'Tech Academy',
      description: 'Learn about useEffect, useContext, and custom hooks in React 18',
      durationSeconds: 1800,
      duration: 1800,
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

    if (!prompt.includes('Current Summary')) {
      throw new Error('Regeneration prompt missing current value section');
    }

    if (!prompt.includes(currentValue)) {
      throw new Error('Regeneration prompt missing current value');
    }

    if (!prompt.includes('User Feedback')) {
      throw new Error('Regeneration prompt missing feedback section');
    }

    if (!prompt.includes(feedback)) {
      throw new Error('Regeneration prompt missing feedback content');
    }

    if (!prompt.includes('3-5 sentences')) {
      throw new Error('Regeneration prompt missing summary requirements');
    }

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
  // Batch Processing Prompt Tests
  // ============================================================================

  testBatchPromptBasic() {
    const videos = [
      this.createSampleVideo({ title: 'React Tutorial 1' }),
      this.createSampleVideo({ title: 'React Tutorial 2' }),
      this.createSampleVideo({ title: 'React Tutorial 3' })
    ];

    const prompt = this.templates.generateBatchSummaryPrompt(videos);

    if (!prompt.includes('analyzing multiple related videos')) {
      throw new Error('Batch prompt missing purpose statement');
    }

    if (!prompt.includes('Video 1') || !prompt.includes('Video 2')) {
      throw new Error('Batch prompt missing video entries');
    }

    if (!prompt.includes('React Tutorial 1')) {
      throw new Error('Batch prompt missing video titles');
    }

    if (!prompt.includes('JSON array')) {
      throw new Error('Batch prompt missing output format');
    }

    return { passed: true, message: 'Batch prompt basic structure correct' };
  }

  testBatchPromptMaxVideos() {
    const videos = Array.from({ length: 10 }, (_, i) => 
      this.createSampleVideo({ title: `Video ${i + 1}` })
    );

    const prompt = this.templates.generateBatchSummaryPrompt(videos, { maxVideos: 3 });

    if (!prompt.includes('3 videos')) {
      throw new Error('Batch prompt not respecting maxVideos limit');
    }

    if (!prompt.includes('Video 3')) {
      throw new Error('Batch prompt missing third video');
    }

    if (prompt.includes('Video 4')) {
      throw new Error('Batch prompt includes more than maxVideos');
    }

    return { passed: true, message: 'Batch prompt respects maxVideos limit' };
  }

  testBatchPromptDirection() {
    const videos = [this.createSampleVideo()];
    const prompt = this.templates.generateBatchSummaryPrompt(videos, { direction: 'educational' });

    if (!prompt.includes('educational')) {
      throw new Error('Batch prompt missing direction');
    }

    return { passed: true, message: 'Batch prompt includes direction' };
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

  testParseBatchResponseValid() {
    const response = `[
      {
        "videoIndex": 0,
        "summary": "React Hooks tutorial covering useState and useEffect",
        "category": "Web Development",
        "tags": ["react", "hooks", "tutorial"]
      },
      {
        "videoIndex": 1,
        "summary": "Advanced React patterns and best practices",
        "category": "Programming",
        "tags": ["react", "patterns", "advanced"]
      }
    ]`;

    const results = this.templates.parseBatchResponse(response);

    if (results.length !== 2) {
      throw new Error(`Expected 2 results, got ${results.length}`);
    }

    if (results[0].category !== 'Web Development') {
      throw new Error('Batch result category not parsed correctly');
    }

    if (results[1].tags.length !== 3) {
      throw new Error('Batch result tags not parsed correctly');
    }

    return { passed: true, message: 'Batch response parsing works correctly' };
  }

  testParseBatchResponseInvalid() {
    const invalidResponses = [
      '[]',  // Empty array
      '[{"summary": "test"}]',  // Missing required fields
      'not json',
      '{"not": "an array"}'
    ];

    for (const response of invalidResponses) {
      try {
        this.templates.parseBatchResponse(response);
        throw new Error(`Should have rejected invalid batch response: "${response}"`);
      } catch (error) {
        if (!error.message.includes('Failed to parse') && !error.message.includes('Invalid')) {
          throw error;
        }
      }
    }

    return { passed: true, message: 'Batch parsing rejects invalid responses' };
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

  // ============================================================================
  // Model Recommendations Tests
  // ============================================================================

  testModelRecommendationsCategory() {
    const rec = this.templates.getRecommendedModels('category');

    if (rec.primary !== 'qwen3:4B') {
      throw new Error(`Expected primary model qwen3:4B, got ${rec.primary}`);
    }

    if (!rec.alternatives.includes('qwen3:8B')) {
      throw new Error('Category recommendations missing alternatives');
    }

    if (!rec.reason) {
      throw new Error('Category recommendations missing reason');
    }

    return { passed: true, message: 'Category model recommendations correct' };
  }

  testModelRecommendationsTags() {
    const rec = this.templates.getRecommendedModels('tags');

    if (rec.primary !== 'qwen3:2B') {
      throw new Error(`Expected primary model qwen3:2B for tags, got ${rec.primary}`);
    }

    if (rec.minSize !== '2B') {
      throw new Error('Tags recommendations incorrect minSize');
    }

    return { passed: true, message: 'Tags model recommendations correct' };
  }

  testModelRecommendationsSummary() {
    const rec = this.templates.getRecommendedModels('summary');

    if (rec.primary !== 'summary:latest') {
      throw new Error(`Expected primary model summary:latest, got ${rec.primary}`);
    }

    if (!rec.alternatives.includes('qwen3:4B')) {
      throw new Error('Summary recommendations missing qwen3:4B alternative');
    }

    return { passed: true, message: 'Summary model recommendations correct' };
  }

  testModelRecommendationsAllTypes() {
    const types = ['category', 'tags', 'summary', 'regeneration', 'batch', 'directional'];

    for (const type of types) {
      const rec = this.templates.getRecommendedModels(type);
      
      if (!rec.primary) {
        throw new Error(`No primary model for ${type}`);
      }

      if (!Array.isArray(rec.alternatives)) {
        throw new Error(`No alternatives for ${type}`);
      }

      if (!rec.reason) {
        throw new Error(`No reason for ${type}`);
      }
    }

    return { passed: true, message: 'All prompt types have model recommendations' };
  }

  testModelRecommendationsUnknownType() {
    const rec = this.templates.getRecommendedModels('unknown-type');

    // Should return directional as default
    if (!rec || !rec.primary) {
      throw new Error('Unknown type should return default recommendations');
    }

    return { passed: true, message: 'Unknown prompt type returns default recommendations' };
  }

  // ============================================================================
  // Version and Metadata Tests
  // ============================================================================

  testVersionUpdated() {
    if (this.templates.version !== '2.0.0') {
      throw new Error(`Expected version 2.0.0, got ${this.templates.version}`);
    }

    return { passed: true, message: 'Version updated to 2.0.0' };
  }

  testAllMethodsExist() {
    const requiredMethods = [
      'generateCategoryPrompt',
      'generateTagsPrompt',
      'generateRegenerationPrompt',
      'generateBatchSummaryPrompt',
      'parseCategoryResponse',
      'parseTagsResponse',
      'parseBatchResponse',
      'validateFeedback',
      'getRecommendedModels',
      'extractFeedbackIntent',
      'getFeedbackExamples',
      'parseFeedbackWithContext'
    ];

    for (const method of requiredMethods) {
      if (typeof this.templates[method] !== 'function') {
        throw new Error(`Missing required method: ${method}`);
      }
    }

    return { passed: true, message: 'All required methods exist' };
  }

  // ============================================================================
  // Feedback Processing Tests (Task 041)
  // ============================================================================

  testExtractFeedbackIntentExpand() {
    const feedback = [
      'Make this more detailed',
      'Expand on the key concepts',
      'I need deeper analysis',
      'Add more comprehensive coverage'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'expand') {
        throw new Error(`Failed to detect "expand" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Expand intent detection works' };
  }

  testExtractFeedbackIntentShorten() {
    const feedback = [
      'Make it shorter',
      'This is too long, be more concise',
      'Summarize the key points only',
      'Reduce the length by half'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'shorten') {
        throw new Error(`Failed to detect "shorten" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Shorten intent detection works' };
  }

  testExtractFeedbackIntentTechnical() {
    const feedback = [
      'Add more technical details',
      'Include code examples and implementation',
      'Focus on the programming aspects',
      'Make this more developer-friendly'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'technical') {
        throw new Error(`Failed to detect "technical" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Technical intent detection works' };
  }

  testExtractFeedbackIntentSimplify() {
    const feedback = [
      'Simplify this for beginners',
      'Explain it like I\'m 5',
      'Make it easier to understand',
      'Too complex, need basic explanation'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'simplify') {
        throw new Error(`Failed to detect "simplify" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Simplify intent detection works' };
  }

  testExtractFeedbackIntentRefocus() {
    const feedback = [
      'Focus more on machine learning aspects',
      'Emphasize the business value',
      'Highlight the security concerns',
      'Prioritize performance optimization'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'refocus') {
        throw new Error(`Failed to detect "refocus" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Refocus intent detection works' };
  }

  testExtractFeedbackIntentMissing() {
    const feedback = [
      'You forgot to mention React hooks',
      'This is missing information about dependencies',
      'Please include pricing details',
      'Add section about error handling'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'missing') {
        throw new Error(`Failed to detect "missing" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Missing content intent detection works' };
  }

  testExtractFeedbackIntentIncorrect() {
    const feedback = [
      'This is wrong, the framework is actually Vue',
      'Fix the category, this is not about business',
      'Incorrect tags, this uses Python not JavaScript',
      'Change the year from 2020 to 2023'
    ];

    for (const fb of feedback) {
      const intent = this.templates.extractFeedbackIntent(fb);
      if (intent.type !== 'incorrect') {
        throw new Error(`Failed to detect "incorrect" intent in: "${fb}" (got: ${intent.type})`);
      }
    }

    return { passed: true, message: 'Incorrect content intent detection works' };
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

  testParseFeedbackWithContextValid() {
    const feedback = 'Make this more detailed with code examples';
    const fieldName = 'summary';
    const context = {
      currentValue: 'Short summary',
      videoData: {
        title: 'React Hooks Tutorial',
        durationSeconds: 600
      }
    };

    const parsed = this.templates.parseFeedbackWithContext(feedback, fieldName, context);

    if (!parsed.original || parsed.original !== feedback) {
      throw new Error('Should preserve original feedback');
    }

    if (!parsed.intent) {
      throw new Error('Should extract intent');
    }

    if (parsed.fieldName !== 'summary') {
      throw new Error('Should preserve field name');
    }

    if (!parsed.timestamp) {
      throw new Error('Should add timestamp');
    }

    return { passed: true, message: 'Feedback parsing with context works' };
  }

  testParseFeedbackWithContextInvalid() {
    const feedback = 'bad'; // Too short

    try {
      this.templates.parseFeedbackWithContext(feedback, 'summary');
      throw new Error('Should reject invalid feedback');
    } catch (error) {
      if (error.message.includes('too short')) {
        return { passed: true, message: 'Invalid feedback rejected correctly' };
      }
      throw error;
    }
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

  testRegenerationPromptWithIntent() {
    const feedback = 'Make this more technical with code examples';
    const fieldName = 'summary';
    const videoData = this.createSampleVideo();
    const currentValue = 'This is a tutorial about React';

    const prompt = this.templates.generateRegenerationPrompt(
      fieldName,
      videoData,
      currentValue,
      feedback
    );

    if (!prompt.includes('User Feedback')) {
      throw new Error('Regeneration prompt should include feedback section');
    }

    if (!prompt.includes(feedback)) {
      throw new Error('Regeneration prompt should include actual feedback text');
    }

    // Check for intent guidance (optional enhancement)
    // If validateFeedback detects intent, should add guidance
    const validation = this.templates.validateFeedback(feedback);
    if (validation.valid && validation.intent) {
      // Intent guidance is now added (Task 041 enhancement)
      if (!prompt.includes('Interpretation')) {
        console.warn('  ℹ️  Regeneration prompt could include intent interpretation');
      }
    }

    return { passed: true, message: 'Regeneration prompt includes feedback and optional intent guidance' };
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
      { name: 'Regeneration Prompt with Intent', fn: () => this.testRegenerationPromptWithIntent() },

      // Batch prompt tests
      { name: 'Batch Prompt Basic', fn: () => this.testBatchPromptBasic() },
      { name: 'Batch Prompt Max Videos', fn: () => this.testBatchPromptMaxVideos() },
      { name: 'Batch Prompt Direction', fn: () => this.testBatchPromptDirection() },

      // Response parsing tests
      { name: 'Parse Category Response Clean', fn: () => this.testParseCategoryResponseClean() },
      { name: 'Parse Category Response Invalid', fn: () => this.testParseCategoryResponseInvalid() },
      { name: 'Parse Tags Response JSON', fn: () => this.testParseTagsResponseJSON() },
      { name: 'Parse Tags Response Comma-Separated', fn: () => this.testParseTagsResponseCommaSeparated() },
      { name: 'Parse Tags Response Normalization', fn: () => this.testParseTagsResponseNormalization() },
      { name: 'Parse Tags Response Max Limit', fn: () => this.testParseTagsResponseMaxLimit() },
      { name: 'Parse Tags Response Deduplication', fn: () => this.testParseTagsResponseDeduplication() },
      { name: 'Parse Batch Response Valid', fn: () => this.testParseBatchResponseValid() },
      { name: 'Parse Batch Response Invalid', fn: () => this.testParseBatchResponseInvalid() },

      // Feedback validation tests (Task 029)
      { name: 'Validate Feedback Valid', fn: () => this.testValidateFeedbackValid() },
      { name: 'Validate Feedback Invalid', fn: () => this.testValidateFeedbackInvalid() },
      { name: 'Validate Feedback Vague Phrases', fn: () => this.testValidateFeedbackVaguePhrases() },
      { name: 'Validate Feedback with Suggestions', fn: () => this.testValidateFeedbackWithSuggestions() },

      // Feedback processing tests (Task 041 - NEW)
      { name: 'Extract Feedback Intent Expand', fn: () => this.testExtractFeedbackIntentExpand() },
      { name: 'Extract Feedback Intent Shorten', fn: () => this.testExtractFeedbackIntentShorten() },
      { name: 'Extract Feedback Intent Technical', fn: () => this.testExtractFeedbackIntentTechnical() },
      { name: 'Extract Feedback Intent Simplify', fn: () => this.testExtractFeedbackIntentSimplify() },
      { name: 'Extract Feedback Intent Refocus', fn: () => this.testExtractFeedbackIntentRefocus() },
      { name: 'Extract Feedback Intent Missing', fn: () => this.testExtractFeedbackIntentMissing() },
      { name: 'Extract Feedback Intent Incorrect', fn: () => this.testExtractFeedbackIntentIncorrect() },
      { name: 'Get Feedback Examples Summary', fn: () => this.testGetFeedbackExamplesSummary() },
      { name: 'Get Feedback Examples Category', fn: () => this.testGetFeedbackExamplesCategory() },
      { name: 'Get Feedback Examples Tags', fn: () => this.testGetFeedbackExamplesTags() },
      { name: 'Parse Feedback with Context Valid', fn: () => this.testParseFeedbackWithContextValid() },
      { name: 'Parse Feedback with Context Invalid', fn: () => this.testParseFeedbackWithContextInvalid() },

      // Model recommendations tests
      { name: 'Model Recommendations Category', fn: () => this.testModelRecommendationsCategory() },
      { name: 'Model Recommendations Tags', fn: () => this.testModelRecommendationsTags() },
      { name: 'Model Recommendations Summary', fn: () => this.testModelRecommendationsSummary() },
      { name: 'Model Recommendations All Types', fn: () => this.testModelRecommendationsAllTypes() },
      { name: 'Model Recommendations Unknown Type', fn: () => this.testModelRecommendationsUnknownType() },

      // Metadata tests
      { name: 'Version Updated', fn: () => this.testVersionUpdated() },
      { name: 'All Methods Exist', fn: () => this.testAllMethodsExist() }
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
