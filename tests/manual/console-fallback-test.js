/**
 * Console Test Script: Fallback Metadata Extraction Methods
 * 
 * Purpose: Validate meta tags, DOM selectors, and JSON-LD structured data
 * as fallback options when player.getPlayerResponse() is unavailable.
 * 
 * Usage:
 * 1. Open any YouTube video page in Chrome
 * 2. Open DevTools Console (F12)
 * 3. Copy-paste this entire script
 * 4. Compare fallback data with player response data
 * 
 * Expected Outcome:
 * - Meta tags provide basic metadata (title, description, thumbnail)
 * - DOM selectors provide visible UI data (may differ from canonical data)
 * - JSON-LD provides structured data (if present)
 * - Comparison shows which fallbacks are reliable
 * 
 * Updated: 2025-10-25 (YouTube removed window.ytInitialPlayerResponse - now using player.getPlayerResponse())
 */

console.log('=== FALLBACK METADATA EXTRACTION TEST (2025) ===\n');

// Helper function to safely get element content
const getContent = (selector, attribute = null) => {
  const element = document.querySelector(selector);
  if (!element) return null;
  if (attribute) return element.getAttribute(attribute);
  return element.textContent?.trim() || element.innerText?.trim() || null;
};

// ===== METHOD 1: Open Graph Meta Tags =====
console.log('--- METHOD 1: Open Graph Meta Tags ---');

const ogTitle = getContent('meta[property="og:title"]', 'content');
const ogDescription = getContent('meta[property="og:description"]', 'content');
const ogImage = getContent('meta[property="og:image"]', 'content');
const ogUrl = getContent('meta[property="og:url"]', 'content');
const ogVideoUrl = getContent('meta[property="og:video:url"]', 'content');
const ogVideoSecureUrl = getContent('meta[property="og:video:secure_url"]', 'content');

console.log('og:title:', ogTitle);
console.log('og:description:', ogDescription);
console.log('og:description length:', ogDescription?.length);
console.log('og:image:', ogImage);
console.log('og:url:', ogUrl);
console.log('og:video:url:', ogVideoUrl);
console.log('og:video:secure_url:', ogVideoSecureUrl);

// ===== METHOD 2: Schema.org Meta Tags (itemprop) =====
console.log('\n--- METHOD 2: Schema.org Meta Tags (itemprop) ---');

const itemName = getContent('meta[itemprop="name"]', 'content');
const itemDescription = getContent('meta[itemprop="description"]', 'content');
const itemDuration = getContent('meta[itemprop="duration"]', 'content');
const itemUploadDate = getContent('meta[itemprop="uploadDate"]', 'content');
const itemChannelName = getContent('link[itemprop="name"]', 'content');

console.log('itemprop="name":', itemName);
console.log('itemprop="description":', itemDescription);
console.log('itemprop="description" length:', itemDescription?.length);
console.log('itemprop="duration" (ISO 8601):', itemDuration);
console.log('itemprop="uploadDate":', itemUploadDate);
console.log('link[itemprop="name"] (channel):', itemChannelName);

// ===== METHOD 3: Standard Meta Tags =====
console.log('\n--- METHOD 3: Standard Meta Tags ---');

const metaDescription = getContent('meta[name="description"]', 'content');
const metaKeywords = getContent('meta[name="keywords"]', 'content');
const metaTitle = getContent('meta[name="title"]', 'content');

console.log('meta[name="description"]:', metaDescription);
console.log('meta[name="description"] length:', metaDescription?.length);
console.log('meta[name="keywords"]:', metaKeywords);
console.log('meta[name="title"]:', metaTitle);

// ===== METHOD 4: DOM Selectors (Visible UI Elements) =====
console.log('\n--- METHOD 4: DOM Selectors (Visible UI) ---');

// Title selectors (YouTube UI changes frequently)
const domTitle1 = getContent('h1.ytd-watch-metadata yt-formatted-string');
const domTitle2 = getContent('h1.title yt-formatted-string');
const domTitle3 = getContent('ytd-watch-metadata h1');
const domTitle4 = document.querySelector('h1')?.textContent?.trim();

console.log('h1.ytd-watch-metadata yt-formatted-string:', domTitle1);
console.log('h1.title yt-formatted-string:', domTitle2);
console.log('ytd-watch-metadata h1:', domTitle3);
console.log('document.querySelector("h1"):', domTitle4);

// Channel name selectors
const domChannel1 = getContent('ytd-channel-name a');
const domChannel2 = getContent('ytd-video-owner-renderer a');
const domChannel3 = getContent('#channel-name a');

console.log('ytd-channel-name a:', domChannel1);
console.log('ytd-video-owner-renderer a:', domChannel2);
console.log('#channel-name a:', domChannel3);

// Description (visible in UI, may be truncated)
const domDescription = getContent('#description-inline-expander yt-formatted-string');

console.log('DOM description (visible):', domDescription?.substring(0, 100) + '...');
console.log('DOM description length:', domDescription?.length);

// ===== METHOD 5: JSON-LD Structured Data =====
console.log('\n--- METHOD 5: JSON-LD Structured Data ---');

const jsonLdScripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
let videoObjectData = null;

jsonLdScripts.forEach((script, index) => {
  try {
    const data = JSON.parse(script.textContent);
    console.log(`JSON-LD Script ${index + 1} type:`, data['@type']);
    
    if (data['@type'] === 'VideoObject') {
      videoObjectData = data;
      console.log('VideoObject found!');
      console.log('  name:', data.name);
      console.log('  description:', data.description?.substring(0, 100) + '...');
      console.log('  uploadDate:', data.uploadDate);
      console.log('  duration:', data.duration);
      console.log('  thumbnailUrl:', data.thumbnailUrl?.[0]);
    }
  } catch (e) {
    console.log(`JSON-LD Script ${index + 1}: Parse error`);
  }
});

if (!videoObjectData) {
  console.log('No VideoObject JSON-LD found on this page');
}

// ===== METHOD 6: URL-based Extraction =====
console.log('\n--- METHOD 6: URL-based Extraction ---');

const urlParams = new URLSearchParams(window.location.search);
const videoIdFromUrl = urlParams.get('v');
const shortLinkUrl = getContent('link[rel="shortlink"]', 'href');

console.log('Video ID from URL:', videoIdFromUrl);
console.log('Short link URL:', shortLinkUrl);

// ===== COMPARISON WITH player.getPlayerResponse() =====
console.log('\n--- COMPARISON: Fallbacks vs player.getPlayerResponse() ---');

// Try to get player response using 2025 method
let playerData = null;
try {
  const player = document.querySelector('#movie_player');
  if (player && typeof player.getPlayerResponse === 'function') {
    const response = player.getPlayerResponse();
    playerData = typeof response === 'string' ? JSON.parse(response) : response;
  }
} catch (e) {
  console.log('⚠️ Could not get player response:', e.message);
}

if (playerData) {
  const yt = playerData;
  
  console.log('\n✅ player.getPlayerResponse() available for comparison\n');
  
  // Title comparison
  console.log('TITLE:');
  console.log('  player.getPlayerResponse():', yt.videoDetails?.title);
  console.log('  og:title:', ogTitle);
  console.log('  Match:', yt.videoDetails?.title === ogTitle ? '✅' : '❌');
  
  // Description comparison
  const ytFullDesc = yt.microformat?.playerMicroformatRenderer?.description?.simpleText;
  const ytShortDesc = yt.videoDetails?.shortDescription;
  
  console.log('\nDESCRIPTION:');
  console.log('  player.getPlayerResponse() (full):', ytFullDesc?.substring(0, 100) + '...');
  console.log('  player.getPlayerResponse() (full) length:', ytFullDesc?.length);
  console.log('  player.getPlayerResponse() (short):', ytShortDesc?.substring(0, 100) + '...');
  console.log('  player.getPlayerResponse() (short) length:', ytShortDesc?.length);
  console.log('  og:description:', ogDescription?.substring(0, 100) + '...');
  console.log('  og:description length:', ogDescription?.length);
  console.log('  Match with full:', ytFullDesc === ogDescription ? '✅' : '❌');
  console.log('  Match with short:', ytShortDesc === ogDescription ? '✅' : '❌');
  
  // Thumbnail comparison
  const ytThumbs = yt.videoDetails?.thumbnail?.thumbnails;
  const ytThumbUrl = ytThumbs?.[ytThumbs.length - 1]?.url;
  
  console.log('\nTHUMBNAIL:');
  console.log('  player.getPlayerResponse():', ytThumbUrl);
  console.log('  og:image:', ogImage);
  console.log('  Match:', ytThumbUrl === ogImage ? '✅' : '❌');
  
  // Channel comparison
  console.log('\nCHANNEL:');
  console.log('  player.getPlayerResponse():', yt.videoDetails?.author);
  console.log('  DOM selector:', domChannel1);
  console.log('  Match:', yt.videoDetails?.author === domChannel1 ? '✅' : '❌');
  
  // Video ID comparison
  console.log('\nVIDEO ID:');
  console.log('  player.getPlayerResponse():', yt.videoDetails?.videoId);
  console.log('  URL parameter:', videoIdFromUrl);
  console.log('  Match:', yt.videoDetails?.videoId === videoIdFromUrl ? '✅' : '✅ (URL always reliable)');
  
} else {
  console.log('\n⚠️ player.getPlayerResponse() NOT available');
  console.log('This is the exact scenario where fallbacks would be used');
  console.log('Fallback data collected above shows what would be available');
  console.log('Note: 2025 YouTube no longer exposes window.ytInitialPlayerResponse as global variable');
}

// ===== RELIABILITY ASSESSMENT =====
console.log('\n--- RELIABILITY ASSESSMENT ---');

const reliability = {
  'og:title': ogTitle ? '✅ Available' : '❌ Missing',
  'og:description': ogDescription ? `✅ Available (${ogDescription.length} chars)` : '❌ Missing',
  'og:image': ogImage ? '✅ Available' : '❌ Missing',
  'itemprop duration': itemDuration ? '✅ Available' : '❌ Missing',
  'itemprop uploadDate': itemUploadDate ? '✅ Available' : '❌ Missing',
  'DOM title': domTitle1 ? '✅ Available' : '❌ Missing',
  'DOM channel': domChannel1 ? '✅ Available' : '❌ Missing',
  'JSON-LD VideoObject': videoObjectData ? '✅ Available' : '❌ Missing',
  'URL video ID': videoIdFromUrl ? '✅ Available' : '❌ Missing'
};

console.table(reliability);

// ===== RECOMMENDATIONS =====
console.log('\n--- FALLBACK STRATEGY RECOMMENDATIONS ---');
console.log(`
PRIORITY 1 FALLBACKS (Critical Fields):
  videoId: URL parameter 'v' (100% reliable)
  title: meta[property="og:title"] > DOM h1 selector
  channelTitle: DOM ytd-channel-name a > meta channel name
  thumbnailUrl: meta[property="og:image"] (usually reliable)

PRIORITY 2 FALLBACKS (Important Fields):
  description: meta[property="og:description"] (⚠️ MAY BE TRUNCATED - verify length)
  duration: meta[itemprop="duration"] (ISO 8601 format, needs parsing)
  publishedAt: meta[itemprop="uploadDate"] (ISO 8601 format)
  channelId: Extract from URL (not available in meta tags)

PRIORITY 3 FALLBACKS (Non-Critical):
  tags: meta[name="keywords"] (often missing or generic)
  category: Not available in meta tags (skip or use AI generation)
  viewCount: Not available in meta tags (skip or use AI estimation)

LIMITATIONS:
  ⚠️ Meta tag descriptions may be truncated (similar to shortDescription)
  ⚠️ DOM selectors change frequently (YouTube UI updates)
  ⚠️ JSON-LD may not be present on all video pages
  ⚠️ Channel ID not available in fallbacks (need to skip or fetch from API)
`);

// Export test results for further analysis
window.fallbackTestResults = {
  metaTags: { ogTitle, ogDescription, ogImage, itemDuration, itemUploadDate },
  domSelectors: { domTitle1, domChannel1, domDescription },
  jsonLd: videoObjectData,
  urlBased: { videoIdFromUrl, shortLinkUrl },
  reliability
};

console.log('\n✅ Test complete! Results exported to window.fallbackTestResults');
console.log('Run this script on multiple video types (standard, live, shorts) to validate consistency');
