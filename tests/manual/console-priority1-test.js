/**
 * Console Test Script: Priority 1 Field Validation
 * 
 * Purpose: Validate exact JSON paths for Priority 1 fields in ytInitialPlayerResponse
 * Usage: Copy-paste this entire script into YouTube video page console
 * 
 * Research Task: R002 from phase-0-upfront-investigation.md
 * Date: 2025-10-25
 * Updated: 2025-10-25 (YouTube removed window.ytInitialPlayerResponse - now using player.getPlayerResponse())
 */

(function() {
  console.log('🔍 Priority 1 Field Validation Test (2025)');
  console.log('==========================================\n');

  let data = null;
  
  // Method 1: Player API (PRIMARY - 2025)
  const player = document.querySelector('#movie_player');
  if (player?.getPlayerResponse) {
    try {
      const response = player.getPlayerResponse();
      // CRITICAL: Returns object, not JSON string!
      data = typeof response === 'string' ? JSON.parse(response) : response;
      console.log('✅ Found via player.getPlayerResponse()\n');
    } catch (e) {
      console.error('Failed to get player response:', e);
    }
  }
  
  // Method 2: ytplayer object fallback
  if (!data && window.ytplayer?.config?.args?.player_response) {
    try {
      const response = window.ytplayer.config.args.player_response;
      data = typeof response === 'string' ? JSON.parse(response) : response;
      console.log('✅ Found via window.ytplayer.config.args.player_response\n');
    } catch (e) {
      console.error('Failed to parse ytplayer config:', e);
    }
  }
  
  // Method 3: Legacy fallback (may not exist in 2025)
  if (!data && window.ytInitialPlayerResponse) {
    data = window.ytInitialPlayerResponse;
    console.log('✅ Found via window.ytInitialPlayerResponse (legacy)\n');
  }
  
  // Method 4: Script tag fallback
  if (!data) {
    console.log('⚠️ Primary methods failed, attempting script tag extraction...\n');
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
      const text = script.textContent;
      if (text.includes('ytInitialPlayerResponse')) {
        const match = text.match(/ytInitialPlayerResponse\s*=\s*({.+?});/);
        if (match) {
          try {
            data = JSON.parse(match[1]);
            console.log('✅ Extracted from script tag\n');
            break;
          } catch (e) {
            console.error('Failed to parse JSON from script tag:', e);
          }
        }
      }
    }
  }

  if (!data) {
    console.error('❌ Could not find player response data');
    console.log('\n💡 Debug info:');
    console.log('   Player element exists:', !!player);
    console.log('   Player has getPlayerResponse:', !!player?.getPlayerResponse);
    console.log('   ytplayer exists:', !!window.ytplayer);
    console.log('   ytInitialPlayerResponse exists:', !!window.ytInitialPlayerResponse);
    return;
  }

  // Priority 1 Field Tests
  console.log('📋 PRIORITY 1 FIELDS (Visible - Target < 100ms)\n');
  console.log('==============================================\n');

  // Test 1: videoId (youtubeId)
  const videoId = data.videoDetails?.videoId;
  console.log('1️⃣ VIDEO ID (youtubeId)');
  console.log('   Path: videoDetails.videoId');
  console.log('   Value:', videoId);
  console.log('   Type:', typeof videoId);
  console.log('   Valid:', videoId && videoId.length === 11 ? '✅' : '❌');
  console.log('   Regex Test:', /^[A-Za-z0-9_-]{11}$/.test(videoId) ? '✅' : '❌');
  console.log();

  // Test 2: title
  const title = data.videoDetails?.title;
  console.log('2️⃣ TITLE');
  console.log('   Path: videoDetails.title');
  console.log('   Value:', title);
  console.log('   Type:', typeof title);
  console.log('   Valid:', title && title.length > 0 ? '✅' : '❌');
  console.log('   Length:', title?.length, 'characters');
  console.log();

  // Test 3: channelTitle (author)
  const channelTitle = data.videoDetails?.author;
  console.log('3️⃣ CHANNEL TITLE (author)');
  console.log('   Path: videoDetails.author');
  console.log('   Value:', channelTitle);
  console.log('   Type:', typeof channelTitle);
  console.log('   Valid:', channelTitle && channelTitle.length > 0 ? '✅' : '❌');
  console.log();

  // Test 4: thumbnailUrl (highest quality)
  const thumbnails = data.videoDetails?.thumbnail?.thumbnails;
  const highestQualityThumbnail = thumbnails?.[thumbnails.length - 1];
  const thumbnailUrl = highestQualityThumbnail?.url;
  
  console.log('4️⃣ THUMBNAIL URL (highest quality)');
  console.log('   Path: videoDetails.thumbnail.thumbnails[-1].url');
  console.log('   Value:', thumbnailUrl);
  console.log('   Type:', typeof thumbnailUrl);
  console.log('   Valid URL:', thumbnailUrl && thumbnailUrl.startsWith('http') ? '✅' : '❌');
  console.log('   Contains videoId:', thumbnailUrl?.includes(videoId) ? '✅' : '❌');
  console.log('   Dimensions:', highestQualityThumbnail?.width, 'x', highestQualityThumbnail?.height);
  console.log('   All thumbnails:');
  thumbnails?.forEach((thumb, index) => {
    console.log(`      [${index}] ${thumb.width}x${thumb.height} - ${thumb.url.substring(0, 60)}...`);
  });
  console.log();

  // Summary
  console.log('📊 VALIDATION SUMMARY\n');
  console.log('====================\n');
  
  const results = {
    videoId: videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId),
    title: title && title.length > 0,
    channelTitle: channelTitle && channelTitle.length > 0,
    thumbnailUrl: thumbnailUrl && thumbnailUrl.startsWith('http') && thumbnailUrl.includes(videoId)
  };
  
  console.log('videoId:       ', results.videoId ? '✅ PASS' : '❌ FAIL');
  console.log('title:         ', results.title ? '✅ PASS' : '❌ FAIL');
  console.log('channelTitle:  ', results.channelTitle ? '✅ PASS' : '❌ FAIL');
  console.log('thumbnailUrl:  ', results.thumbnailUrl ? '✅ PASS' : '❌ FAIL');
  console.log();
  
  const allPassed = Object.values(results).every(v => v);
  console.log('Overall Result:', allPassed ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED');
  console.log();

  // Export data for copy
  const exportData = {
    videoId,
    title,
    channelTitle,
    thumbnailUrl,
    allThumbnails: thumbnails,
    validationResults: results,
    rawVideoDetails: data.videoDetails,
    testDate: new Date().toISOString(),
    videoUrl: window.location.href
  };

  console.log('📦 EXPORT DATA (copy to clipboard):\n');
  console.log('   Run: copy(window.priority1TestData)');
  console.log();
  
  window.priority1TestData = exportData;
  
  return exportData;
})();
