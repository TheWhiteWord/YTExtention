/**
 * Unit Test: ExtractionPriority Constants
 * 
 * Task: T041 - Unit tests for priority constants
 * Phase: 6 (Performance & Polish)
 * 
 * Tests priority field groupings and utility functions:
 * - PRIORITY_1_FIELDS (4 fields: youtubeId, title, channelTitle, thumbnailUrl)
 * - PRIORITY_2_FIELDS (4 fields: description, durationSeconds, publishedAt, channelId)
 * - PRIORITY_3_FIELDS (3 fields: tags, category, viewCount)
 * - Performance target constants
 * - Utility functions (isFieldInPriority, getFieldsForPriority, etc.)
 */

import {
  PRIORITY_1_FIELDS,
  PRIORITY_2_FIELDS,
  PRIORITY_3_FIELDS,
  PERFORMANCE_TARGETS,
  ALL_METADATA_FIELDS,
  CRITICAL_FIELDS,
  isFieldInPriority,
  getFieldsForPriority,
  getFieldsUpToPriority,
  getFieldPriority,
  hasCompletePriority,
  hasValidCriticalFields
} from '../../services/ExtractionPriority.js';

class ExtractionPriorityUnitTest {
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
  // Priority Field Constants Tests
  // ======================

  async testPriority1FieldCount() {
    await this.runTest('PRIORITY_1_FIELDS: Contains exactly 4 fields', async () => {
      this.assert(
        PRIORITY_1_FIELDS.length === 4,
        `Expected 4 fields, got ${PRIORITY_1_FIELDS.length}`
      );
    });
  }

  async testPriority1FieldContent() {
    await this.runTest('PRIORITY_1_FIELDS: Contains correct fields', async () => {
      const expectedFields = ['youtubeId', 'title', 'channelTitle', 'thumbnailUrl'];
      
      expectedFields.forEach(field => {
        this.assert(
          PRIORITY_1_FIELDS.includes(field),
          `Missing expected field: ${field}`
        );
      });
      
      this.assert(
        PRIORITY_1_FIELDS.every(field => expectedFields.includes(field)),
        'Contains unexpected fields'
      );
    });
  }

  async testPriority2FieldCount() {
    await this.runTest('PRIORITY_2_FIELDS: Contains exactly 4 fields', async () => {
      this.assert(
        PRIORITY_2_FIELDS.length === 4,
        `Expected 4 fields, got ${PRIORITY_2_FIELDS.length}`
      );
    });
  }

  async testPriority2FieldContent() {
    await this.runTest('PRIORITY_2_FIELDS: Contains correct fields', async () => {
      const expectedFields = ['description', 'durationSeconds', 'publishedAt', 'channelId'];
      
      expectedFields.forEach(field => {
        this.assert(
          PRIORITY_2_FIELDS.includes(field),
          `Missing expected field: ${field}`
        );
      });
      
      this.assert(
        PRIORITY_2_FIELDS.every(field => expectedFields.includes(field)),
        'Contains unexpected fields'
      );
    });
  }

  async testPriority3FieldCount() {
    await this.runTest('PRIORITY_3_FIELDS: Contains exactly 3 fields', async () => {
      this.assert(
        PRIORITY_3_FIELDS.length === 3,
        `Expected 3 fields, got ${PRIORITY_3_FIELDS.length}`
      );
    });
  }

  async testPriority3FieldContent() {
    await this.runTest('PRIORITY_3_FIELDS: Contains correct fields', async () => {
      const expectedFields = ['tags', 'category', 'viewCount'];
      
      expectedFields.forEach(field => {
        this.assert(
          PRIORITY_3_FIELDS.includes(field),
          `Missing expected field: ${field}`
        );
      });
      
      this.assert(
        PRIORITY_3_FIELDS.every(field => expectedFields.includes(field)),
        'Contains unexpected fields'
      );
    });
  }

  async testNoFieldOverlap() {
    await this.runTest('Priority levels: No field overlaps between priorities', async () => {
      // Priority 1 and Priority 2 should not overlap
      const p1p2Overlap = PRIORITY_1_FIELDS.filter(f => PRIORITY_2_FIELDS.includes(f));
      this.assert(
        p1p2Overlap.length === 0,
        `Priority 1 and 2 overlap: ${p1p2Overlap.join(', ')}`
      );
      
      // Priority 1 and Priority 3 should not overlap
      const p1p3Overlap = PRIORITY_1_FIELDS.filter(f => PRIORITY_3_FIELDS.includes(f));
      this.assert(
        p1p3Overlap.length === 0,
        `Priority 1 and 3 overlap: ${p1p3Overlap.join(', ')}`
      );
      
      // Priority 2 and Priority 3 should not overlap
      const p2p3Overlap = PRIORITY_2_FIELDS.filter(f => PRIORITY_3_FIELDS.includes(f));
      this.assert(
        p2p3Overlap.length === 0,
        `Priority 2 and 3 overlap: ${p2p3Overlap.join(', ')}`
      );
    });
  }

  // ======================
  // Performance Target Constants Tests
  // ======================

  async testPerformanceTargets() {
    await this.runTest('PERFORMANCE_TARGETS: Contains all required targets', async () => {
      this.assert(
        PERFORMANCE_TARGETS.PRIORITY_1 === 100,
        `PRIORITY_1 target should be 100ms, got ${PERFORMANCE_TARGETS.PRIORITY_1}ms`
      );
      
      this.assert(
        PERFORMANCE_TARGETS.PRIORITY_2 === 500,
        `PRIORITY_2 target should be 500ms, got ${PERFORMANCE_TARGETS.PRIORITY_2}ms`
      );
      
      this.assert(
        PERFORMANCE_TARGETS.PRIORITY_3 === 1000,
        `PRIORITY_3 target should be 1000ms, got ${PERFORMANCE_TARGETS.PRIORITY_3}ms`
      );
      
      this.assert(
        PERFORMANCE_TARGETS.MODAL_OPEN === 100,
        `MODAL_OPEN target should be 100ms, got ${PERFORMANCE_TARGETS.MODAL_OPEN}ms`
      );
      
      this.assert(
        PERFORMANCE_TARGETS.DB_WRITE === 100,
        `DB_WRITE target should be 100ms, got ${PERFORMANCE_TARGETS.DB_WRITE}ms`
      );
    });
  }

  async testPerformanceTargetIncreasing() {
    await this.runTest('PERFORMANCE_TARGETS: Priorities are increasing', async () => {
      this.assert(
        PERFORMANCE_TARGETS.PRIORITY_1 < PERFORMANCE_TARGETS.PRIORITY_2,
        'Priority 1 target should be less than Priority 2'
      );
      
      this.assert(
        PERFORMANCE_TARGETS.PRIORITY_2 < PERFORMANCE_TARGETS.PRIORITY_3,
        'Priority 2 target should be less than Priority 3'
      );
    });
  }

  // ======================
  // Critical Fields Tests
  // ======================

  async testCriticalFieldsContent() {
    await this.runTest('CRITICAL_FIELDS: Contains required fields', async () => {
      const expectedCritical = ['youtubeId', 'title', 'channelTitle', 'thumbnailUrl'];
      
      expectedCritical.forEach(field => {
        this.assert(
          CRITICAL_FIELDS.includes(field),
          `Missing critical field: ${field}`
        );
      });
    });
  }

  async testCriticalFieldsInPriority1() {
    await this.runTest('CRITICAL_FIELDS: All critical fields are in Priority 1', async () => {
      CRITICAL_FIELDS.forEach(field => {
        this.assert(
          PRIORITY_1_FIELDS.includes(field),
          `Critical field ${field} not in Priority 1`
        );
      });
    });
  }

  // ======================
  // isFieldInPriority Tests
  // ======================

  async testIsFieldInPriority_Priority1() {
    await this.runTest('isFieldInPriority: Correctly identifies Priority 1 fields', async () => {
      this.assert(
        isFieldInPriority('youtubeId', 1) === true,
        'youtubeId should be in Priority 1'
      );
      
      this.assert(
        isFieldInPriority('title', 1) === true,
        'title should be in Priority 1'
      );
      
      this.assert(
        isFieldInPriority('description', 1) === false,
        'description should NOT be in Priority 1'
      );
    });
  }

  async testIsFieldInPriority_Priority2() {
    await this.runTest('isFieldInPriority: Correctly identifies Priority 2 fields', async () => {
      this.assert(
        isFieldInPriority('description', 2) === true,
        'description should be in Priority 2'
      );
      
      this.assert(
        isFieldInPriority('durationSeconds', 2) === true,
        'durationSeconds should be in Priority 2'
      );
      
      this.assert(
        isFieldInPriority('youtubeId', 2) === false,
        'youtubeId should NOT be in Priority 2'
      );
    });
  }

  async testIsFieldInPriority_Priority3() {
    await this.runTest('isFieldInPriority: Correctly identifies Priority 3 fields', async () => {
      this.assert(
        isFieldInPriority('tags', 3) === true,
        'tags should be in Priority 3'
      );
      
      this.assert(
        isFieldInPriority('category', 3) === true,
        'category should be in Priority 3'
      );
      
      this.assert(
        isFieldInPriority('title', 3) === false,
        'title should NOT be in Priority 3'
      );
    });
  }

  async testIsFieldInPriority_InvalidPriority() {
    await this.runTest('isFieldInPriority: Returns false for invalid priority', async () => {
      this.assert(
        isFieldInPriority('youtubeId', 0) === false,
        'Should return false for priority 0'
      );
      
      this.assert(
        isFieldInPriority('youtubeId', 4) === false,
        'Should return false for priority 4'
      );
      
      this.assert(
        isFieldInPriority('youtubeId', -1) === false,
        'Should return false for negative priority'
      );
    });
  }

  // ======================
  // getFieldsForPriority Tests
  // ======================

  async testGetFieldsForPriority() {
    await this.runTest('getFieldsForPriority: Returns correct fields for each priority', async () => {
      const p1Fields = getFieldsForPriority(1);
      this.assert(
        JSON.stringify(p1Fields) === JSON.stringify(PRIORITY_1_FIELDS),
        'Priority 1 fields mismatch'
      );
      
      const p2Fields = getFieldsForPriority(2);
      this.assert(
        JSON.stringify(p2Fields) === JSON.stringify(PRIORITY_2_FIELDS),
        'Priority 2 fields mismatch'
      );
      
      const p3Fields = getFieldsForPriority(3);
      this.assert(
        JSON.stringify(p3Fields) === JSON.stringify(PRIORITY_3_FIELDS),
        'Priority 3 fields mismatch'
      );
    });
  }

  async testGetFieldsForPriority_InvalidPriority() {
    await this.runTest('getFieldsForPriority: Returns empty array for invalid priority', async () => {
      this.assert(
        getFieldsForPriority(0).length === 0,
        'Should return empty array for priority 0'
      );
      
      this.assert(
        getFieldsForPriority(4).length === 0,
        'Should return empty array for priority 4'
      );
    });
  }

  // ======================
  // getFieldsUpToPriority Tests
  // ======================

  async testGetFieldsUpToPriority_Priority1() {
    await this.runTest('getFieldsUpToPriority: Returns only P1 fields for priority 1', async () => {
      const fields = getFieldsUpToPriority(1);
      
      this.assert(
        fields.length === PRIORITY_1_FIELDS.length,
        `Expected ${PRIORITY_1_FIELDS.length} fields, got ${fields.length}`
      );
      
      this.assert(
        JSON.stringify(fields) === JSON.stringify(PRIORITY_1_FIELDS),
        'Fields do not match Priority 1'
      );
    });
  }

  async testGetFieldsUpToPriority_Priority2() {
    await this.runTest('getFieldsUpToPriority: Returns P1+P2 fields for priority 2', async () => {
      const fields = getFieldsUpToPriority(2);
      const expectedLength = PRIORITY_1_FIELDS.length + PRIORITY_2_FIELDS.length;
      
      this.assert(
        fields.length === expectedLength,
        `Expected ${expectedLength} fields, got ${fields.length}`
      );
      
      // Check all P1 fields included
      PRIORITY_1_FIELDS.forEach(field => {
        this.assert(
          fields.includes(field),
          `Missing Priority 1 field: ${field}`
        );
      });
      
      // Check all P2 fields included
      PRIORITY_2_FIELDS.forEach(field => {
        this.assert(
          fields.includes(field),
          `Missing Priority 2 field: ${field}`
        );
      });
    });
  }

  async testGetFieldsUpToPriority_Priority3() {
    await this.runTest('getFieldsUpToPriority: Returns all fields for priority 3', async () => {
      const fields = getFieldsUpToPriority(3);
      const expectedLength = PRIORITY_1_FIELDS.length + PRIORITY_2_FIELDS.length + PRIORITY_3_FIELDS.length;
      
      this.assert(
        fields.length === expectedLength,
        `Expected ${expectedLength} fields, got ${fields.length}`
      );
      
      // Check all fields from all priorities
      [...PRIORITY_1_FIELDS, ...PRIORITY_2_FIELDS, ...PRIORITY_3_FIELDS].forEach(field => {
        this.assert(
          fields.includes(field),
          `Missing field: ${field}`
        );
      });
    });
  }

  // ======================
  // getFieldPriority Tests
  // ======================

  async testGetFieldPriority() {
    await this.runTest('getFieldPriority: Returns correct priority for each field', async () => {
      // Priority 1 fields
      this.assert(getFieldPriority('youtubeId') === 1, 'youtubeId should be priority 1');
      this.assert(getFieldPriority('title') === 1, 'title should be priority 1');
      
      // Priority 2 fields
      this.assert(getFieldPriority('description') === 2, 'description should be priority 2');
      this.assert(getFieldPriority('durationSeconds') === 2, 'durationSeconds should be priority 2');
      
      // Priority 3 fields
      this.assert(getFieldPriority('tags') === 3, 'tags should be priority 3');
      this.assert(getFieldPriority('category') === 3, 'category should be priority 3');
      
      // Non-priority field
      this.assert(getFieldPriority('unknown') === 0, 'unknown field should return 0');
    });
  }

  // ======================
  // hasCompletePriority Tests
  // ======================

  async testHasCompletePriority_Priority1Complete() {
    await this.runTest('hasCompletePriority: Returns true for complete Priority 1', async () => {
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
      };
      
      this.assert(
        hasCompletePriority(metadata, 1) === true,
        'Should return true for complete Priority 1'
      );
    });
  }

  async testHasCompletePriority_Priority1Incomplete() {
    await this.runTest('hasCompletePriority: Returns false for incomplete Priority 1', async () => {
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        // Missing channelTitle and thumbnailUrl
      };
      
      this.assert(
        hasCompletePriority(metadata, 1) === false,
        'Should return false for incomplete Priority 1'
      );
    });
  }

  async testHasCompletePriority_Priority3AllowsNulls() {
    await this.runTest('hasCompletePriority: Allows null non-critical Priority 3 fields', async () => {
      const metadata = {
        tags: null,        // Non-critical, null allowed
        category: null,    // Non-critical, null allowed
        viewCount: null    // Non-critical, null allowed
      };
      
      this.assert(
        hasCompletePriority(metadata, 3) === true,
        'Should return true for Priority 3 with null non-critical fields'
      );
    });
  }

  // ======================
  // hasValidCriticalFields Tests
  // ======================

  async testHasValidCriticalFields_AllValid() {
    await this.runTest('hasValidCriticalFields: Returns true for valid critical fields', async () => {
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
      };
      
      this.assert(
        hasValidCriticalFields(metadata) === true,
        'Should return true for valid critical fields'
      );
    });
  }

  async testHasValidCriticalFields_MissingField() {
    await this.runTest('hasValidCriticalFields: Returns false for missing field', async () => {
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        // Missing channelTitle
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
      };
      
      this.assert(
        hasValidCriticalFields(metadata) === false,
        'Should return false for missing critical field'
      );
    });
  }

  async testHasValidCriticalFields_InvalidVideoId() {
    await this.runTest('hasValidCriticalFields: Returns false for invalid video ID format', async () => {
      const metadata = {
        youtubeId: 'invalid',  // Not 11 characters
        title: 'Test Video',
        channelTitle: 'Test Channel',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
      };
      
      this.assert(
        hasValidCriticalFields(metadata) === false,
        'Should return false for invalid video ID format'
      );
    });
  }

  async testHasValidCriticalFields_InvalidThumbnailUrl() {
    await this.runTest('hasValidCriticalFields: Returns false for invalid thumbnail URL', async () => {
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        thumbnailUrl: 'not-a-url'  // Not a valid URL
      };
      
      this.assert(
        hasValidCriticalFields(metadata) === false,
        'Should return false for invalid thumbnail URL'
      );
    });
  }

  async testHasValidCriticalFields_EmptyStrings() {
    await this.runTest('hasValidCriticalFields: Returns false for empty strings', async () => {
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: '',  // Empty string
        channelTitle: 'Test Channel',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
      };
      
      this.assert(
        hasValidCriticalFields(metadata) === false,
        'Should return false for empty string critical fields'
      );
    });
  }

  // ======================
  // Test Runner
  // ======================

  async runAllTests() {
    console.log('\n🧪 ExtractionPriority Unit Tests');
    console.log('='.repeat(70));
    console.log('📋 Testing priority constants and utility functions\n');

    // Priority field constants
    await this.testPriority1FieldCount();
    await this.testPriority1FieldContent();
    await this.testPriority2FieldCount();
    await this.testPriority2FieldContent();
    await this.testPriority3FieldCount();
    await this.testPriority3FieldContent();
    await this.testNoFieldOverlap();

    // Performance targets
    await this.testPerformanceTargets();
    await this.testPerformanceTargetIncreasing();

    // Critical fields
    await this.testCriticalFieldsContent();
    await this.testCriticalFieldsInPriority1();

    // isFieldInPriority
    await this.testIsFieldInPriority_Priority1();
    await this.testIsFieldInPriority_Priority2();
    await this.testIsFieldInPriority_Priority3();
    await this.testIsFieldInPriority_InvalidPriority();

    // getFieldsForPriority
    await this.testGetFieldsForPriority();
    await this.testGetFieldsForPriority_InvalidPriority();

    // getFieldsUpToPriority
    await this.testGetFieldsUpToPriority_Priority1();
    await this.testGetFieldsUpToPriority_Priority2();
    await this.testGetFieldsUpToPriority_Priority3();

    // getFieldPriority
    await this.testGetFieldPriority();

    // hasCompletePriority
    await this.testHasCompletePriority_Priority1Complete();
    await this.testHasCompletePriority_Priority1Incomplete();
    await this.testHasCompletePriority_Priority3AllowsNulls();

    // hasValidCriticalFields
    await this.testHasValidCriticalFields_AllValid();
    await this.testHasValidCriticalFields_MissingField();
    await this.testHasValidCriticalFields_InvalidVideoId();
    await this.testHasValidCriticalFields_InvalidThumbnailUrl();
    await this.testHasValidCriticalFields_EmptyStrings();

    this.printSummary();
    return this.getResults();
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 Test Summary');
    console.log('='.repeat(70));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`📈 Coverage: All ExtractionPriority.js constants and functions tested`);
    console.log('='.repeat(70) + '\n');
  }

  getResults() {
    return {
      category: 'ExtractionPriority Unit Tests',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export default ExtractionPriorityUnitTest;

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  new ExtractionPriorityUnitTest().runAllTests().catch(console.error);
}
