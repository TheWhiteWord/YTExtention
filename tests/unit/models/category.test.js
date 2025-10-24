// category.test.js - Unit tests for Category entity
// Tests validation, deduplication logic, and entity operations

import { Category } from '../../../models/Category.js';

class CategoryTestSuite {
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

  // Test: Create valid category with all fields
  async testCreateCategoryWithAllFields() {
    const category = Category.create({
      name: 'Programming',
      description: 'Videos about software development',
      color: '#FF5733',
      icon: '💻',
      createdBy: 'user'
    });

    this.assert(category.categoryId, 'Category should have an ID');
    this.assertEqual(category.name, 'Programming', 'Name should match');
    this.assertEqual(category.normalizedName, 'programming', 'Normalized name should be lowercase');
    this.assertEqual(category.description, 'Videos about software development', 'Description should match');
    this.assertEqual(category.color, '#FF5733', 'Color should match');
    this.assertEqual(category.icon, '💻', 'Icon should match');
    this.assertEqual(category.usageCount, 0, 'Usage count should default to 0');
    this.assertEqual(category.createdBy, 'user', 'CreatedBy should match');
    this.assert(category.createdAt, 'CreatedAt should be set');
  }

  // Test: Create category with minimal fields
  async testCreateCategoryMinimalFields() {
    const category = Category.create({
      name: 'Education'
    });

    this.assert(category.categoryId, 'Category should have an ID');
    this.assertEqual(category.name, 'Education', 'Name should match');
    this.assertEqual(category.normalizedName, 'education', 'Normalized name should be lowercase');
    this.assertEqual(category.description, '', 'Description should default to empty');
    this.assertEqual(category.color, '#3B82F6', 'Color should default to blue');
    this.assertEqual(category.icon, '', 'Icon should default to empty');
    this.assertEqual(category.usageCount, 0, 'Usage count should default to 0');
    this.assertEqual(category.createdBy, 'user', 'CreatedBy should default to user');
  }

  // Test: Name validation - required
  async testNameRequired() {
    this.assertThrows(
      () => Category.create({}),
      'Category name is required',
      'Should throw error for missing name'
    );

    this.assertThrows(
      () => Category.create({ name: '' }),
      'Category name cannot be empty',
      'Should throw error for empty name'
    );

    this.assertThrows(
      () => Category.create({ name: '   ' }),
      'Category name cannot be empty',
      'Should throw error for whitespace-only name'
    );
  }

  // Test: Name validation - length limits
  async testNameLengthLimits() {
    // Valid lengths
    const shortCategory = Category.create({ name: 'A' });
    this.assertEqual(shortCategory.name, 'A', 'Single character name should be valid');

    const longName = 'A'.repeat(100);
    const longCategory = Category.create({ name: longName });
    this.assertEqual(longCategory.name.length, 100, '100 character name should be valid');

    // Invalid lengths
    const tooLongName = 'A'.repeat(101);
    this.assertThrows(
      () => Category.create({ name: tooLongName }),
      'cannot exceed 100 characters',
      'Should throw error for name over 100 chars'
    );
  }

  // Test: Name trimming
  async testNameTrimming() {
    const category = Category.create({ name: '  Programming  ' });
    this.assertEqual(category.name, 'Programming', 'Name should be trimmed');
    this.assertEqual(category.normalizedName, 'programming', 'Normalized name should be trimmed and lowercase');
  }

  // Test: Description validation
  async testDescriptionValidation() {
    // Valid description
    const category1 = Category.create({
      name: 'Test',
      description: 'A'.repeat(500)
    });
    this.assertEqual(category1.description.length, 500, '500 character description should be valid');

    // Too long description
    this.assertThrows(
      () => Category.create({
        name: 'Test',
        description: 'A'.repeat(501)
      }),
      'cannot exceed 500 characters',
      'Should throw error for description over 500 chars'
    );

    // Null/undefined description
    const category2 = Category.create({ name: 'Test', description: null });
    this.assertEqual(category2.description, '', 'Null description should become empty string');

    const category3 = Category.create({ name: 'Test' });
    this.assertEqual(category3.description, '', 'Undefined description should become empty string');
  }

  // Test: Color validation
  async testColorValidation() {
    // Valid colors
    const validColors = ['#000000', '#FFFFFF', '#3B82F6', '#ff5733', '#AbCdEf'];
    for (const color of validColors) {
      const category = Category.create({ name: 'Test', color });
      this.assertEqual(category.color, color, `Color ${color} should be valid`);
    }

    // Invalid colors
    const invalidColors = ['#FFF', '#GGGGGG', 'blue', 'rgb(255,0,0)', '#12345', '#1234567'];
    for (const color of invalidColors) {
      this.assertThrows(
        () => Category.create({ name: 'Test', color }),
        'must be a valid hex code',
        `Color ${color} should be invalid`
      );
    }

    // Default color
    const category = Category.create({ name: 'Test' });
    this.assertEqual(category.color, '#3B82F6', 'Should use default blue color');
  }

  // Test: Icon validation
  async testIconValidation() {
    // Valid icons
    const category1 = Category.create({ name: 'Test', icon: '💻' });
    this.assertEqual(category1.icon, '💻', 'Emoji icon should be valid');

    const category2 = Category.create({ name: 'Test', icon: '📚' });
    this.assertEqual(category2.icon, '📚', 'Different emoji should be valid');

    // Too long icon
    this.assertThrows(
      () => Category.create({ name: 'Test', icon: 'A'.repeat(11) }),
      'cannot exceed 10 characters',
      'Should throw error for icon over 10 chars'
    );

    // Default icon
    const category3 = Category.create({ name: 'Test' });
    this.assertEqual(category3.icon, '', 'Should default to empty string');
  }

  // Test: UsageCount validation
  async testUsageCountValidation() {
    // Valid usage counts
    const category1 = Category.create({ name: 'Test', usageCount: 0 });
    this.assertEqual(category1.usageCount, 0, 'Zero usage count should be valid');

    const category2 = Category.create({ name: 'Test', usageCount: 42 });
    this.assertEqual(category2.usageCount, 42, 'Positive usage count should be valid');

    // Invalid usage counts
    this.assertThrows(
      () => Category.create({ name: 'Test', usageCount: -1 }),
      'must be a non-negative integer',
      'Should throw error for negative usage count'
    );

    this.assertThrows(
      () => Category.create({ name: 'Test', usageCount: 3.14 }),
      'must be a non-negative integer',
      'Should throw error for non-integer usage count'
    );

    this.assertThrows(
      () => Category.create({ name: 'Test', usageCount: 'five' }),
      'must be a non-negative integer',
      'Should throw error for non-numeric usage count'
    );

    // Default usage count
    const category3 = Category.create({ name: 'Test' });
    this.assertEqual(category3.usageCount, 0, 'Should default to 0');
  }

  // Test: CreatedBy validation
  async testCreatedByValidation() {
    // Valid createdBy values
    const validValues = ['user', 'ai', 'platform'];
    for (const createdBy of validValues) {
      const category = Category.create({ name: 'Test', createdBy });
      this.assertEqual(category.createdBy, createdBy, `CreatedBy ${createdBy} should be valid`);
    }

    // Invalid createdBy
    this.assertThrows(
      () => Category.create({ name: 'Test', createdBy: 'invalid' }),
      'must be one of: user, ai, platform',
      'Should throw error for invalid createdBy'
    );

    // Default createdBy
    const category = Category.create({ name: 'Test' });
    this.assertEqual(category.createdBy, 'user', 'Should default to user');
  }

  // Test: Name normalization
  async testNameNormalization() {
    this.assertEqual(
      Category.normalizeName('Programming'),
      'programming',
      'Should convert to lowercase'
    );

    this.assertEqual(
      Category.normalizeName('  JavaScript  '),
      'javascript',
      'Should trim and convert to lowercase'
    );

    this.assertEqual(
      Category.normalizeName(''),
      '',
      'Should handle empty string'
    );

    this.assertEqual(
      Category.normalizeName(null),
      '',
      'Should handle null'
    );
  }

  // Test: Name equivalence checking
  async testNameEquivalence() {
    this.assert(
      Category.areNamesEquivalent('Programming', 'programming'),
      'Should recognize case-insensitive match'
    );

    this.assert(
      Category.areNamesEquivalent('  JavaScript  ', 'javascript'),
      'Should recognize match with whitespace'
    );

    this.assert(
      !Category.areNamesEquivalent('Programming', 'Coding'),
      'Should recognize non-match'
    );
  }

  // Test: Deduplication logic (case-insensitive)
  async testDeduplicationLogic() {
    // Create categories with different cases
    const cat1 = Category.create({ name: 'Programming' });
    const cat2 = Category.create({ name: 'programming' });
    const cat3 = Category.create({ name: 'PROGRAMMING' });
    const cat4 = Category.create({ name: '  Programming  ' });

    // All should have same normalized name
    this.assertEqual(cat1.normalizedName, 'programming', 'Cat1 normalized name should be programming');
    this.assertEqual(cat2.normalizedName, 'programming', 'Cat2 normalized name should be programming');
    this.assertEqual(cat3.normalizedName, 'programming', 'Cat3 normalized name should be programming');
    this.assertEqual(cat4.normalizedName, 'programming', 'Cat4 normalized name should be programming');

    // All should be equivalent
    this.assert(
      Category.areNamesEquivalent(cat1.name, cat2.name),
      'Cat1 and Cat2 should be equivalent'
    );
    this.assert(
      Category.areNamesEquivalent(cat1.name, cat3.name),
      'Cat1 and Cat3 should be equivalent'
    );
    this.assert(
      Category.areNamesEquivalent(cat1.name, cat4.name),
      'Cat1 and Cat4 should be equivalent'
    );
  }

  // Test: Update validation
  async testUpdateValidation() {
    // Valid updates
    const validUpdate1 = Category.validateUpdate({ name: 'New Name' });
    this.assertEqual(validUpdate1.name, 'New Name', 'Name update should be valid');
    this.assertEqual(validUpdate1.normalizedName, 'new name', 'Normalized name should be set');

    const validUpdate2 = Category.validateUpdate({ color: '#FF0000' });
    this.assertEqual(validUpdate2.color, '#FF0000', 'Color update should be valid');

    // Invalid updates
    this.assertThrows(
      () => Category.validateUpdate({ name: '' }),
      'must be 1-100 characters',
      'Should throw error for empty name update'
    );

    this.assertThrows(
      () => Category.validateUpdate({ color: 'invalid' }),
      'must be a valid hex code',
      'Should throw error for invalid color update'
    );
  }

  // Test: toObject serialization
  async testToObject() {
    const category = Category.create({
      name: 'Programming',
      description: 'Software development',
      color: '#FF5733',
      icon: '💻',
      usageCount: 5,
      createdBy: 'ai'
    });

    const obj = category.toObject();

    this.assert(typeof obj === 'object', 'Should return object');
    this.assertEqual(obj.name, 'Programming', 'Name should be preserved');
    this.assertEqual(obj.normalizedName, 'programming', 'Normalized name should be preserved');
    this.assertEqual(obj.description, 'Software development', 'Description should be preserved');
    this.assertEqual(obj.color, '#FF5733', 'Color should be preserved');
    this.assertEqual(obj.icon, '💻', 'Icon should be preserved');
    this.assertEqual(obj.usageCount, 5, 'Usage count should be preserved');
    this.assertEqual(obj.createdBy, 'ai', 'CreatedBy should be preserved');
    this.assert(obj.categoryId, 'CategoryId should be present');
    this.assert(obj.createdAt, 'CreatedAt should be present');
  }

  // Test: fromObject deserialization
  async testFromObject() {
    const obj = {
      categoryId: '12345678-1234-4234-8234-123456789012',
      name: 'Programming',
      normalizedName: 'programming',
      description: 'Software development',
      color: '#FF5733',
      icon: '💻',
      usageCount: 5,
      createdBy: 'ai',
      createdAt: '2025-10-16T12:00:00.000Z',
      parentCategoryId: null
    };

    const category = Category.fromObject(obj);

    this.assertEqual(category.categoryId, obj.categoryId, 'CategoryId should match');
    this.assertEqual(category.name, obj.name, 'Name should match');
    this.assertEqual(category.normalizedName, obj.normalizedName, 'Normalized name should match');
    this.assertEqual(category.description, obj.description, 'Description should match');
    this.assertEqual(category.color, obj.color, 'Color should match');
    this.assertEqual(category.icon, obj.icon, 'Icon should match');
    this.assertEqual(category.usageCount, obj.usageCount, 'Usage count should match');
    this.assertEqual(category.createdBy, obj.createdBy, 'CreatedBy should match');
    this.assertEqual(category.createdAt, obj.createdAt, 'CreatedAt should match');
  }

  // Test: ID generation
  async testIdGeneration() {
    const category1 = Category.create({ name: 'Test1' });
    const category2 = Category.create({ name: 'Test2' });

    this.assert(category1.categoryId, 'Category1 should have an ID');
    this.assert(category2.categoryId, 'Category2 should have an ID');
    this.assert(
      category1.categoryId !== category2.categoryId,
      'IDs should be unique'
    );

    // UUID v4 format check (rough validation)
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    this.assert(
      uuidPattern.test(category1.categoryId),
      'ID should match UUID v4 format'
    );
  }

  // Test: ParentCategoryId (hierarchical categories - future feature)
  async testParentCategoryId() {
    const parent = Category.create({ name: 'Parent' });
    const child = Category.create({
      name: 'Child',
      parentCategoryId: parent.categoryId
    });

    this.assertEqual(child.parentCategoryId, parent.categoryId, 'ParentCategoryId should be set');

    const orphan = Category.create({ name: 'Orphan' });
    this.assertEqual(orphan.parentCategoryId, null, 'ParentCategoryId should default to null');
  }

  // Summary report
  printSummary() {
    const duration = Date.now() - this.startTime;
    const total = this.passed + this.failed;
    const passRate = total > 0 ? ((this.passed / total) * 100).toFixed(1) : 0;

    console.log('\n' + '='.repeat(60));
    console.log('📊 Category Entity Test Summary');
    console.log('='.repeat(60));
    console.log(`Total Tests: ${total}`);
    console.log(`✅ Passed: ${this.passed} (${passRate}%)`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log('='.repeat(60));

    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.results
        .filter(r => !r.passed)
        .forEach(r => console.log(`   - ${r.testName}: ${r.message}`));
    }

    return this.failed === 0;
  }

  // Run all tests
  async runAll() {
    console.log('🚀 Starting Category Entity Tests\n');

    // Basic creation tests
    await this.runTest('Create category with all fields', () => this.testCreateCategoryWithAllFields());
    await this.runTest('Create category with minimal fields', () => this.testCreateCategoryMinimalFields());

    // Name validation tests
    await this.runTest('Name is required', () => this.testNameRequired());
    await this.runTest('Name length limits', () => this.testNameLengthLimits());
    await this.runTest('Name trimming', () => this.testNameTrimming());

    // Field validation tests
    await this.runTest('Description validation', () => this.testDescriptionValidation());
    await this.runTest('Color validation', () => this.testColorValidation());
    await this.runTest('Icon validation', () => this.testIconValidation());
    await this.runTest('UsageCount validation', () => this.testUsageCountValidation());
    await this.runTest('CreatedBy validation', () => this.testCreatedByValidation());

    // Deduplication tests
    await this.runTest('Name normalization', () => this.testNameNormalization());
    await this.runTest('Name equivalence checking', () => this.testNameEquivalence());
    await this.runTest('Deduplication logic (case-insensitive)', () => this.testDeduplicationLogic());

    // Update validation
    await this.runTest('Update validation', () => this.testUpdateValidation());

    // Serialization tests
    await this.runTest('toObject serialization', () => this.testToObject());
    await this.runTest('fromObject deserialization', () => this.testFromObject());

    // Utility tests
    await this.runTest('ID generation', () => this.testIdGeneration());
    await this.runTest('ParentCategoryId (hierarchical)', () => this.testParentCategoryId());

    return this.printSummary();
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new CategoryTestSuite();
  suite.runAll().then(success => {
    process.exit(success ? 0 : 1);
  });
}

export { CategoryTestSuite };
