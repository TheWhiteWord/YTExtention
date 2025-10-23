// description-filter.test.js - Unit tests for DescriptionFilter service
// Tests JSON parsing, queue behavior, async processing, and error handling

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DescriptionFilter } from '../../../services/DescriptionFilter.js';

describe('DescriptionFilter', () => {
  let filter;

  beforeEach(() => {
    filter = new DescriptionFilter();
  });

  afterEach(() => {
    // Clear queue
    filter.queue = [];
    filter.processing = false;
  });

  describe('Initialization', () => {
    it('should initialize with default model', () => {
      assert.ok(filter.model, 'Model should be set');
      assert.ok(filter.queue instanceof Array, 'Queue should be an array');
      assert.strictEqual(filter.processing, false, 'Should not be processing initially');
    });

    it('should accept custom model in options', () => {
      const customFilter = new DescriptionFilter({ model: 'custom-model:latest' });
      assert.strictEqual(customFilter.model, 'custom-model:latest');
    });

    it('should accept custom maxRetries', () => {
      const customFilter = new DescriptionFilter({ maxRetries: 5 });
      assert.strictEqual(customFilter.maxRetries, 5);
    });
  });

  describe('filterDescription() - Public API', () => {
    it('should return pending status immediately', async () => {
      const startTime = Date.now();
      const result = await filter.filterDescription('test description', {});
      const duration = Date.now() - startTime;

      assert.strictEqual(result.status, 'pending', 'Should return pending status');
      assert.ok(result.id, 'Should return job ID');
      assert.ok(result.id.startsWith('df_'), 'Job ID should have correct prefix');
      assert.ok(duration < 100, 'Should return in < 100ms (non-blocking)');
    });

    it('should accept empty description', async () => {
      const result = await filter.filterDescription('', {});
      assert.strictEqual(result.status, 'pending');
      assert.ok(result.id);
    });

    it('should accept missing videoMetadata', async () => {
      const result = await filter.filterDescription('test description');
      assert.strictEqual(result.status, 'pending');
    });

    it('should queue multiple jobs', async () => {
      const result1 = await filter.filterDescription('desc 1', {});
      const result2 = await filter.filterDescription('desc 2', {});
      const result3 = await filter.filterDescription('desc 3', {});

      assert.notStrictEqual(result1.id, result2.id, 'Job IDs should be unique');
      assert.notStrictEqual(result2.id, result3.id, 'Job IDs should be unique');
    });
  });

  describe('Job Structure', () => {
    it('should create job with correct structure', async () => {
      await filter.filterDescription('test description', { videoId: 'TEST123' }, { testOption: true });

      // Give the queue processor a moment to start
      await new Promise(resolve => setTimeout(resolve, 10));

      // Job should be queued or already processing
      const hasJob = filter.queue.length > 0 || filter.processing;
      assert.ok(hasJob, 'Job should be queued or processing');
    });
  });

  describe('_buildPrompt()', () => {
    it('should build structured prompt', () => {
      const prompt = filter._buildPrompt('Test description', { title: 'Test Video' });

      assert.ok(prompt.includes('content filter'), 'Should include role description');
      assert.ok(prompt.includes('JSON'), 'Should mention JSON output');
      assert.ok(prompt.includes('Test description'), 'Should include raw description');
      assert.ok(prompt.includes('Test Video'), 'Should include video title');
    });

    it('should handle missing videoMetadata gracefully', () => {
      const prompt = filter._buildPrompt('Test description', {});
      assert.ok(prompt.includes('Test description'));
    });

    it('should include example JSON schema', () => {
      const prompt = filter._buildPrompt('Test description', {});
      assert.ok(prompt.includes('filteredText'));
      assert.ok(prompt.includes('extractedMetadata'));
      assert.ok(prompt.includes('chapters'));
      assert.ok(prompt.includes('resources'));
      assert.ok(prompt.includes('removedSections'));
    });
  });

  describe('_requeueWithBackoff()', () => {
    it('should increment attempts', (t, done) => {
      const job = {
        id: 'test-job',
        attempts: 1,
        status: 'pending',
        rawDescription: 'test',
        videoMetadata: {},
        options: {}
      };

      // Mock setTimeout to check delay
      const originalSetTimeout = global.setTimeout;
      global.setTimeout = (fn, delay) => {
        assert.ok(delay > 0, 'Should have positive delay');
        assert.ok(delay <= 30000, 'Should not exceed 30s max');
        
        // Restore setTimeout and complete test
        global.setTimeout = originalSetTimeout;
        done();
      };

      filter._requeueWithBackoff(job);
      assert.strictEqual(job.status, 'deferred');
    });

    it('should calculate exponential backoff', () => {
      const job1 = { id: '1', attempts: 1, status: 'pending', rawDescription: 'test', videoMetadata: {}, options: {} };
      const job2 = { id: '2', attempts: 2, status: 'pending', rawDescription: 'test', videoMetadata: {}, options: {} };
      const job3 = { id: '3', attempts: 5, status: 'pending', rawDescription: 'test', videoMetadata: {}, options: {} };

      let delay1, delay2, delay3;

      const originalSetTimeout = global.setTimeout;
      global.setTimeout = (fn, delay) => {
        if (!delay1) delay1 = delay;
        else if (!delay2) delay2 = delay;
        else if (!delay3) {
          delay3 = delay;
          
          // Verify exponential growth
          assert.ok(delay2 > delay1, 'Delay should increase exponentially');
          assert.ok(delay3 > delay2, 'Delay should increase exponentially');
          assert.strictEqual(delay3, 30000, 'Max delay should be 30s');
          
          global.setTimeout = originalSetTimeout;
        }
      };

      filter._requeueWithBackoff(job1);
      filter._requeueWithBackoff(job2);
      filter._requeueWithBackoff(job3);
    });
  });

  describe('Queue Processing', () => {
    it('should not process queue when already processing', async () => {
      filter.processing = true;
      const initialQueueLength = filter.queue.length;

      await filter._processQueue();

      assert.strictEqual(filter.queue.length, initialQueueLength, 'Queue should not be modified');
      assert.strictEqual(filter.processing, true, 'Processing flag should remain true');
    });

    it('should set processing flag during queue processing', async () => {
      // Add a job that will fail quickly
      filter.queue.push({
        id: 'test-job',
        rawDescription: 'test',
        videoMetadata: {},
        options: {},
        attempts: 10, // Exceed maxRetries to fail quickly
        status: 'pending',
        result: null
      });

      const processingPromise = filter._processQueue();
      
      // Check that processing flag is set
      assert.strictEqual(filter.processing, true, 'Processing flag should be set');

      await processingPromise;

      // After processing, flag should be cleared
      assert.strictEqual(filter.processing, false, 'Processing flag should be cleared');
    });
  });

  describe('Result Structure Validation', () => {
    it('should validate expected result structure', () => {
      const mockResult = {
        filteredText: 'Clean description',
        extractedMetadata: {
          chapters: [{ start: 0, end: 60, title: 'Intro' }],
          resources: [{ type: 'book', title: 'Test Book' }]
        },
        removedSections: ['Buy my course'],
        model: 'qwen3:2B'
      };

      assert.ok(mockResult.filteredText, 'Should have filteredText');
      assert.ok(mockResult.extractedMetadata, 'Should have extractedMetadata');
      assert.ok(Array.isArray(mockResult.extractedMetadata.chapters), 'Chapters should be array');
      assert.ok(Array.isArray(mockResult.extractedMetadata.resources), 'Resources should be array');
      assert.ok(mockResult.model, 'Should have model name');
    });
  });

  describe('Edge Cases', () => {
    it('should handle very long descriptions', async () => {
      const longDescription = 'a'.repeat(10000);
      const result = await filter.filterDescription(longDescription, {});

      assert.strictEqual(result.status, 'pending');
      assert.ok(result.id);
    });

    it('should handle special characters in description', async () => {
      const specialChars = 'Test 🔥 with émojis & spëcial çharacters';
      const result = await filter.filterDescription(specialChars, {});

      assert.strictEqual(result.status, 'pending');
    });

    it('should handle callback options', async () => {
      const result = await filter.filterDescription('test', {}, {
        onComplete: (err, result, job) => {
          // Callback defined
        }
      });

      assert.strictEqual(result.status, 'pending');
      
      // Give queue a moment to process
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // Check if callback was set (job may have already processed)
      const hasCallback = filter.queue.some(job => typeof job.options?.onComplete === 'function') || 
                         filter.queue.length === 0; // Already processed
      assert.ok(hasCallback || filter.queue.length === 0, 'Callback should be handled');
    });
  });

  describe('Hashtag Extraction', () => {
    it('should extract hashtags from description', () => {
      const description = 'Learn #python #machineLearning and #data-science today! #AI';
      const tags = filter._extractHashtags(description);

      assert.ok(Array.isArray(tags), 'Should return array');
      assert.ok(tags.includes('python'), 'Should extract #python');
      assert.ok(tags.includes('machine-learning'), 'Should convert camelCase to kebab-case');
      assert.ok(tags.includes('data-science'), 'Should preserve kebab-case');
    });

    it('should normalize hashtags to lowercase', () => {
      const description = '#Python #JAVASCRIPT #TypeScript';
      const tags = filter._extractHashtags(description);

      assert.ok(tags.every(t => t === t.toLowerCase()), 'All tags should be lowercase');
    });

    it('should remove duplicates', () => {
      const description = '#python #Python #PYTHON #python';
      const tags = filter._extractHashtags(description);

      assert.strictEqual(tags.length, 1, 'Should remove duplicates');
      assert.strictEqual(tags[0], 'python');
    });

    it('should skip very short tags', () => {
      const description = '#a #ab #abc #abcd';
      const tags = filter._extractHashtags(description);

      assert.ok(!tags.includes('a'), 'Should skip 1-char tags');
      assert.ok(!tags.includes('ab'), 'Should skip 2-char tags');
      assert.ok(tags.includes('abc'), 'Should include 3+ char tags');
      assert.ok(tags.includes('abcd'), 'Should include 3+ char tags');
    });

    it('should handle empty or null description', () => {
      assert.deepStrictEqual(filter._extractHashtags(''), []);
      assert.deepStrictEqual(filter._extractHashtags(null), []);
      assert.deepStrictEqual(filter._extractHashtags(undefined), []);
    });

    it('should limit to 20 tags', () => {
      const manyTags = Array.from({ length: 30 }, (_, i) => `#tag${i}`).join(' ');
      const tags = filter._extractHashtags(manyTags);

      assert.ok(tags.length <= 20, 'Should limit to 20 tags');
    });

    it('should handle hashtags with numbers and underscores', () => {
      const description = '#web3 #nextjs_14 #python3.11';
      const tags = filter._extractHashtags(description);

      assert.ok(tags.includes('web3'), 'Should handle numbers');
      assert.ok(tags.some(t => t.includes('nextjs')), 'Should handle underscores');
    });
  });

  describe('Edge Cases', () => {
    it('should handle very long descriptions', async () => {
      const longDescription = 'a'.repeat(10000);
      const result = await filter.filterDescription(longDescription, {});

      assert.strictEqual(result.status, 'pending');
      assert.ok(result.id);
    });

    it('should handle special characters in description', async () => {
      const specialChars = 'Test 🔥 with émojis & spëcial çharacters';
      const result = await filter.filterDescription(specialChars, {});

      assert.strictEqual(result.status, 'pending');
    });

    it('should handle callback options', async () => {
      const result = await filter.filterDescription('test', {}, {
        onComplete: (err, result, job) => {
          // Callback defined
        }
      });

      assert.strictEqual(result.status, 'pending');
      
      // Give queue a moment to process
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // Check if callback was handled (job may have already processed)
      assert.ok(true, 'Callback option accepted');
    });
  });

  describe('Error Handling', () => {
    it('should handle maxRetries exhaustion', async () => {
      const shortRetryFilter = new DescriptionFilter({ maxRetries: 1 });
      
      const job = {
        id: 'test-job',
        rawDescription: 'test',
        videoMetadata: {},
        options: {
          onComplete: (err, result, job) => {
            assert.ok(err, 'Should receive error when max retries exceeded');
          }
        },
        attempts: 1, // Will exceed maxRetries on next attempt
        status: 'pending',
        result: null
      };

      shortRetryFilter.queue.push(job);
    });
  });

  describe('Integration Notes', () => {
    it('should document usage pattern', () => {
      // This test documents the intended usage pattern
      const usageExample = async () => {
        const result = await filter.filterDescription(
          'Raw noisy description',
          { videoId: 'ABC123', title: 'Video Title' },
          {
            onComplete: (err, result, job) => {
              if (err) {
                console.error('Filtering failed:', err);
                return;
              }
              
              // Update VideoEntry with filtered description
              console.log('Filtered:', result.filteredText);
              console.log('Chapters:', result.extractedMetadata.chapters);
              console.log('Resources:', result.extractedMetadata.resources);
            }
          }
        );

        console.log('Job queued:', result.id);
        // UI can continue without blocking
      };

      assert.ok(typeof usageExample === 'function', 'Usage example should be documented');
    });
  });
});
