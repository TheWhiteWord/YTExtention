/**
 * Unit tests for Save Form Validation (Task 022)
 * Tests the validation logic for the save video form
 */

// Mock validation functions from sidepanel.js
class ValidationTester {
  constructor() {
    this.validationErrors = new Map();
    this.isFormValid = false;
  }

  /**
   * Validate YouTube URL format (copied from sidepanel.js)
   */
  isValidYouTubeUrl(url) {
    if (!url) return false;
    
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();
      
      // Check for valid YouTube domains
      const validDomains = ['www.youtube.com', 'youtube.com', 'youtu.be', 'm.youtube.com'];
      if (!validDomains.includes(hostname)) {
        return false;
      }
      
      // Check for valid YouTube URL patterns
      if (hostname === 'youtu.be') {
        // youtu.be/VIDEO_ID format
        return urlObj.pathname.length > 1;
      } else {
        // youtube.com/watch?v= or /shorts/ format
        const hasWatchParam = urlObj.searchParams.has('v');
        const isShortsUrl = urlObj.pathname.includes('/shorts/');
        return hasWatchParam || isShortsUrl;
      }
    } catch (error) {
      return false;
    }
  }

  /**
   * Validate save form (simplified version for testing)
   */
  validateSaveForm(videoData, collection) {
    this.validationErrors.clear();
    
    // 1. Validate video title (required)
    const title = videoData?.title;
    if (!title || title.trim() === '' || title === 'Loading video info...') {
      this.validationErrors.set('title', 'Video title is required');
    }
    
    // 2. Validate URL (required, must be YouTube)
    const url = videoData?.url || videoData?.canonicalUrl;
    if (!url || !this.isValidYouTubeUrl(url)) {
      this.validationErrors.set('url', 'Invalid YouTube URL');
    }
    
    // 3. Validate collection (required)
    if (!collection || collection === '' || collection === 'new') {
      this.validationErrors.set('collection', 'Please select a collection');
    }
    
    // Form is valid if no errors
    this.isFormValid = this.validationErrors.size === 0;
    
    return this.isFormValid;
  }
}

// Test suite
class ValidationTestSuite {
  constructor() {
    this.validator = new ValidationTester();
    this.passedTests = 0;
    this.failedTests = 0;
    this.testResults = [];
  }

  assert(condition, testName, errorMessage) {
    if (condition) {
      this.passedTests++;
      this.testResults.push({ name: testName, passed: true });
      console.log(`✅ PASS: ${testName}`);
    } else {
      this.failedTests++;
      this.testResults.push({ name: testName, passed: false, error: errorMessage });
      console.error(`❌ FAIL: ${testName}`);
      if (errorMessage) console.error(`   ${errorMessage}`);
    }
  }

  assertEqual(actual, expected, testName) {
    const passed = actual === expected;
    this.assert(passed, testName, 
      `Expected: ${expected}, Got: ${actual}`);
  }

  // Test 1: URL Validation - Valid URLs
  testValidYouTubeUrls() {
    console.log('\n📋 Test Group 1: Valid YouTube URLs');
    
    const validUrls = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/ABC123',
      'https://youtube.com/shorts/XYZ789'
    ];

    validUrls.forEach((url, index) => {
      const result = this.validator.isValidYouTubeUrl(url);
      this.assertEqual(result, true, `Valid URL ${index + 1}: ${url}`);
    });
  }

  // Test 2: URL Validation - Invalid URLs
  testInvalidYouTubeUrls() {
    console.log('\n📋 Test Group 2: Invalid YouTube URLs');
    
    const invalidUrls = [
      'https://example.com/video',
      'https://vimeo.com/123456',
      'https://dailymotion.com/video',
      'https://youtube.com',  // No video ID
      'https://youtu.be/',    // No video ID
      'not-a-url',
      '',
      null,
      undefined
    ];

    invalidUrls.forEach((url, index) => {
      const result = this.validator.isValidYouTubeUrl(url);
      this.assertEqual(result, false, `Invalid URL ${index + 1}: ${url || 'empty/null'}`);
    });
  }

  // Test 3: Required Field Validation - Valid Data
  testValidFormData() {
    console.log('\n📋 Test Group 3: Valid Form Data');
    
    const validVideoData = {
      title: 'Amazing YouTube Video',
      url: 'https://youtube.com/watch?v=dQw4w9WgXcQ'
    };
    const validCollection = 'watch-later';

    const result = this.validator.validateSaveForm(validVideoData, validCollection);
    this.assertEqual(result, true, 'Valid form data should pass validation');
    this.assertEqual(this.validator.validationErrors.size, 0, 'No validation errors for valid data');
  }

  // Test 4: Required Field Validation - Missing Title
  testMissingTitle() {
    console.log('\n📋 Test Group 4: Missing Title');
    
    const testCases = [
      { title: '', url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' },
      { title: 'Loading video info...', url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' },
      { title: null, url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' },
      { url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' } // title undefined
    ];

    testCases.forEach((videoData, index) => {
      const result = this.validator.validateSaveForm(videoData, 'watch-later');
      this.assertEqual(result, false, `Missing/invalid title case ${index + 1} should fail`);
      this.assert(
        this.validator.validationErrors.has('title'),
        `Title error should be present for case ${index + 1}`,
        'Title validation error not found'
      );
    });
  }

  // Test 5: Required Field Validation - Missing URL
  testMissingUrl() {
    console.log('\n📋 Test Group 5: Missing URL');
    
    const testCases = [
      { title: 'Video Title', url: '' },
      { title: 'Video Title', url: null },
      { title: 'Video Title' }, // url undefined
      { title: 'Video Title', url: 'https://example.com/video' } // invalid domain
    ];

    testCases.forEach((videoData, index) => {
      const result = this.validator.validateSaveForm(videoData, 'watch-later');
      this.assertEqual(result, false, `Missing/invalid URL case ${index + 1} should fail`);
      this.assert(
        this.validator.validationErrors.has('url'),
        `URL error should be present for case ${index + 1}`,
        'URL validation error not found'
      );
    });
  }

  // Test 6: Required Field Validation - Missing Collection
  testMissingCollection() {
    console.log('\n📋 Test Group 6: Missing Collection');
    
    const validVideoData = {
      title: 'Video Title',
      url: 'https://youtube.com/watch?v=dQw4w9WgXcQ'
    };

    const testCases = ['', null, undefined, 'new'];

    testCases.forEach((collection, index) => {
      const result = this.validator.validateSaveForm(validVideoData, collection);
      this.assertEqual(result, false, `Missing/invalid collection case ${index + 1} should fail`);
      this.assert(
        this.validator.validationErrors.has('collection'),
        `Collection error should be present for case ${index + 1}`,
        'Collection validation error not found'
      );
    });
  }

  // Test 7: Multiple Validation Errors
  testMultipleErrors() {
    console.log('\n📋 Test Group 7: Multiple Validation Errors');
    
    const invalidData = {
      title: '',
      url: 'https://example.com/video'
    };
    const invalidCollection = '';

    const result = this.validator.validateSaveForm(invalidData, invalidCollection);
    this.assertEqual(result, false, 'Form with multiple errors should fail');
    this.assertEqual(
      this.validator.validationErrors.size,
      3,
      'Should have 3 validation errors (title, url, collection)'
    );
    this.assert(
      this.validator.validationErrors.has('title'),
      'Title error should be present'
    );
    this.assert(
      this.validator.validationErrors.has('url'),
      'URL error should be present'
    );
    this.assert(
      this.validator.validationErrors.has('collection'),
      'Collection error should be present'
    );
  }

  // Test 8: Edge Cases
  testEdgeCases() {
    console.log('\n📋 Test Group 8: Edge Cases');
    
    // Test with whitespace-only title
    let result = this.validator.validateSaveForm(
      { title: '   ', url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' },
      'watch-later'
    );
    this.assertEqual(result, false, 'Whitespace-only title should fail');

    // Test with very long valid title
    result = this.validator.validateSaveForm(
      { 
        title: 'A'.repeat(200), 
        url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' 
      },
      'watch-later'
    );
    this.assertEqual(result, true, 'Long valid title should pass');

    // Test with URL containing extra parameters
    result = this.validator.validateSaveForm(
      { 
        title: 'Video Title',
        url: 'https://youtube.com/watch?v=dQw4w9WgXcQ&t=123s&list=PLxxx'
      },
      'watch-later'
    );
    this.assertEqual(result, true, 'URL with extra parameters should pass');

    // Test with canonicalUrl instead of url
    result = this.validator.validateSaveForm(
      { 
        title: 'Video Title',
        canonicalUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ'
      },
      'watch-later'
    );
    this.assertEqual(result, true, 'canonicalUrl should work as fallback');
  }

  // Run all tests
  runAll() {
    console.log('🧪 Starting Save Form Validation Tests\n');
    console.log('=' .repeat(60));
    
    this.testValidYouTubeUrls();
    this.testInvalidYouTubeUrls();
    this.testValidFormData();
    this.testMissingTitle();
    this.testMissingUrl();
    this.testMissingCollection();
    this.testMultipleErrors();
    this.testEdgeCases();
    
    this.printSummary();
  }

  // Alias for compatibility with MasterTestRunner
  async runAllTests() {
    this.runAll();
    
    // Return results in expected format
    return {
      total: this.passedTests + this.failedTests,
      passed: this.passedTests,
      failed: this.failedTests,
      successRate: this.passedTests / (this.passedTests + this.failedTests),
      results: this.testResults
    };
  }

  printSummary() {
    console.log('\n' + '='.repeat(60));
    console.log('📊 Test Summary');
    console.log('='.repeat(60));
    console.log(`Total Tests: ${this.passedTests + this.failedTests}`);
    console.log(`✅ Passed: ${this.passedTests}`);
    console.log(`❌ Failed: ${this.failedTests}`);
    console.log(`Success Rate: ${((this.passedTests / (this.passedTests + this.failedTests)) * 100).toFixed(1)}%`);
    
    if (this.failedTests > 0) {
      console.log('\n⚠️  Failed Tests:');
      this.testResults
        .filter(r => !r.passed)
        .forEach(r => {
          console.log(`   • ${r.name}`);
          if (r.error) console.log(`     ${r.error}`);
        });
    }
    
    console.log('\n' + '='.repeat(60));
    
    if (this.failedTests === 0) {
      console.log('🎉 All tests passed!');
      return 0; // Exit code 0
    } else {
      console.log('❌ Some tests failed');
      return 1; // Exit code 1
    }
  }
}

// Run tests if executed directly (ES modules)
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new ValidationTestSuite();
  const exitCode = suite.runAll();
  process.exit(exitCode);
}

// Export for use in other test files (ES modules)
export { ValidationTestSuite, ValidationTester };
