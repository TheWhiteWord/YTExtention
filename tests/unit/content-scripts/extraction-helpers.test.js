// ExtractionHelpers unit tests — Phase 2 (F1) thumbnail helpers
// Tests buildThumbnailUrl + normalizeThumbnailUrl without a browser context.

import { buildThumbnailUrl, normalizeThumbnailUrl } from '../../../content-scripts/ExtractionHelpers.js';

class ExtractionHelpersTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error?.message || 'Unknown error');
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed += 1;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed += 1;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  // --- buildThumbnailUrl ---
  async testBuildThumbnailUrl() {
    const url = buildThumbnailUrl('abc123XYZ_9');
    if (url !== 'https://i.ytimg.com/vi/abc123XYZ_9/maxresdefault.jpg') {
      throw new Error(`expected canonical maxres URL, got ${url}`);
    }
    if (!/^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/maxresdefault\.jpg$/.test(url)) {
      throw new Error('canonical URL shape invalid');
    }
  }

  // --- normalizeThumbnailUrl: accepts known hosts ---
  async testNormalizeAcceptsIytimg() {
    const url = 'https://i.ytimg.com/vi/abc123XYZ_9/hqdefault.jpg';
    if (normalizeThumbnailUrl(url) !== url) {
      throw new Error('i.ytimg.com/vi/ URL should be returned as-is');
    }
    // URL without raw id in path but valid host is still accepted
    const sized = 'https://i.ytimg.com/vi/abc123XYZ_9/maxresdefault.jpg';
    if (normalizeThumbnailUrl(sized) !== sized) {
      throw new Error('sized i.ytimg URL should be returned as-is');
    }
  }

  async testNormalizeAcceptsGgpht() {
    // og:image / twitter:image sometimes resolve to ggpht hosts (no raw id in URL)
    const url = 'https://yt3.ggpht.com/ytc/ABC123xyz.jpg';
    if (normalizeThumbnailUrl(url) !== url) {
      throw new Error('*.ggpht.com URL should be accepted (regression guard for brittle includes())');
    }
    const url2 = 'https://lh3.googleusercontent.com/xyz.jpg';
    if (normalizeThumbnailUrl(url2) !== null) {
      throw new Error('non-ggpht google host should be rejected (null)');
    }
  }

  // --- normalizeThumbnailUrl: rejects / nulls unknowns ---
  async testNormalizeRejectsUnknown() {
    if (normalizeThumbnailUrl('https://evil.example.com/thumb.jpg') !== null) {
      throw new Error('unknown host should return null');
    }
    if (normalizeThumbnailUrl('') !== null) {
      throw new Error('empty string should return null');
    }
    if (normalizeThumbnailUrl(null) !== null) {
      throw new Error('null should return null');
    }
    if (normalizeThumbnailUrl(undefined) !== null) {
      throw new Error('undefined should return null');
    }
  }

  async runAllTests() {
    console.log('\n🧪 Extraction Helpers Tests (Phase 2 F1)');
    console.log('='.repeat(50));

    await this.runTest('buildThumbnailUrl returns canonical maxres URL', () => this.testBuildThumbnailUrl());
    await this.runTest('normalizeThumbnailUrl accepts i.ytimg.com/vi/ URLs', () => this.testNormalizeAcceptsIytimg());
    await this.runTest('normalizeThumbnailUrl accepts *.ggpht.com (regression guard)', () => this.testNormalizeAcceptsGgpht());
    await this.runTest('normalizeThumbnailUrl rejects unknown/empty/null', () => this.testNormalizeRejectsUnknown());

    const duration = Math.round((Date.now() - this.startTime) / 1000);
    const total = this.results.length;
    const successRate = total > 0 ? this.passed / total : 1;

    return {
      category: 'Extraction Helpers Tests (Phase 2 F1)',
      total,
      passed: this.passed,
      failed: this.failed,
      successRate,
      duration,
      results: this.results
    };
  }
}

export { ExtractionHelpersTestSuite };
