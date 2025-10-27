/**
 * Unit Test: ValidationCheckpoints Utilities
 * 
 * Task: T040 - Unit tests for validation utilities
 * Phase: 6 (Performance & Polish)
 * 
 * Tests all checkpoint validation functions:
 * - validateCachedVideoId (Checkpoint 1)
 * - validateExtractedVideoId (Checkpoint 2)
 * - validateCacheAge
 * - validateCacheOptions
 * - validateCache (combined validation)
 */

import {
  validateCachedVideoId,
  validateExtractedVideoId,
  validateCacheAge,
  validateCacheOptions,
  validateCache
} from '../../services/ValidationCheckpoints.js';

class ValidationCheckpointsUnitTest {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '') {
    this.results.push({ testName, passed, message });
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  // ======================
  // validateCachedVideoId Tests (Checkpoint 1)
  // ======================

  async testValidateCachedVideoId_Match() {
    await this.runTest('validateCachedVideoId: Returns true when IDs match', async () => {
      const cache = { videoId: 'dQw4w9WgXcQ', metadata: {} };
      const currentVideoId = 'dQw4w9WgXcQ';
      
      const result = validateCachedVideoId(cache, currentVideoId);
      
      this.assert(result === true, 'Expected true for matching video IDs');
    });
  }

  async testValidateCachedVideoId_Mismatch() {
    await this.runTest('validateCachedVideoId: Returns false when IDs mismatch', async () => {
      const cache = { videoId: 'oldVideoID', metadata: {} };
      const currentVideoId = 'newVideoID';
      
      const result = validateCachedVideoId(cache, currentVideoId);
      
      this.assert(result === false, 'Expected false for mismatching video IDs');
    });
  }

  async testValidateCachedVideoId_NullCache() {
    await this.runTest('validateCachedVideoId: Returns false for null cache', async () => {
      const result = validateCachedVideoId(null, 'dQw4w9WgXcQ');
      
      this.assert(result === false, 'Expected false for null cache');
    });
  }

  async testValidateCachedVideoId_MissingVideoId() {
    await this.runTest('validateCachedVideoId: Returns false when cache missing videoId', async () => {
      const cache = { metadata: {} }; // No videoId field
      const currentVideoId = 'dQw4w9WgXcQ';
      
      const result = validateCachedVideoId(cache, currentVideoId);
      
      this.assert(result === false, 'Expected false for cache without videoId');
    });
  }

  async testValidateCachedVideoId_InvalidCurrentVideoId() {
    await this.runTest('validateCachedVideoId: Returns false for invalid currentVideoId', async () => {
      const cache = { videoId: 'dQw4w9WgXcQ', metadata: {} };
      
      const result1 = validateCachedVideoId(cache, null);
      const result2 = validateCachedVideoId(cache, '');
      const result3 = validateCachedVideoId(cache, 123); // Not a string
      
      this.assert(result1 === false, 'Expected false for null currentVideoId');
      this.assert(result2 === false, 'Expected false for empty currentVideoId');
      this.assert(result3 === false, 'Expected false for non-string currentVideoId');
    });
  }

  // ======================
  // validateExtractedVideoId Tests (Checkpoint 2)
  // ======================

  async testValidateExtractedVideoId_Match() {
    await this.runTest('validateExtractedVideoId: Returns true when IDs match', async () => {
      const extracted = { youtubeId: 'dQw4w9WgXcQ', title: 'Test Video' };
      const expectedVideoId = 'dQw4w9WgXcQ';
      
      const result = validateExtractedVideoId(extracted, expectedVideoId);
      
      this.assert(result === true, 'Expected true for matching video IDs');
    });
  }

  async testValidateExtractedVideoId_Mismatch() {
    await this.runTest('validateExtractedVideoId: Returns false when IDs mismatch', async () => {
      const extracted = { youtubeId: 'oldVideoID', title: 'Old Video' };
      const expectedVideoId = 'newVideoID';
      
      const result = validateExtractedVideoId(extracted, expectedVideoId);
      
      this.assert(result === false, 'Expected false for mismatching video IDs');
    });
  }

  async testValidateExtractedVideoId_NullExtracted() {
    await this.runTest('validateExtractedVideoId: Returns false for null extracted', async () => {
      const result = validateExtractedVideoId(null, 'dQw4w9WgXcQ');
      
      this.assert(result === false, 'Expected false for null extracted metadata');
    });
  }

  async testValidateExtractedVideoId_MissingYoutubeId() {
    await this.runTest('validateExtractedVideoId: Returns false when missing youtubeId', async () => {
      const extracted = { title: 'Test Video' }; // No youtubeId field
      const expectedVideoId = 'dQw4w9WgXcQ';
      
      const result = validateExtractedVideoId(extracted, expectedVideoId);
      
      this.assert(result === false, 'Expected false for extracted metadata without youtubeId');
    });
  }

  async testValidateExtractedVideoId_InvalidExpectedVideoId() {
    await this.runTest('validateExtractedVideoId: Returns false for invalid expectedVideoId', async () => {
      const extracted = { youtubeId: 'dQw4w9WgXcQ', title: 'Test' };
      
      const result1 = validateExtractedVideoId(extracted, null);
      const result2 = validateExtractedVideoId(extracted, '');
      const result3 = validateExtractedVideoId(extracted, undefined);
      
      this.assert(result1 === false, 'Expected false for null expectedVideoId');
      this.assert(result2 === false, 'Expected false for empty expectedVideoId');
      this.assert(result3 === false, 'Expected false for undefined expectedVideoId');
    });
  }

  // ======================
  // validateCacheAge Tests
  // ======================

  async testValidateCacheAge_Fresh() {
    await this.runTest('validateCacheAge: Returns true for fresh cache', async () => {
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: Date.now() - 60000 // 1 minute old
      };
      
      const result = validateCacheAge(cache, 5 * 60 * 1000); // 5 minute max age
      
      this.assert(result === true, 'Expected true for fresh cache (1 minute < 5 minute limit)');
    });
  }

  async testValidateCacheAge_Stale() {
    await this.runTest('validateCacheAge: Returns false for stale cache', async () => {
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: Date.now() - (6 * 60 * 1000) // 6 minutes old
      };
      
      const result = validateCacheAge(cache, 5 * 60 * 1000); // 5 minute max age
      
      this.assert(result === false, 'Expected false for stale cache (6 minutes > 5 minute limit)');
    });
  }

  async testValidateCacheAge_ExactLimit() {
    await this.runTest('validateCacheAge: Returns true at exact age limit', async () => {
      const maxAgeMs = 5 * 60 * 1000;
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: Date.now() - maxAgeMs
      };
      
      const result = validateCacheAge(cache, maxAgeMs);
      
      this.assert(result === true, 'Expected true for cache at exact age limit');
    });
  }

  async testValidateCacheAge_MissingTimestamp() {
    await this.runTest('validateCacheAge: Returns false for missing timestamp', async () => {
      const cache = { videoId: 'dQw4w9WgXcQ' }; // No timestamp
      
      const result = validateCacheAge(cache);
      
      this.assert(result === false, 'Expected false for cache without timestamp');
    });
  }

  async testValidateCacheAge_InvalidTimestamp() {
    await this.runTest('validateCacheAge: Returns false for invalid timestamp', async () => {
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: 'not-a-number'
      };
      
      const result = validateCacheAge(cache);
      
      this.assert(result === false, 'Expected false for non-numeric timestamp');
    });
  }

  async testValidateCacheAge_NullCache() {
    await this.runTest('validateCacheAge: Returns false for null cache', async () => {
      const result = validateCacheAge(null);
      
      this.assert(result === false, 'Expected false for null cache');
    });
  }

  // ======================
  // validateCacheOptions Tests
  // ======================

  async testValidateCacheOptions_Match() {
    await this.runTest('validateCacheOptions: Returns true when options match', async () => {
      const cache = {
        extractionOptions: {
          includeTranscript: true,
          includeChapters: false
        }
      };
      
      const requestedOptions = {
        includeTranscript: true,
        includeChapters: false
      };
      
      const result = validateCacheOptions(cache, requestedOptions);
      
      this.assert(result === true, 'Expected true for matching options');
    });
  }

  async testValidateCacheOptions_Mismatch() {
    await this.runTest('validateCacheOptions: Returns false when options mismatch', async () => {
      const cache = {
        extractionOptions: {
          includeTranscript: true,
          includeChapters: false
        }
      };
      
      const requestedOptions = {
        includeTranscript: false, // Mismatch
        includeChapters: false
      };
      
      const result = validateCacheOptions(cache, requestedOptions);
      
      this.assert(result === false, 'Expected false for mismatching transcript option');
    });
  }

  async testValidateCacheOptions_DefaultOptions() {
    await this.runTest('validateCacheOptions: Uses defaults for missing requested options', async () => {
      const cache = {
        extractionOptions: {
          includeTranscript: false,
          includeChapters: false
        }
      };
      
      // No requested options provided (should default to false/false)
      const result = validateCacheOptions(cache, {});
      
      this.assert(result === true, 'Expected true when using default options (all false)');
    });
  }

  async testValidateCacheOptions_MissingExtractionOptions() {
    await this.runTest('validateCacheOptions: Returns false for missing extractionOptions', async () => {
      const cache = { videoId: 'dQw4w9WgXcQ' }; // No extractionOptions
      const requestedOptions = { includeTranscript: true };
      
      const result = validateCacheOptions(cache, requestedOptions);
      
      this.assert(result === false, 'Expected false for cache without extractionOptions');
    });
  }

  async testValidateCacheOptions_NullCache() {
    await this.runTest('validateCacheOptions: Returns false for null cache', async () => {
      const result = validateCacheOptions(null, {});
      
      this.assert(result === false, 'Expected false for null cache');
    });
  }

  // ======================
  // validateCache Tests (Combined Validation)
  // ======================

  async testValidateCache_AllValid() {
    await this.runTest('validateCache: Returns true when all validations pass', async () => {
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: Date.now() - 60000, // 1 minute old
        extractionOptions: {
          includeTranscript: true,
          includeChapters: false
        }
      };
      
      const currentVideoId = 'dQw4w9WgXcQ';
      const requestedOptions = {
        includeTranscript: true,
        includeChapters: false
      };
      
      const result = validateCache(cache, currentVideoId, requestedOptions);
      
      this.assert(result === true, 'Expected true when all validations pass');
    });
  }

  async testValidateCache_VideoIdMismatch() {
    await this.runTest('validateCache: Returns false when video ID mismatches', async () => {
      const cache = {
        videoId: 'oldVideoID',
        timestamp: Date.now() - 60000,
        extractionOptions: {
          includeTranscript: true,
          includeChapters: false
        }
      };
      
      const currentVideoId = 'newVideoID';
      const requestedOptions = {
        includeTranscript: true,
        includeChapters: false
      };
      
      const result = validateCache(cache, currentVideoId, requestedOptions);
      
      this.assert(result === false, 'Expected false for video ID mismatch');
    });
  }

  async testValidateCache_StaleAge() {
    await this.runTest('validateCache: Returns false when cache is stale', async () => {
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: Date.now() - (6 * 60 * 1000), // 6 minutes old (stale)
        extractionOptions: {
          includeTranscript: true,
          includeChapters: false
        }
      };
      
      const currentVideoId = 'dQw4w9WgXcQ';
      const requestedOptions = {
        includeTranscript: true,
        includeChapters: false
      };
      
      const result = validateCache(cache, currentVideoId, requestedOptions);
      
      this.assert(result === false, 'Expected false for stale cache');
    });
  }

  async testValidateCache_OptionsMismatch() {
    await this.runTest('validateCache: Returns false when options mismatch', async () => {
      const cache = {
        videoId: 'dQw4w9WgXcQ',
        timestamp: Date.now() - 60000,
        extractionOptions: {
          includeTranscript: false,
          includeChapters: false
        }
      };
      
      const currentVideoId = 'dQw4w9WgXcQ';
      const requestedOptions = {
        includeTranscript: true, // Mismatch
        includeChapters: false
      };
      
      const result = validateCache(cache, currentVideoId, requestedOptions);
      
      this.assert(result === false, 'Expected false for options mismatch');
    });
  }

  async testValidateCache_NullCache() {
    await this.runTest('validateCache: Returns false for null cache', async () => {
      const result = validateCache(null, 'dQw4w9WgXcQ', {});
      
      this.assert(result === false, 'Expected false for null cache');
    });
  }

  // ======================
  // Edge Cases
  // ======================

  async testEdgeCase_EmptyStringVideoId() {
    await this.runTest('Edge case: Empty string video IDs', async () => {
      const cache = { videoId: '', metadata: {} };
      const result1 = validateCachedVideoId(cache, '');
      
      // Empty strings should match but still be invalid
      this.assert(result1 === false, 'Expected false for empty current video ID');
      
      const extracted = { youtubeId: '', title: 'Test' };
      const result2 = validateExtractedVideoId(extracted, '');
      
      this.assert(result2 === false, 'Expected false for empty expected video ID');
    });
  }

  async testEdgeCase_MalformedVideoId() {
    await this.runTest('Edge case: Malformed video IDs (special characters)', async () => {
      // Video IDs should be alphanumeric + underscore/hyphen, 11 chars
      // These are malformed but should still be compared correctly
      const cache = { videoId: 'bad@video#id', metadata: {} };
      const result = validateCachedVideoId(cache, 'bad@video#id');
      
      // Should match (validation doesn't enforce format, just compares)
      this.assert(result === true, 'Expected true for matching malformed IDs (comparison only)');
    });
  }

  async testEdgeCase_NonObjectCache() {
    await this.runTest('Edge case: Non-object cache types', async () => {
      const result1 = validateCachedVideoId('not-an-object', 'dQw4w9WgXcQ');
      const result2 = validateCacheAge(123);
      const result3 = validateCacheOptions([]);
      
      this.assert(result1 === false, 'Expected false for string cache');
      this.assert(result2 === false, 'Expected false for numeric cache');
      this.assert(result3 === false, 'Expected false for array cache');
    });
  }

  // ======================
  // Test Runner
  // ======================

  async runAllTests() {
    console.log('\n🧪 ValidationCheckpoints Unit Tests');
    console.log('='.repeat(70));
    console.log('📋 Testing all validation utility functions\n');

    // validateCachedVideoId tests
    await this.testValidateCachedVideoId_Match();
    await this.testValidateCachedVideoId_Mismatch();
    await this.testValidateCachedVideoId_NullCache();
    await this.testValidateCachedVideoId_MissingVideoId();
    await this.testValidateCachedVideoId_InvalidCurrentVideoId();

    // validateExtractedVideoId tests
    await this.testValidateExtractedVideoId_Match();
    await this.testValidateExtractedVideoId_Mismatch();
    await this.testValidateExtractedVideoId_NullExtracted();
    await this.testValidateExtractedVideoId_MissingYoutubeId();
    await this.testValidateExtractedVideoId_InvalidExpectedVideoId();

    // validateCacheAge tests
    await this.testValidateCacheAge_Fresh();
    await this.testValidateCacheAge_Stale();
    await this.testValidateCacheAge_ExactLimit();
    await this.testValidateCacheAge_MissingTimestamp();
    await this.testValidateCacheAge_InvalidTimestamp();
    await this.testValidateCacheAge_NullCache();

    // validateCacheOptions tests
    await this.testValidateCacheOptions_Match();
    await this.testValidateCacheOptions_Mismatch();
    await this.testValidateCacheOptions_DefaultOptions();
    await this.testValidateCacheOptions_MissingExtractionOptions();
    await this.testValidateCacheOptions_NullCache();

    // validateCache tests
    await this.testValidateCache_AllValid();
    await this.testValidateCache_VideoIdMismatch();
    await this.testValidateCache_StaleAge();
    await this.testValidateCache_OptionsMismatch();
    await this.testValidateCache_NullCache();

    // Edge cases
    await this.testEdgeCase_EmptyStringVideoId();
    await this.testEdgeCase_MalformedVideoId();
    await this.testEdgeCase_NonObjectCache();

    this.printSummary();
    return this.getResults();
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 Test Summary');
    console.log('='.repeat(70));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`📈 Coverage: All ValidationCheckpoints.js functions tested`);
    console.log('='.repeat(70) + '\n');
  }

  getResults() {
    return {
      category: 'ValidationCheckpoints Unit Tests',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export default ValidationCheckpointsUnitTest;

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  new ValidationCheckpointsUnitTest().runAllTests().catch(console.error);
}
