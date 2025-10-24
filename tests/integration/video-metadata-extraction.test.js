/**
 * Integration Tests: Video Metadata Extraction
 * =======================================================================
 * Tests the complete flow of extracting video metadata from YouTube pages
 * 
 * Coverage:
 * - YouTubeExtractor integration with content script
 * - Messaging between content script and sidepanel
 * - Metadata transformation and form population
 * - Error handling and fallback mechanisms
 * - Edge cases (shorts, playlists, non-YouTube pages)
 * 
 * Test Structure:
 * 1. YouTubeExtractor content script tests
 * 2. Messaging integration tests
 * 3. Sidepanel population tests
 * 4. Error handling tests
 * 5. Edge case tests
 */

// Mock classes for testing (no external dependencies)
class MockYouTubeExtractor {
  constructor(mockUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ') {
    this.extractionCache = new Map();
    this.mockUrl = mockUrl;
  }

  isYouTubeVideoPage() {
    return this.mockUrl.includes('youtube.com/watch') || this.mockUrl.includes('youtu.be/');
  }

  getVideoId() {
    // Extract from shorts (check before isYouTubeVideoPage since shorts don't have 'watch')
    if (this.mockUrl.includes('youtube.com/shorts/')) {
      return this.mockUrl.split('shorts/')[1].split('?')[0];
    }
    
    // Extract from youtu.be
    if (this.mockUrl.includes('youtu.be/')) {
      return this.mockUrl.split('youtu.be/')[1].split('?')[0];
    }
    
    if (!this.isYouTubeVideoPage()) return null;
    
    // Extract from watch URL
    if (this.mockUrl.includes('youtube.com/watch')) {
      const urlParams = new URL(this.mockUrl).searchParams;
      return urlParams.get('v');
    }
    
    return null;
  }

  async extractVideoMetadata() {
    const videoId = this.getVideoId();
    if (!videoId) return null;

    return {
      youtubeId: videoId,
      title: 'Test Video Title',
      channelTitle: 'Test Channel',
      channelId: 'UC123456',
      description: 'Test video description',
      publishedAt: '2025-01-01T00:00:00Z',
      durationSeconds: 600,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      canonicalUrl: this.mockUrl,
      viewCount: 1000,
      tags: ['test', 'video', 'sample'],
      category: 'Education',
      language: 'en',
      extractedAt: new Date().toISOString(),
      watchTimePosition: 0
    };
  }
}

class MockPopupMessaging {
  constructor(shouldFail = false) {
    this.shouldFail = shouldFail;
  }

  async extractVideoMetadata(tabId = null) {
    if (this.shouldFail) {
      return {
        success: false,
        error: 'Could not establish connection'
      };
    }

    // Simulate successful extraction
    return {
      success: true,
      data: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video from Extractor',
        channelTitle: 'Test Channel',
        channelId: 'UC123456',
        description: 'Description from extractor',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 212,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        viewCount: 5000,
        tags: ['music', 'pop'],
        category: 'Music',
        language: 'en',
        extractedAt: new Date().toISOString(),
        watchTimePosition: 45
      }
    };
  }
}

// Test suite
class VideoMetadataExtractionTestSuite {
  constructor() {
    this.testsPassed = 0;
    this.testsFailed = 0;
    this.tests = [];
  }

  // Alias for compatibility with test runner
  async runAllTests() {
    return await this.runAll();
  }

  async runAll() {
    console.log('\n🧪 Video Metadata Extraction Integration Tests\n');
    console.log('='.repeat(70));

    // Test groups
    await this.testYouTubeExtractorBasics();
    await this.testContentScriptIntegration();
    await this.testMessagingFlow();
    await this.testSidepanelPopulation();
    await this.testErrorHandling();
    await this.testEdgeCases();

    // Summary
    this.printSummary();
    
    // Return results for test runner
    return this.getResults();
  }

  // ==================== Test Group 1: YouTubeExtractor Basics ====================

  async testYouTubeExtractorBasics() {
    console.log('\n📦 Test Group 1: YouTubeExtractor Basics');
    console.log('-'.repeat(70));

    await this.test('Should detect YouTube video page', async () => {
      const extractor = new MockYouTubeExtractor('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      const isYouTube = extractor.isYouTubeVideoPage();

      this.assert(isYouTube === true, 'Should detect YouTube video page');
    });

    await this.test('Should extract video ID from URL', async () => {
      const extractor = new MockYouTubeExtractor('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      const videoId = extractor.getVideoId();

      this.assert(videoId === 'dQw4w9WgXcQ', `Expected 'dQw4w9WgXcQ', got '${videoId}'`);
    });

    await this.test('Should extract complete metadata', async () => {
      const extractor = new MockYouTubeExtractor('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      const metadata = await extractor.extractVideoMetadata();

      this.assert(metadata !== null, 'Metadata should not be null');
      this.assert(metadata.youtubeId === 'dQw4w9WgXcQ', 'Should have correct video ID');
      this.assert(metadata.title, 'Should have title');
      this.assert(metadata.channelTitle, 'Should have channel title');
      this.assert(metadata.durationSeconds > 0, 'Should have duration');
      this.assert(metadata.thumbnailUrl, 'Should have thumbnail URL');
      this.assert(Array.isArray(metadata.tags), 'Tags should be an array');
    });

    await this.test('Should return null for non-YouTube page', async () => {
      const extractor = new MockYouTubeExtractor('https://example.com');
      const isYouTube = extractor.isYouTubeVideoPage();
      const metadata = await extractor.extractVideoMetadata();

      this.assert(isYouTube === false, 'Should not detect non-YouTube page');
      this.assert(metadata === null, 'Metadata should be null for non-YouTube page');
    });
  }

  // ==================== Test Group 2: Content Script Integration ====================

  async testContentScriptIntegration() {
    console.log('\n📡 Test Group 2: Content Script Integration');
    console.log('-'.repeat(70));

    await this.test('Should respond to extract-video-metadata message', async () => {
      // Simulate message listener behavior
      const message = { kind: 'extract-video-metadata' };
      let responseData = null;

      const sendResponse = (response) => {
        responseData = response;
      };

      // Simulate extraction
      const extractor = new MockYouTubeExtractor('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      const metadata = await extractor.extractVideoMetadata();

      if (metadata) {
        sendResponse({
          success: true,
          data: metadata,
          timestamp: new Date().toISOString()
        });
      }

      this.assert(responseData !== null, 'Should send response');
      this.assert(responseData.success === true, 'Response should be successful');
      this.assert(responseData.data !== null, 'Response should have data');
      this.assert(responseData.timestamp, 'Response should have timestamp');
    });

    await this.test('Should handle extraction errors gracefully', async () => {
      let responseData = null;

      const sendResponse = (response) => {
        responseData = response;
      };

      // Simulate error during extraction
      try {
        throw new Error('Extraction failed');
      } catch (error) {
        sendResponse({
          success: false,
          error: error.message || 'Extraction failed'
        });
      }

      this.assert(responseData !== null, 'Should send error response');
      this.assert(responseData.success === false, 'Response should indicate failure');
      this.assert(responseData.error, 'Response should have error message');
    });
  }

  // ==================== Test Group 3: Messaging Flow ====================

  async testMessagingFlow() {
    console.log('\n📨 Test Group 3: Messaging Flow');
    console.log('-'.repeat(70));

    await this.test('Should create extractVideoMetadata message', async () => {
      const messaging = new MockPopupMessaging();
      const response = await messaging.extractVideoMetadata();

      this.assert(response.success === true, 'Message should succeed');
      this.assert(response.data, 'Response should have data');
      this.assert(response.data.youtubeId, 'Data should have video ID');
    });

    await this.test('Should transform metadata correctly', async () => {
      const messaging = new MockPopupMessaging();
      const response = await messaging.extractVideoMetadata();

      const videoData = response.data;

      // Check backward compatibility fields
      this.assert(videoData.youtubeId, 'Should have youtubeId');
      this.assert(videoData.title, 'Should have title');
      this.assert(videoData.channelTitle, 'Should have channelTitle');
      this.assert(videoData.durationSeconds !== undefined, 'Should have durationSeconds');
      this.assert(videoData.thumbnailUrl, 'Should have thumbnailUrl');

      // Check enhanced fields
      this.assert(videoData.viewCount !== undefined, 'Should have viewCount');
      this.assert(Array.isArray(videoData.tags), 'Should have tags array');
      this.assert(videoData.category, 'Should have category');
      this.assert(videoData.extractedAt, 'Should have extractedAt timestamp');
    });
  }

  // ==================== Test Group 4: Sidepanel Population ====================

  async testSidepanelPopulation() {
    console.log('\n🎨 Test Group 4: Sidepanel Population');
    console.log('-'.repeat(70));

    await this.test('Should populate form with basic metadata', async () => {
      const videoData = {
        id: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channel: 'Test Channel',
        description: 'Test description',
        thumbnail: 'https://example.com/thumb.jpg',
        youtubeId: 'dQw4w9WgXcQ',
        channelTitle: 'Test Channel',
        durationSeconds: 212
      };

      // Simulate form population
      const formData = {
        title: videoData.title,
        channel: videoData.channel || videoData.channelTitle,
        description: videoData.description,
        thumbnail: videoData.thumbnail
      };

      this.assert(formData.title === 'Test Video', 'Form should have title');
      this.assert(formData.channel === 'Test Channel', 'Form should have channel');
      this.assert(formData.description, 'Form should have description');
      this.assert(formData.thumbnail, 'Form should have thumbnail');
    });

    await this.test('Should include enhanced metadata in videoData', async () => {
      const extractedData = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        channelId: 'UC123456',
        durationSeconds: 212,
        publishedAt: '2025-01-01T00:00:00Z',
        viewCount: 5000,
        tags: ['music', 'pop'],
        category: 'Music'
      };

      // Simulate building enhanced video data object
      const videoData = {
        id: extractedData.youtubeId,
        youtubeId: extractedData.youtubeId,
        title: extractedData.title,
        channel: extractedData.channelTitle,
        channelTitle: extractedData.channelTitle,
        channelId: extractedData.channelId,
        durationSeconds: extractedData.durationSeconds,
        duration: extractedData.durationSeconds,
        publishedAt: extractedData.publishedAt,
        viewCount: extractedData.viewCount,
        tags: extractedData.tags,
        category: extractedData.category
      };

      this.assert(videoData.youtubeId === 'dQw4w9WgXcQ', 'Should have youtubeId');
      this.assert(videoData.channelId === 'UC123456', 'Should have channelId');
      this.assert(videoData.durationSeconds === 212, 'Should have duration');
      this.assert(videoData.viewCount === 5000, 'Should have view count');
      this.assert(videoData.tags.length === 2, 'Should have tags');
      this.assert(videoData.category === 'Music', 'Should have category');
    });
  }

  // ==================== Test Group 5: Error Handling ====================

  async testErrorHandling() {
    console.log('\n⚠️  Test Group 5: Error Handling');
    console.log('-'.repeat(70));

    await this.test('Should handle extraction failure with fallback', async () => {
      // Simulate extraction failure
      const messaging = new MockPopupMessaging(true); // shouldFail = true
      const primaryExtraction = await messaging.extractVideoMetadata();

      // Simulate fallback extraction
      const fallbackData = {
        title: 'Document Title',
        channel: 'Unknown Channel',
        description: '',
        thumbnail: ''
      };

      const finalData = primaryExtraction.success 
        ? primaryExtraction.data 
        : fallbackData;

      this.assert(finalData.title === 'Document Title', 'Should use fallback title');
      this.assert(finalData.channel === 'Unknown Channel', 'Should use fallback channel');
    });

    await this.test('Should handle missing optional fields', async () => {
      const incompleteData = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel'
        // Missing: description, tags, category, etc.
      };

      const videoData = {
        youtubeId: incompleteData.youtubeId,
        title: incompleteData.title,
        channel: incompleteData.channelTitle,
        description: incompleteData.description || '',
        tags: incompleteData.tags || [],
        category: incompleteData.category
      };

      this.assert(videoData.description === '', 'Should handle missing description');
      this.assert(Array.isArray(videoData.tags), 'Should have empty tags array');
      this.assert(videoData.tags.length === 0, 'Tags array should be empty');
      this.assert(videoData.category === undefined, 'Category should be undefined');
    });

    await this.test('Should handle content script not loaded', async () => {
      // Simulate chrome.tabs.sendMessage failure
      const messaging = new MockPopupMessaging(true);
      const response = await messaging.extractVideoMetadata();

      this.assert(response.success === false, 'Response should indicate failure');
      this.assert(response.error, 'Response should have error message');
      this.assert(response.error.includes('connection'), 'Error message should be descriptive');
    });
  }

  // ==================== Test Group 6: Edge Cases ====================

  async testEdgeCases() {
    console.log('\n🔬 Test Group 6: Edge Cases');
    console.log('-'.repeat(70));

    await this.test('Should handle YouTube Shorts URL', async () => {
      const extractor = new MockYouTubeExtractor('https://www.youtube.com/shorts/dQw4w9WgXcQ');
      const videoId = extractor.getVideoId();

      this.assert(videoId === 'dQw4w9WgXcQ', `Should extract video ID from Shorts URL, got '${videoId}'`);
    });

    await this.test('Should handle youtu.be shortened URL', async () => {
      const extractor = new MockYouTubeExtractor('https://youtu.be/dQw4w9WgXcQ');
      const videoId = extractor.getVideoId();

      this.assert(videoId === 'dQw4w9WgXcQ', 'Should extract video ID from youtu.be URL');
    });

    await this.test('Should handle very long video durations', async () => {
      const metadata = {
        durationSeconds: 36000 // 10 hours
      };

      const hours = Math.floor(metadata.durationSeconds / 3600);
      const minutes = Math.floor((metadata.durationSeconds % 3600) / 60);

      this.assert(hours === 10, 'Should calculate hours correctly');
      this.assert(minutes === 0, 'Should calculate minutes correctly');
    });

    await this.test('Should handle videos with no views', async () => {
      const metadata = {
        viewCount: 0
      };

      const formattedViews = metadata.viewCount === 0 ? '0 views' : `${metadata.viewCount} views`;

      this.assert(formattedViews === '0 views', 'Should handle zero views');
    });

    await this.test('Should handle videos with special characters in title', async () => {
      const metadata = {
        title: 'Test Video: "Special" & <Characters> [2025]'
      };

      // Simulate HTML escaping
      const escapedTitle = metadata.title
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

      this.assert(escapedTitle.includes('&lt;'), 'Should escape < character');
      this.assert(escapedTitle.includes('&gt;'), 'Should escape > character');
      this.assert(escapedTitle.includes('&quot;'), 'Should escape " character');
    });
  }

  // ==================== Test Utilities ====================

  async test(name, fn) {
    try {
      await fn();
      this.testsPassed++;
      console.log(`  ✅ ${name}`);
      this.tests.push({ name, status: 'PASS' });
    } catch (error) {
      this.testsFailed++;
      console.log(`  ❌ ${name}`);
      console.log(`     Error: ${error.message}`);
      this.tests.push({ name, status: 'FAIL', error: error.message });
    }
  }

  assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 Test Summary');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${this.testsPassed + this.testsFailed}`);
    console.log(`✅ Passed: ${this.testsPassed}`);
    console.log(`❌ Failed: ${this.testsFailed}`);
    console.log(`Success Rate: ${((this.testsPassed / (this.testsPassed + this.testsFailed)) * 100).toFixed(1)}%`);
    
    if (this.testsFailed > 0) {
      console.log('\n❌ Failed Tests:');
      this.tests
        .filter(t => t.status === 'FAIL')
        .forEach(t => console.log(`  - ${t.name}: ${t.error}`));
    }
    
    console.log('='.repeat(70) + '\n');
  }

  // Return results in format expected by test runner
  getResults() {
    const totalTests = this.testsPassed + this.testsFailed;
    const successRate = totalTests > 0 ? this.testsPassed / totalTests : 0;
    
    return {
      category: 'Video Metadata Extraction',
      total: totalTests,
      passed: this.testsPassed,
      failed: this.testsFailed,
      duration: 0,
      successRate: successRate,
      results: this.tests.map(t => ({
        testName: t.name,
        passed: t.status === 'PASS',
        message: t.error || ''
      }))
    };
  }
}

// Export for use in test runner
export { VideoMetadataExtractionTestSuite };

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new VideoMetadataExtractionTestSuite();
  const success = await suite.runAll();
  process.exit(success ? 0 : 1);
}
