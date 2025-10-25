/**
 * Console Priority 3 Field Validation Script
 * 
 * PURPOSE: Validate Priority 3 field JSON paths from ytInitialPlayerResponse
 * Fields: tags/keywords, category, viewCount
 * Focus: Edge cases and null handling for non-critical fields
 * 
 * USAGE:
 * 1. Open any YouTube video page (test multiple types: standard, shorts, live, age-restricted)
 * 2. Open browser DevTools console (F12 → Console tab)
 * 3. Paste this entire script and press Enter
 * 4. Review validation results and edge case behavior
 * 5. Copy window.priority3TestData to share results
 * 
 * EDGE CASES TO TEST:
 * - Live streams (viewCount = current viewers vs total views after stream ends)
 * - YouTube Shorts (may have limited metadata)
 * - Age-restricted videos (some fields may be missing)
 * - Brand new videos (viewCount may be 0 or "No views")
 * - Unlisted videos (may have restricted metadata)
 * - Videos without tags (keywords = null)
 * - Videos without category (category field missing)
 * 
 * Last Updated: 2025-10-25 (YouTube removed window.ytInitialPlayerResponse - now using player.getPlayerResponse())
 */

(function validatePriority3Fields() {
    console.log('='.repeat(80));
    console.log('PRIORITY 3 FIELD VALIDATION (R004) - 2025 Updated');
    console.log('NON-CRITICAL FIELDS + EDGE CASES');
    console.log('='.repeat(80));
    
    // Step 1: Extract player response (2025 method)
    let playerResponse = null;
    
    // Method 1: Player API (PRIMARY - 2025)
    const player = document.querySelector('#movie_player');
    if (player?.getPlayerResponse) {
        try {
            const response = player.getPlayerResponse();
            playerResponse = typeof response === 'string' ? JSON.parse(response) : response;
            console.log('✅ Found via player.getPlayerResponse()');
        } catch (e) {
            console.error('❌ Failed to get player response:', e);
        }
    }
    
    // Method 2: ytplayer object fallback
    if (!playerResponse && window.ytplayer?.config?.args?.player_response) {
        try {
            const response = window.ytplayer.config.args.player_response;
            playerResponse = typeof response === 'string' ? JSON.parse(response) : response;
            console.log('✅ Found via window.ytplayer.config.args.player_response');
        } catch (e) {
            console.error('❌ Failed to parse ytplayer config:', e);
        }
    }
    
    // Method 3: Legacy fallback
    if (!playerResponse && window.ytInitialPlayerResponse) {
        playerResponse = window.ytInitialPlayerResponse;
        console.log('✅ Found window.ytInitialPlayerResponse (legacy)');
    }
    
    // Method 4: Script tag fallback
    if (!playerResponse) {
        console.log('⚠️ Attempting script tag extraction...');
        const scripts = document.querySelectorAll('script');
        for (const script of scripts) {
            const text = script.textContent;
            const match = text.match(/var ytInitialPlayerResponse\s*=\s*({.+?});/);
            if (match) {
                try {
                    playerResponse = JSON.parse(match[1]);
                    console.log('✅ Extracted ytInitialPlayerResponse from script tag');
                    break;
                } catch (e) {
                    console.error('❌ Failed to parse ytInitialPlayerResponse:', e);
                }
            }
        }
    }
    
    if (!playerResponse) {
        console.error('❌ FATAL: ytInitialPlayerResponse not found');
        console.log('⚠️  This script must be run on a YouTube video page');
        return;
    }
    
    console.log('\n' + '-'.repeat(80));
    console.log('VIDEO TYPE DETECTION');
    console.log('-'.repeat(80));
    
    // Detect video type for edge case testing
    const videoId = playerResponse.videoDetails?.videoId || 'UNKNOWN';
    const isLive = playerResponse.videoDetails?.isLiveContent === true;
    const isShort = window.location.pathname.includes('/shorts/');
    const lengthSeconds = parseInt(playerResponse.videoDetails?.lengthSeconds || '0', 10);
    
    console.log(`Video ID: ${videoId}`);
    console.log(`Type: ${isLive ? 'Live Stream' : isShort ? 'YouTube Short' : 'Standard Video'}`);
    console.log(`Duration: ${lengthSeconds} seconds ${lengthSeconds === 0 && !isLive ? '(possible live stream)' : ''}`);
    
    console.log('\n' + '-'.repeat(80));
    console.log('PRIORITY 3 EXTRACTION & VALIDATION');
    console.log('-'.repeat(80));
    
    // Initialize results object
    const results = {
        timestamp: new Date().toISOString(),
        videoId: videoId,
        videoType: isLive ? 'live' : isShort ? 'short' : 'standard',
        fields: {}
    };
    
    // ========================================================================
    // PRIORITY 3 FIELD 1: TAGS/KEYWORDS (OPTIONAL)
    // ========================================================================
    console.log('\n[1/3] TAGS/KEYWORDS (optional - AI can generate)');
    console.log('-'.repeat(40));
    
    const keywords = playerResponse.videoDetails?.keywords;
    
    if (keywords !== undefined && keywords !== null) {
        if (Array.isArray(keywords)) {
            const tagCount = keywords.length;
            console.log(`✅ Keywords Path: videoDetails.keywords`);
            console.log(`   Type: Array with ${tagCount} tags`);
            console.log(`   Sample: ${keywords.slice(0, 5).map(k => `"${k}"`).join(', ')}${tagCount > 5 ? '...' : ''}`);
            
            results.fields.tags = {
                value: keywords,
                count: tagCount,
                path: 'videoDetails.keywords',
                validation: 'PASS',
                notes: `${tagCount} tags found`
            };
        } else {
            console.log(`⚠️  Keywords exists but not an array`);
            console.log(`   Type: ${typeof keywords}`);
            console.log(`   Value: ${keywords}`);
            
            results.fields.tags = {
                value: keywords,
                path: 'videoDetails.keywords',
                validation: 'UNUSUAL',
                notes: 'Keywords field exists but not array type'
            };
        }
    } else {
        console.log('ℹ️  Keywords NOT FOUND or NULL');
        console.log('   Expected: videoDetails.keywords (array)');
        console.log('   ✅ This is NORMAL - not all videos have tags');
        console.log('   🤖 AI can generate tags from title + description');
        
        results.fields.tags = {
            value: null,
            path: 'videoDetails.keywords',
            validation: 'NULL',
            notes: 'Keywords missing (normal for some videos, AI can generate)'
        };
    }
    
    // ========================================================================
    // PRIORITY 3 FIELD 2: CATEGORY (OPTIONAL)
    // ========================================================================
    console.log('\n[2/3] CATEGORY (optional - AI can infer)');
    console.log('-'.repeat(40));
    
    const category = playerResponse.microformat?.playerMicroformatRenderer?.category;
    
    if (category !== undefined && category !== null) {
        console.log(`✅ Category Path: microformat.playerMicroformatRenderer.category`);
        console.log(`   Value: "${category}"`);
        console.log(`   Type: ${typeof category}`);
        
        // Common categories: Music, Gaming, Education, Entertainment, News & Politics, etc.
        const commonCategories = ['Music', 'Gaming', 'Education', 'Entertainment', 'News & Politics', 
                                   'Howto & Style', 'Science & Technology', 'Sports', 'Comedy', 'Film & Animation'];
        const isCommonCategory = commonCategories.includes(category);
        
        console.log(`   Category Recognition: ${isCommonCategory ? '✅ Common category' : '⚠️  Uncommon/custom category'}`);
        
        results.fields.category = {
            value: category,
            path: 'microformat.playerMicroformatRenderer.category',
            validation: 'PASS',
            notes: isCommonCategory ? 'Standard YouTube category' : 'Custom/uncommon category'
        };
    } else {
        console.log('ℹ️  Category NOT FOUND or NULL');
        console.log('   Expected: microformat.playerMicroformatRenderer.category');
        console.log('   ✅ This is NORMAL - some videos lack category metadata');
        console.log('   🤖 AI can infer category from content analysis');
        
        results.fields.category = {
            value: null,
            path: 'microformat.playerMicroformatRenderer.category',
            validation: 'NULL',
            notes: 'Category missing (normal for some videos, AI can infer)'
        };
    }
    
    // ========================================================================
    // PRIORITY 3 FIELD 3: VIEW COUNT (EDGE CASES)
    // ========================================================================
    console.log('\n[3/3] VIEW COUNT (edge cases - live streams, new videos)');
    console.log('-'.repeat(40));
    
    const viewCount = playerResponse.videoDetails?.viewCount;
    
    if (viewCount !== undefined && viewCount !== null) {
        const viewNum = parseInt(viewCount, 10);
        const isValidNumber = !isNaN(viewNum);
        
        console.log(`✅ View Count Path: videoDetails.viewCount`);
        console.log(`   Raw Value: "${viewCount}" (type: ${typeof viewCount})`);
        
        if (isValidNumber) {
            console.log(`   Parsed Value: ${viewNum.toLocaleString()} views`);
            
            // Edge case detection
            if (isLive && viewNum > 0) {
                console.log(`   ⚠️  LIVE STREAM EDGE CASE: This may be current viewers, not total views`);
                console.log(`   📝 NOTE: After stream ends, this becomes total cumulative views`);
            } else if (viewNum === 0) {
                console.log(`   ⚠️  ZERO VIEWS: Brand new video or pre-premiere state`);
            } else if (viewNum < 100 && !isLive) {
                console.log(`   ℹ️  Low view count (< 100): Recent upload or unlisted/private`);
            }
            
            results.fields.viewCount = {
                value: viewNum,
                formatted: viewNum.toLocaleString(),
                raw: viewCount,
                path: 'videoDetails.viewCount',
                validation: 'PASS',
                notes: isLive ? 'Live stream - may represent current viewers' : 'Total cumulative views'
            };
        } else {
            console.log(`   ❌ PARSE ERROR: Cannot convert "${viewCount}" to number`);
            
            results.fields.viewCount = {
                value: viewCount,
                path: 'videoDetails.viewCount',
                validation: 'ERROR',
                notes: 'viewCount exists but cannot parse to integer'
            };
        }
    } else {
        console.log('ℹ️  View Count NOT FOUND or NULL');
        console.log('   Expected: videoDetails.viewCount (string number)');
        console.log('   ⚠️  This is UNUSUAL - most videos have viewCount');
        console.log('   Possible causes: Premiere not started, age-restricted, private/unlisted');
        
        results.fields.viewCount = {
            value: null,
            path: 'videoDetails.viewCount',
            validation: 'NULL',
            notes: 'viewCount missing (unusual - check if premiere/age-restricted)'
        };
    }
    
    // ========================================================================
    // EDGE CASE ANALYSIS
    // ========================================================================
    console.log('\n' + '='.repeat(80));
    console.log('EDGE CASE ANALYSIS');
    console.log('='.repeat(80));
    
    const edgeCases = [];
    
    // Edge Case 1: Live Stream
    if (isLive) {
        edgeCases.push('🔴 LIVE STREAM: viewCount may represent current viewers during broadcast');
        console.log('\n🔴 LIVE STREAM DETECTED:');
        console.log('   - viewCount during broadcast = current concurrent viewers');
        console.log('   - viewCount after broadcast ends = total cumulative views');
        console.log('   - lengthSeconds = 0 or current elapsed time');
    }
    
    // Edge Case 2: YouTube Short
    if (isShort) {
        edgeCases.push('📱 YOUTUBE SHORT: May have limited metadata');
        console.log('\n📱 YOUTUBE SHORT DETECTED:');
        console.log('   - Same extraction paths as standard videos');
        console.log('   - Duration typically < 60 seconds');
        console.log('   - All Priority 1-3 fields should be available');
    }
    
    // Edge Case 3: Missing Keywords
    if (results.fields.tags?.validation === 'NULL') {
        edgeCases.push('🏷️  NO TAGS: Common for videos, AI can generate from title/description');
        console.log('\n🏷️  NO TAGS FOUND:');
        console.log('   - Many creators don\'t add tags (YouTube de-emphasized them in 2021)');
        console.log('   - AI can generate relevant tags from title + description analysis');
        console.log('   - Not a blocker for video entry creation');
    }
    
    // Edge Case 4: Missing Category
    if (results.fields.category?.validation === 'NULL') {
        edgeCases.push('📂 NO CATEGORY: Some videos lack category, AI can infer');
        console.log('\n📂 NO CATEGORY FOUND:');
        console.log('   - Category assignment is optional for creators');
        console.log('   - AI can infer category from content/title/description');
        console.log('   - Not a blocker for video entry creation');
    }
    
    // Edge Case 5: Zero or Low Views
    if (results.fields.viewCount?.value === 0) {
        edgeCases.push('👁️  ZERO VIEWS: Brand new video or pre-premiere');
        console.log('\n👁️  ZERO VIEWS DETECTED:');
        console.log('   - Video just uploaded or premiere not started');
        console.log('   - viewCount will update as views accumulate');
        console.log('   - Not a blocker - valid state for new content');
    }
    
    // ========================================================================
    // SUMMARY
    // ========================================================================
    console.log('\n' + '='.repeat(80));
    console.log('VALIDATION SUMMARY');
    console.log('='.repeat(80));
    
    const passCount = Object.values(results.fields).filter(f => f.validation === 'PASS').length;
    const nullCount = Object.values(results.fields).filter(f => f.validation === 'NULL').length;
    const totalCount = Object.keys(results.fields).length;
    
    console.log(`\nResults: ${passCount}/${totalCount} fields populated`);
    console.log(`Null fields: ${nullCount}/${totalCount} (expected for non-critical Priority 3)`);
    
    Object.entries(results.fields).forEach(([fieldName, data]) => {
        const icon = data.validation === 'PASS' ? '✅' : 
                     data.validation === 'NULL' ? 'ℹ️' : 
                     data.validation === 'UNUSUAL' ? '⚠️' : '❌';
        console.log(`${icon} ${fieldName}: ${data.validation} - ${data.notes}`);
    });
    
    if (edgeCases.length > 0) {
        console.log('\n🔍 Edge Cases Detected:');
        edgeCases.forEach(ec => console.log(`   ${ec}`));
    } else {
        console.log('\n✅ No edge cases detected - standard video with typical metadata');
    }
    
    console.log('\n' + '-'.repeat(80));
    console.log('NULL HANDLING STRATEGY');
    console.log('-'.repeat(80));
    console.log('Priority 3 fields are NON-CRITICAL:');
    console.log('✅ tags = null → AI generates from title + description');
    console.log('✅ category = null → AI infers from content analysis');
    console.log('✅ viewCount = null → Omit from entry (rare edge case)');
    console.log('✅ viewCount = 0 → Valid state (new video), store as-is');
    console.log('\nExtraction should SUCCEED even if all Priority 3 fields are null');
    
    console.log('\n' + '-'.repeat(80));
    console.log('PERFORMANCE ESTIMATE');
    console.log('-'.repeat(80));
    console.log('All Priority 3 fields: < 10ms (simple property access)');
    console.log('Cumulative (Priority 1 + 2 + 3): < 40ms (well under 1000ms target)');
    
    console.log('\n' + '='.repeat(80));
    console.log('EXPORT DATA (copy from window.priority3TestData)');
    console.log('='.repeat(80));
    
    // Export results to window for easy copy
    window.priority3TestData = results;
    
    console.log('\nTo export results:');
    console.log('1. Type: copy(JSON.stringify(window.priority3TestData, null, 2))');
    console.log('2. Paste into research documentation');
    console.log('\nOr access directly: window.priority3TestData');
    
    console.log('\n' + '-'.repeat(80));
    console.log('TESTING RECOMMENDATIONS');
    console.log('-'.repeat(80));
    console.log('To test edge cases, run this script on:');
    console.log('1. 🔴 Live stream (during and after broadcast)');
    console.log('2. 📱 YouTube Short (< 60 seconds)');
    console.log('3. 🆕 Brand new video (< 1 hour old)');
    console.log('4. 🔒 Age-restricted video (if accessible)');
    console.log('5. 🔗 Unlisted video (if you have link)');
    console.log('6. 🏷️  Video without tags (common)');
    console.log('7. 📂 Video without category (less common)');
    
    return results;
})();
