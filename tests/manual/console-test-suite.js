/**
 * YouTube Metadata Extraction Test Suite
 * Run this in Chrome DevTools Console on a YouTube video page
 * 
 * Usage:
 * 1. Navigate to a YouTube video (e.g., youtube.com/watch?v=dQw4w9WgXcQ)
 * 2. Open DevTools Console (F12)
 * 3. Copy and paste this entire file
 * 4. Results will be logged to console
 */

(function YouTubeExtractionTestSuite() {
  console.log('=== YouTube Metadata Extraction Test Suite ===\n');
  
  const results = {
    timestamp: new Date().toISOString(),
    url: window.location.href,
    tests: [],
    summary: { passed: 0, failed: 0 }
  };
  
  function test(name, fn) {
    try {
      const startTime = performance.now();
      const result = fn();
      const duration = performance.now() - startTime;
      
      const testResult = {
        name,
        status: result.pass ? '✅ PASS' : '❌ FAIL',
        duration: `${duration.toFixed(2)}ms`,
        details: result.details || {},
        errors: result.errors || []
      };
      
      results.tests.push(testResult);
      if (result.pass) results.summary.passed++;
      else results.summary.failed++;
      
      console.log(`${testResult.status} ${name} (${testResult.duration})`);
      if (result.details) console.log('  Details:', result.details);
      if (result.errors.length > 0) console.error('  Errors:', result.errors);
      
      return result.pass;
    } catch (error) {
      results.tests.push({
        name,
        status: '❌ FAIL',
        errors: [error.message]
      });
      results.summary.failed++;
      console.error(`❌ FAIL ${name}:`, error.message);
      return false;
    }
  }
  
  // Test 1: ytInitialPlayerResponse Availability
  test('T001: ytInitialPlayerResponse Available', () => {
    const available = !!window.ytInitialPlayerResponse;
    return {
      pass: available,
      details: { available },
      errors: available ? [] : ['window.ytInitialPlayerResponse not found']
    };
  });
  
  // Test 2: Video ID Extraction
  test('T002: Video ID Matches URL', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const urlVideoId = urlParams.get('v');
    const ytVideoId = window.ytInitialPlayerResponse?.videoDetails?.videoId;
    
    const match = urlVideoId === ytVideoId;
    return {
      pass: match && !!urlVideoId,
      details: { urlVideoId, ytVideoId, match },
      errors: match ? [] : ['Video ID mismatch between URL and ytInitialPlayerResponse']
    };
  });
  
  // Test 3: Priority 1 Fields (Critical)
  test('T003: Priority 1 Fields Complete', () => {
    const videoDetails = window.ytInitialPlayerResponse?.videoDetails;
    const errors = [];
    
    const fields = {
      videoId: videoDetails?.videoId,
      title: videoDetails?.title,
      channelTitle: videoDetails?.author,
      thumbnailUrl: videoDetails?.thumbnail?.thumbnails?.[0]?.url
    };
    
    if (!fields.videoId) errors.push('Missing videoId');
    if (!fields.title) errors.push('Missing title');
    if (!fields.channelTitle) errors.push('Missing channelTitle');
    if (!fields.thumbnailUrl) errors.push('Missing thumbnailUrl');
    
    // Validate thumbnail contains video ID
    if (fields.thumbnailUrl && !fields.thumbnailUrl.includes(fields.videoId)) {
      errors.push('Thumbnail URL does not contain video ID');
    }
    
    return {
      pass: errors.length === 0,
      details: fields,
      errors
    };
  });
  
  // Test 4: Priority 2 Fields (Hidden)
  test('T004: Priority 2 Fields Complete', () => {
    const videoDetails = window.ytInitialPlayerResponse?.videoDetails;
    const microformat = window.ytInitialPlayerResponse?.microformat?.playerMicroformatRenderer;
    const errors = [];
    
    const fields = {
      channelId: videoDetails?.channelId,
      description: microformat?.description?.simpleText,
      durationSeconds: parseInt(videoDetails?.lengthSeconds),
      publishedAt: microformat?.publishDate
    };
    
    if (!fields.channelId) errors.push('Missing channelId');
    if (!fields.description) errors.push('Missing description');
    if (!fields.durationSeconds || isNaN(fields.durationSeconds)) errors.push('Missing or invalid durationSeconds');
    if (!fields.publishedAt) errors.push('Missing publishedAt');
    
    // Validate description length (should be > 100 chars for most videos)
    if (fields.description && fields.description.length < 50) {
      errors.push(`Description seems truncated (${fields.description.length} chars)`);
    }
    
    return {
      pass: errors.length === 0,
      details: {
        ...fields,
        descriptionLength: fields.description?.length || 0
      },
      errors
    };
  });
  
  // Test 5: Priority 3 Fields (Background)
  test('T005: Priority 3 Fields Available', () => {
    const videoDetails = window.ytInitialPlayerResponse?.videoDetails;
    const microformat = window.ytInitialPlayerResponse?.microformat?.playerMicroformatRenderer;
    const warnings = [];
    
    const fields = {
      category: microformat?.category,
      tags: videoDetails?.keywords || [],
      viewCount: videoDetails?.viewCount
    };
    
    // Priority 3 fields are optional but nice to have
    if (!fields.category) warnings.push('Category not available');
    if (fields.tags.length === 0) warnings.push('No tags available');
    if (!fields.viewCount) warnings.push('View count not available');
    
    return {
      pass: true, // Priority 3 is non-blocking
      details: {
        ...fields,
        tagCount: fields.tags.length
      },
      errors: warnings // Show as warnings, not errors
    };
  });
  
  // Test 6: Description Source Validation
  test('T006: Description from JSON (not DOM)', () => {
    const microformat = window.ytInitialPlayerResponse?.microformat?.playerMicroformatRenderer;
    const jsonDescription = microformat?.description?.simpleText;
    
    // Try to get DOM description for comparison
    const domDescription = document.querySelector('#description-inline-expander')?.textContent?.trim();
    
    const errors = [];
    if (!jsonDescription) {
      errors.push('JSON description not available');
    }
    if (jsonDescription && domDescription && jsonDescription !== domDescription) {
      // This is actually OK - we want JSON, not DOM
      // Just log for information
    }
    
    return {
      pass: !!jsonDescription,
      details: {
        source: 'microformat.playerMicroformatRenderer.description.simpleText',
        length: jsonDescription?.length || 0,
        preview: jsonDescription?.substring(0, 100) + '...'
      },
      errors
    };
  });
  
  // Test 7: All 10 Fields Present
  test('T007: All 10 Fields Present', () => {
    const videoDetails = window.ytInitialPlayerResponse?.videoDetails;
    const microformat = window.ytInitialPlayerResponse?.microformat?.playerMicroformatRenderer;
    
    const allFields = {
      youtubeId: videoDetails?.videoId,
      title: videoDetails?.title,
      channelTitle: videoDetails?.author,
      channelId: videoDetails?.channelId,
      thumbnailUrl: videoDetails?.thumbnail?.thumbnails?.[0]?.url,
      description: microformat?.description?.simpleText,
      durationSeconds: parseInt(videoDetails?.lengthSeconds),
      publishedAt: microformat?.publishDate,
      category: microformat?.category,
      tags: videoDetails?.keywords || []
    };
    
    const missing = [];
    Object.entries(allFields).forEach(([key, value]) => {
      if (value === undefined || value === null || (Array.isArray(value) && value.length === 0 && key === 'tags')) {
        // Tags can be empty, so we're lenient
        if (key !== 'tags' && key !== 'category') {
          missing.push(key);
        }
      }
    });
    
    return {
      pass: missing.length === 0,
      details: {
        totalFields: 10,
        presentFields: 10 - missing.length,
        missingFields: missing
      },
      errors: missing.map(field => `Missing field: ${field}`)
    };
  });
  
  // Test 8: Extraction Method Performance Simulation
  test('T008: Extraction Performance (simulated)', () => {
    const start = performance.now();
    
    // Simulate Priority 1 extraction
    const videoDetails = window.ytInitialPlayerResponse?.videoDetails;
    const p1Fields = {
      videoId: videoDetails?.videoId,
      title: videoDetails?.title,
      channelTitle: videoDetails?.author,
      thumbnailUrl: videoDetails?.thumbnail?.thumbnails?.[0]?.url
    };
    const p1Time = performance.now() - start;
    
    // Simulate Priority 2 extraction
    const microformat = window.ytInitialPlayerResponse?.microformat?.playerMicroformatRenderer;
    const p2Fields = {
      description: microformat?.description?.simpleText,
      durationSeconds: parseInt(videoDetails?.lengthSeconds),
      publishedAt: microformat?.publishDate,
      channelId: videoDetails?.channelId
    };
    const p2Time = performance.now() - start;
    
    // Simulate Priority 3 extraction
    const p3Fields = {
      category: microformat?.category,
      tags: videoDetails?.keywords || []
    };
    const p3Time = performance.now() - start;
    
    const errors = [];
    if (p1Time > 100) errors.push(`Priority 1 exceeded target: ${p1Time.toFixed(2)}ms > 100ms`);
    if (p2Time > 500) errors.push(`Priority 2 exceeded target: ${p2Time.toFixed(2)}ms > 500ms`);
    if (p3Time > 1000) errors.push(`Priority 3 exceeded target: ${p3Time.toFixed(2)}ms > 1000ms`);
    
    return {
      pass: errors.length === 0,
      details: {
        priority1: `${p1Time.toFixed(2)}ms (target: <100ms)`,
        priority2: `${p2Time.toFixed(2)}ms (target: <500ms)`,
        priority3: `${p3Time.toFixed(2)}ms (target: <1000ms)`,
        method: 'ytInitialPlayerResponse'
      },
      errors
    };
  });
  
  // Test 9: Fallback Method Availability (Meta Tags)
  test('T009: Fallback Meta Tags Available', () => {
    const metaTitle = document.querySelector('meta[name="title"]')?.content;
    const metaDescription = document.querySelector('meta[name="description"]')?.content;
    const ogImage = document.querySelector('meta[property="og:image"]')?.content;
    
    const available = !!(metaTitle || metaDescription || ogImage);
    
    return {
      pass: available,
      details: {
        metaTitle: !!metaTitle,
        metaDescription: !!metaDescription,
        ogImage: !!ogImage,
        note: 'Fallback should only be used if ytInitialPlayerResponse unavailable'
      },
      errors: available ? [] : ['No meta tags found for fallback']
    };
  });
  
  // Test 10: Video Type Detection
  test('T010: Video Type Detection', () => {
    const videoDetails = window.ytInitialPlayerResponse?.videoDetails;
    const isLiveContent = videoDetails?.isLiveContent;
    const durationSeconds = parseInt(videoDetails?.lengthSeconds);
    
    let videoType = 'regular';
    if (isLiveContent) videoType = 'live';
    else if (durationSeconds === 0 || isNaN(durationSeconds)) videoType = 'unknown';
    
    return {
      pass: true, // Always pass, this is informational
      details: {
        videoType,
        isLiveContent,
        durationSeconds,
        note: videoType === 'live' ? 'Live streams should have duration: 0' : 'Regular video'
      },
      errors: []
    };
  });
  
  // Print Summary
  console.log('\n=== Test Summary ===');
  console.log(`Total: ${results.tests.length} tests`);
  console.log(`✅ Passed: ${results.summary.passed}`);
  console.log(`❌ Failed: ${results.summary.failed}`);
  console.log(`Success Rate: ${((results.summary.passed / results.tests.length) * 100).toFixed(1)}%`);
  
  // Return results object for further inspection
  window.testResults = results;
  console.log('\n📊 Full results available in window.testResults');
  console.log('\n=== Test Complete ===');
  
  return results;
})();
