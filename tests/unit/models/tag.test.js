// tag.test.js - Unit tests for Tag entity
// Tests validation, deduplication logic, and entity operations

import { Tag } from '../../../models/Tag.js';

class TagTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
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
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);
    
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  // Assertion helpers
  assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(message || `Expected ${expected}, got ${actual}`);
    }
  }

  assertArrayEqual(actual, expected, message) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(message || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }

  assertThrows(fn, expectedError, message) {
    let thrown = false;
    try {
      fn();
    } catch (error) {
      thrown = true;
      if (expectedError && !error.message.includes(expectedError)) {
        throw new Error(`Expected error containing "${expectedError}", got "${error.message}"`);
      }
    }
    if (!thrown) {
      throw new Error(message || 'Expected function to throw an error');
    }
  }

  // Test: Create valid tag with all fields
  async testCreateTagWithAllFields() {
    const tag = Tag.create({
      name: 'JavaScript',
      relatedTags: ['TypeScript', 'Node.js', 'React'],
      synonyms: ['JS', 'ECMAScript'],
      createdBy: 'user'
    });

    this.assert(tag.tagId, 'Tag should have an ID');
    this.assertEqual(tag.name, 'JavaScript', 'Name should match');
    this.assertEqual(tag.normalizedName, 'javascript', 'Normalized name should be lowercase');
    this.assertArrayEqual(tag.relatedTags, ['TypeScript', 'Node.js', 'React'], 'Related tags should match');
    this.assertArrayEqual(tag.synonyms, ['JS', 'ECMAScript'], 'Synonyms should match');
    this.assertEqual(tag.usageCount, 0, 'Usage count should default to 0');
    this.assertEqual(tag.createdBy, 'user', 'CreatedBy should match');
    this.assert(tag.createdAt, 'CreatedAt should be set');
    this.assertEqual(tag.lastUsed, null, 'LastUsed should default to null');
  }

  // Test: Create tag with minimal fields
  async testCreateTagMinimalFields() {
    const tag = Tag.create({
      name: 'Python'
    });

    this.assert(tag.tagId, 'Tag should have an ID');
    this.assertEqual(tag.name, 'Python', 'Name should match');
    this.assertEqual(tag.normalizedName, 'python', 'Normalized name should be lowercase');
    this.assertArrayEqual(tag.relatedTags, [], 'Related tags should default to empty array');
    this.assertArrayEqual(tag.synonyms, [], 'Synonyms should default to empty array');
    this.assertEqual(tag.usageCount, 0, 'Usage count should default to 0');
    this.assertEqual(tag.createdBy, 'user', 'CreatedBy should default to user');
  }

  // Test: Name validation - required
  async testNameRequired() {
    this.assertThrows(() => {
      Tag.create({});
    }, 'Tag name is required', 'Should throw when name is missing');

    this.assertThrows(() => {
      Tag.create({ name: null });
    }, 'Tag name is required', 'Should throw when name is null');
  }

  // Test: Name validation - must be string
  async testNameMustBeString() {
    this.assertThrows(() => {
      Tag.create({ name: 123 });
    }, 'Tag name must be a string', 'Should throw when name is number');

    this.assertThrows(() => {
      Tag.create({ name: [] });
    }, 'Tag name must be a string', 'Should throw when name is array');
  }

  // Test: Name validation - length constraints
  async testNameLengthConstraints() {
    // Empty name
    this.assertThrows(() => {
      Tag.create({ name: '' });
    }, 'cannot be empty', 'Should throw when name is empty');

    this.assertThrows(() => {
      Tag.create({ name: '   ' });
    }, 'cannot be empty', 'Should throw when name is only whitespace');

    // Too long
    this.assertThrows(() => {
      Tag.create({ name: 'a'.repeat(51) });
    }, 'cannot exceed 50 characters', 'Should throw when name exceeds 50 chars');

    // Valid lengths
    const shortTag = Tag.create({ name: 'A' });
    this.assertEqual(shortTag.name, 'A', '1 char name should be valid');

    const maxTag = Tag.create({ name: 'a'.repeat(50) });
    this.assertEqual(maxTag.name.length, 50, '50 char name should be valid');
  }

  // Test: Name normalization with whitespace
  async testNameNormalizationWhitespace() {
    const tag = Tag.create({ name: '  JavaScript  ' });
    this.assertEqual(tag.name, 'JavaScript', 'Name should be trimmed');
    this.assertEqual(tag.normalizedName, 'javascript', 'Normalized name should be lowercase and trimmed');
  }

  // Test: Related tags validation
  async testRelatedTagsValidation() {
    // Must be array
    this.assertThrows(() => {
      Tag.create({ name: 'Test', relatedTags: 'not-array' });
    }, 'relatedTags must be an array', 'Should throw when relatedTags is not array');

    // Max 10 related tags
    this.assertThrows(() => {
      Tag.create({ 
        name: 'Test',
        relatedTags: Array(11).fill('related')
      });
    }, 'cannot have more than 10 related tags', 'Should throw with more than 10 related tags');

    // Filters out invalid entries
    const tag = Tag.create({
      name: 'Test',
      relatedTags: ['Valid1', '', null, 123, 'Valid2', 'a'.repeat(51)]
    });
    this.assertArrayEqual(tag.relatedTags, ['Valid1', 'Valid2'], 'Should filter out invalid related tags');
  }

  // Test: Synonyms validation
  async testSynonymsValidation() {
    // Must be array
    this.assertThrows(() => {
      Tag.create({ name: 'Test', synonyms: 'not-array' });
    }, 'synonyms must be an array', 'Should throw when synonyms is not array');

    // Max 5 synonyms
    this.assertThrows(() => {
      Tag.create({ 
        name: 'Test',
        synonyms: Array(6).fill('synonym')
      });
    }, 'cannot have more than 5 synonyms', 'Should throw with more than 5 synonyms');

    // Filters out invalid entries
    const tag = Tag.create({
      name: 'Test',
      synonyms: ['Syn1', '', null, 'Syn2', 123]
    });
    this.assertArrayEqual(tag.synonyms, ['Syn1', 'Syn2'], 'Should filter out invalid synonyms');
  }

  // Test: Usage count validation
  async testUsageCountValidation() {
    // Must be non-negative integer
    this.assertThrows(() => {
      Tag.create({ name: 'Test', usageCount: -1 });
    }, 'must be a non-negative integer', 'Should throw when usageCount is negative');

    this.assertThrows(() => {
      Tag.create({ name: 'Test', usageCount: 1.5 });
    }, 'must be a non-negative integer', 'Should throw when usageCount is not integer');

    this.assertThrows(() => {
      Tag.create({ name: 'Test', usageCount: 'not-number' });
    }, 'must be a non-negative integer', 'Should throw when usageCount is not number');

    // Valid usage counts
    const tag1 = Tag.create({ name: 'Test', usageCount: 0 });
    this.assertEqual(tag1.usageCount, 0, 'Zero usage count should be valid');

    const tag2 = Tag.create({ name: 'Test', usageCount: 100 });
    this.assertEqual(tag2.usageCount, 100, 'Positive usage count should be valid');
  }

  // Test: CreatedBy validation
  async testCreatedByValidation() {
    // Must be one of: user, ai, platform
    this.assertThrows(() => {
      Tag.create({ name: 'Test', createdBy: 'invalid' });
    }, 'must be one of: user, ai, platform', 'Should throw with invalid createdBy');

    // Valid values
    const userTag = Tag.create({ name: 'Test', createdBy: 'user' });
    this.assertEqual(userTag.createdBy, 'user', 'user createdBy should be valid');

    const aiTag = Tag.create({ name: 'Test', createdBy: 'ai' });
    this.assertEqual(aiTag.createdBy, 'ai', 'ai createdBy should be valid');

    const platformTag = Tag.create({ name: 'Test', createdBy: 'platform' });
    this.assertEqual(platformTag.createdBy, 'platform', 'platform createdBy should be valid');
  }

  // Test: LastUsed timestamp validation
  async testLastUsedValidation() {
    // Must be valid ISO timestamp or null
    this.assertThrows(() => {
      Tag.create({ name: 'Test', lastUsed: 'not-a-date' });
    }, 'must be a valid ISO timestamp', 'Should throw with invalid timestamp');

    this.assertThrows(() => {
      Tag.create({ name: 'Test', lastUsed: 12345 });
    }, 'must be an ISO timestamp string', 'Should throw when lastUsed is not string');

    // Valid timestamps
    const tag1 = Tag.create({ name: 'Test', lastUsed: null });
    this.assertEqual(tag1.lastUsed, null, 'null lastUsed should be valid');

    const now = new Date().toISOString();
    const tag2 = Tag.create({ name: 'Test', lastUsed: now });
    this.assertEqual(tag2.lastUsed, now, 'ISO timestamp should be valid');
  }

  // Test: normalizeName static method
  async testNormalizeName() {
    this.assertEqual(Tag.normalizeName('JavaScript'), 'javascript', 'Should convert to lowercase');
    this.assertEqual(Tag.normalizeName('  Python  '), 'python', 'Should trim and lowercase');
    this.assertEqual(Tag.normalizeName(''), '', 'Should handle empty string');
    this.assertEqual(Tag.normalizeName(null), '', 'Should handle null');
  }

  // Test: areNamesEquivalent static method
  async testAreNamesEquivalent() {
    this.assert(
      Tag.areNamesEquivalent('JavaScript', 'javascript'),
      'Case-insensitive names should be equivalent'
    );

    this.assert(
      Tag.areNamesEquivalent('  Python  ', 'python'),
      'Whitespace-padded names should be equivalent'
    );

    this.assert(
      !Tag.areNamesEquivalent('JavaScript', 'TypeScript'),
      'Different names should not be equivalent'
    );
  }

  // Test: validateUpdate with valid updates
  async testValidateUpdateValid() {
    const updates = Tag.validateUpdate({
      name: 'Updated',
      relatedTags: ['Tag1', 'Tag2'],
      synonyms: ['Syn1'],
      usageCount: 5,
      lastUsed: new Date().toISOString()
    });

    this.assertEqual(updates.name, 'Updated', 'Name should be validated');
    this.assertEqual(updates.normalizedName, 'updated', 'Normalized name should be generated');
    this.assertArrayEqual(updates.relatedTags, ['Tag1', 'Tag2'], 'Related tags should be validated');
    this.assertArrayEqual(updates.synonyms, ['Syn1'], 'Synonyms should be validated');
    this.assertEqual(updates.usageCount, 5, 'Usage count should be validated');
    this.assert(updates.lastUsed, 'LastUsed should be validated');
  }

  // Test: validateUpdate with invalid updates
  async testValidateUpdateInvalid() {
    this.assertThrows(() => {
      Tag.validateUpdate({ name: 'a'.repeat(51) });
    }, 'must be 1-50 characters', 'Should throw with invalid name length');

    this.assertThrows(() => {
      Tag.validateUpdate({ relatedTags: 'not-array' });
    }, 'must be an array', 'Should throw with invalid relatedTags type');

    this.assertThrows(() => {
      Tag.validateUpdate({ usageCount: -1 });
    }, 'must be a non-negative integer', 'Should throw with negative usageCount');
  }

  // Test: toObject method
  async testToObject() {
    const tag = Tag.create({
      name: 'JavaScript',
      relatedTags: ['TypeScript'],
      synonyms: ['JS'],
      createdBy: 'user'
    });

    const obj = tag.toObject();

    this.assertEqual(obj.tagId, tag.tagId, 'Object should have tagId');
    this.assertEqual(obj.name, 'JavaScript', 'Object should have name');
    this.assertEqual(obj.normalizedName, 'javascript', 'Object should have normalizedName');
    this.assertArrayEqual(obj.relatedTags, ['TypeScript'], 'Object should have relatedTags');
    this.assertArrayEqual(obj.synonyms, ['JS'], 'Object should have synonyms');
    this.assertEqual(obj.usageCount, 0, 'Object should have usageCount');
    this.assertEqual(obj.createdBy, 'user', 'Object should have createdBy');
    this.assert(obj.createdAt, 'Object should have createdAt');
  }

  // Test: fromObject method
  async testFromObject() {
    const obj = {
      tagId: '12345',
      name: 'Python',
      relatedTags: ['Django'],
      synonyms: ['Py'],
      usageCount: 10,
      createdBy: 'ai',
      createdAt: '2025-01-01T00:00:00.000Z'
    };

    const tag = Tag.fromObject(obj);

    this.assertEqual(tag.tagId, '12345', 'Tag should have correct ID');
    this.assertEqual(tag.name, 'Python', 'Tag should have correct name');
    this.assertEqual(tag.normalizedName, 'python', 'Tag should have normalized name');
    this.assertArrayEqual(tag.relatedTags, ['Django'], 'Tag should have related tags');
    this.assertArrayEqual(tag.synonyms, ['Py'], 'Tag should have synonyms');
    this.assertEqual(tag.usageCount, 10, 'Tag should have correct usage count');
    this.assertEqual(tag.createdBy, 'ai', 'Tag should have correct createdBy');
  }

  // Test: Round-trip serialization
  async testRoundTripSerialization() {
    const original = Tag.create({
      name: 'React',
      relatedTags: ['Redux', 'Next.js'],
      synonyms: ['ReactJS'],
      createdBy: 'platform'
    });

    const obj = original.toObject();
    const restored = Tag.fromObject(obj);

    this.assertEqual(restored.tagId, original.tagId, 'IDs should match');
    this.assertEqual(restored.name, original.name, 'Names should match');
    this.assertArrayEqual(restored.relatedTags, original.relatedTags, 'Related tags should match');
    this.assertArrayEqual(restored.synonyms, original.synonyms, 'Synonyms should match');
    this.assertEqual(restored.usageCount, original.usageCount, 'Usage counts should match');
    this.assertEqual(restored.createdBy, original.createdBy, 'CreatedBy should match');
  }

  // Run all tests
  async runAllTests() {
    console.log('🧪 Starting Tag Entity Test Suite\n');

    await this.runTest('Create tag with all fields', () => this.testCreateTagWithAllFields());
    await this.runTest('Create tag with minimal fields', () => this.testCreateTagMinimalFields());
    await this.runTest('Name required validation', () => this.testNameRequired());
    await this.runTest('Name must be string validation', () => this.testNameMustBeString());
    await this.runTest('Name length constraints', () => this.testNameLengthConstraints());
    await this.runTest('Name normalization with whitespace', () => this.testNameNormalizationWhitespace());
    await this.runTest('Related tags validation', () => this.testRelatedTagsValidation());
    await this.runTest('Synonyms validation', () => this.testSynonymsValidation());
    await this.runTest('Usage count validation', () => this.testUsageCountValidation());
    await this.runTest('CreatedBy validation', () => this.testCreatedByValidation());
    await this.runTest('LastUsed timestamp validation', () => this.testLastUsedValidation());
    await this.runTest('normalizeName static method', () => this.testNormalizeName());
    await this.runTest('areNamesEquivalent static method', () => this.testAreNamesEquivalent());
    await this.runTest('validateUpdate with valid data', () => this.testValidateUpdateValid());
    await this.runTest('validateUpdate with invalid data', () => this.testValidateUpdateInvalid());
    await this.runTest('toObject method', () => this.testToObject());
    await this.runTest('fromObject method', () => this.testFromObject());
    await this.runTest('Round-trip serialization', () => this.testRoundTripSerialization());

    this.printSummary();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    const total = this.passed + this.failed;
    const passRate = total > 0 ? ((this.passed / total) * 100).toFixed(1) : '0';

    console.log('\n' + '='.repeat(60));
    console.log('📊 Tag Entity Test Results');
    console.log('='.repeat(60));
    console.log(`Total Tests:  ${total}`);
    console.log(`✅ Passed:    ${this.passed}`);
    console.log(`❌ Failed:    ${this.failed}`);
    console.log(`Pass Rate:    ${passRate}%`);
    console.log(`Duration:     ${duration}ms`);
    console.log('='.repeat(60));

    if (this.failed === 0) {
      console.log('🎉 All tests passed!');
    } else {
      console.log('⚠️  Some tests failed. Review logs above for details.');
    }
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new TagTestSuite();
  suite.runAllTests().catch(console.error);
}

export { TagTestSuite };
