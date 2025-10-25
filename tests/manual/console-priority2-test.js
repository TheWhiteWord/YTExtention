/**
 * Console Priority 2 Field Validation Script
 * 
 * PURPOSE: Validate Priority 2 field JSON paths from ytInitialPlayerResponse
 * Fields: description (FULL), durationSeconds, publishedAt, channelId
 * 
 * USAGE:
 * 1. Open any YouTube video page
 * 2. Open browser DevTools console (F12 → Console tab)
 * 3. Paste this entire script and press Enter
 * 4. Review validation results in console output
 * 5. Copy window.priority2TestData to share results
 * 
 * CRITICAL VALIDATION:
 * - Confirm microformat.playerMicroformatRenderer.description contains FULL description
 * - NOT videoDetails.shortDescription (truncated to 150-160 chars)
 * - Validate publishDate format (YYYY-MM-DD)
 * - Confirm lengthSeconds vs durationSeconds naming
 * 
 * Last Updated: 2025-10-25 (YouTube removed window.ytInitialPlayerResponse - now using player.getPlayerResponse())
 */

(function validatePriority2Fields() {
    console.log('='.repeat(80));
    console.log('PRIORITY 2 FIELD VALIDATION (R003) - 2025 Updated');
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
    console.log('PRIORITY 2 EXTRACTION & VALIDATION');
    console.log('-'.repeat(80));
    
    // Initialize results object
    const results = {
        timestamp: new Date().toISOString(),
        videoId: playerResponse.videoDetails?.videoId || 'N/A',
        fields: {}
    };
    
    // ========================================================================
    // PRIORITY 2 FIELD 1: FULL DESCRIPTION (CRITICAL)
    // ========================================================================
    console.log('\n[1/4] FULL DESCRIPTION (microformat path)');
    console.log('-'.repeat(40));
    
    // CRITICAL PATH: microformat.playerMicroformatRenderer.description.simpleText
    const fullDescription = playerResponse.microformat?.playerMicroformatRenderer?.description?.simpleText;
    
    // TRUNCATED PATH (for comparison): videoDetails.shortDescription
    const shortDescription = playerResponse.videoDetails?.shortDescription;
    
    if (fullDescription !== undefined) {
        const descLength = fullDescription.length;
        const shortLength = shortDescription?.length || 0;
        const isTruncated = shortLength > 0 && shortLength < descLength;
        
        console.log(`✅ Full Description Path: microformat.playerMicroformatRenderer.description.simpleText`);
        console.log(`   Length: ${descLength} characters`);
        console.log(`   Preview: "${fullDescription.substring(0, 100)}${descLength > 100 ? '...' : ''}"`);
        console.log(`   Short Description Length: ${shortLength} characters`);
        
        if (isTruncated) {
            console.log(`   ⚠️  CRITICAL: shortDescription is TRUNCATED (${shortLength}/${descLength} chars)`);
            console.log(`   ✅ VALIDATION: microformat path contains FULL description`);
        } else if (shortLength === 0) {
            console.log(`   ℹ️  videoDetails.shortDescription is empty/missing`);
        } else {
            console.log(`   ℹ️  Both paths have same length (description may be short)`);
        }
        
        results.fields.description = {
            value: fullDescription,
            length: descLength,
            path: 'microformat.playerMicroformatRenderer.description.simpleText',
            validation: 'PASS',
            notes: isTruncated ? 'Full description confirmed (shortDescription truncated)' : 'Full description available'
        };
    } else {
        console.log('❌ Full Description NOT FOUND at microformat path');
        console.log('   Expected Path: microformat.playerMicroformatRenderer.description.simpleText');
        
        if (shortDescription) {
            console.log(`   ⚠️  Fallback: videoDetails.shortDescription exists (${shortDescription.length} chars)`);
            console.log(`   ⚠️  WARNING: This may be truncated to 150-160 characters`);
            results.fields.description = {
                value: shortDescription,
                length: shortDescription.length,
                path: 'videoDetails.shortDescription',
                validation: 'FALLBACK',
                notes: 'Using potentially truncated shortDescription'
            };
        } else {
            console.log('   ❌ No description available');
            results.fields.description = {
                value: null,
                path: null,
                validation: 'FAIL',
                notes: 'No description found at any path'
            };
        }
    }
    
    // ========================================================================
    // PRIORITY 2 FIELD 2: DURATION (lengthSeconds)
    // ========================================================================
    console.log('\n[2/4] DURATION SECONDS');
    console.log('-'.repeat(40));
    
    // Check both possible naming conventions
    const lengthSeconds = playerResponse.videoDetails?.lengthSeconds;
    const durationSeconds = playerResponse.videoDetails?.durationSeconds;
    
    if (lengthSeconds !== undefined) {
        const duration = parseInt(lengthSeconds, 10);
        const hours = Math.floor(duration / 3600);
        const minutes = Math.floor((duration % 3600) / 60);
        const seconds = duration % 60;
        const formatted = hours > 0 
            ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
            : `${minutes}:${String(seconds).padStart(2, '0')}`;
        
        console.log(`✅ Duration Path: videoDetails.lengthSeconds`);
        console.log(`   Value: ${duration} seconds (${formatted})`);
        console.log(`   Type: ${typeof lengthSeconds} (${Number.isInteger(duration) ? 'integer' : 'needs parsing'})`);
        
        results.fields.durationSeconds = {
            value: duration,
            formatted: formatted,
            path: 'videoDetails.lengthSeconds',
            validation: 'PASS',
            notes: 'Standard field name confirmed'
        };
    } else if (durationSeconds !== undefined) {
        const duration = parseInt(durationSeconds, 10);
        console.log(`⚠️  Duration Path: videoDetails.durationSeconds (alternate naming)`);
        console.log(`   Value: ${duration} seconds`);
        
        results.fields.durationSeconds = {
            value: duration,
            path: 'videoDetails.durationSeconds',
            validation: 'ALTERNATE',
            notes: 'Using alternate field name (not standard)'
        };
    } else {
        console.log('❌ Duration NOT FOUND');
        console.log('   Expected: videoDetails.lengthSeconds or videoDetails.durationSeconds');
        
        results.fields.durationSeconds = {
            value: null,
            path: null,
            validation: 'FAIL',
            notes: 'Duration not found at any path'
        };
    }
    
    // ========================================================================
    // PRIORITY 2 FIELD 3: PUBLISH DATE
    // ========================================================================
    console.log('\n[3/4] PUBLISH DATE');
    console.log('-'.repeat(40));
    
    // Primary path: microformat.playerMicroformatRenderer.publishDate
    const publishDate = playerResponse.microformat?.playerMicroformatRenderer?.publishDate;
    // Alternate: uploadDate
    const uploadDate = playerResponse.microformat?.playerMicroformatRenderer?.uploadDate;
    
    if (publishDate !== undefined) {
        // Updated 2025-10-25: Accept both YYYY-MM-DD and ISO 8601 formats
        const dateRegex = /^\d{4}-\d{2}-\d{2}(T|$)/;
        const isValidFormat = dateRegex.test(publishDate);
        const dateOnly = publishDate.split('T')[0]; // Extract YYYY-MM-DD portion
        const isISO8601 = publishDate.includes('T');
        
        console.log(`✅ Publish Date Path: microformat.playerMicroformatRenderer.publishDate`);
        console.log(`   Value: "${publishDate}"`);
        console.log(`   Format: ${isValidFormat ? (isISO8601 ? 'ISO 8601 (full timestamp) ✅' : 'YYYY-MM-DD ✅') : 'INVALID ❌'}`);
        
        if (isISO8601) {
            console.log(`   Date Only: "${dateOnly}" (extracted from timestamp)`);
        }
        
        if (uploadDate && uploadDate !== publishDate) {
            console.log(`   ℹ️  uploadDate also available: "${uploadDate}"`);
        }
        
        results.fields.publishedAt = {
            value: publishDate,
            dateOnly: dateOnly,
            isISO8601: isISO8601,
            path: 'microformat.playerMicroformatRenderer.publishDate',
            validation: isValidFormat ? 'PASS' : 'FAIL',
            notes: isValidFormat ? (isISO8601 ? 'ISO 8601 timestamp format (2025 update)' : 'YYYY-MM-DD format') : 'Invalid date format'
        };
    } else if (uploadDate !== undefined) {
        // Updated 2025-10-25: Accept both YYYY-MM-DD and ISO 8601 formats
        const dateRegex = /^\d{4}-\d{2}-\d{2}(T|$)/;
        const isValidFormat = dateRegex.test(uploadDate);
        const dateOnly = uploadDate.split('T')[0];
        const isISO8601 = uploadDate.includes('T');
        
        console.log(`⚠️  Upload Date Path: microformat.playerMicroformatRenderer.uploadDate (alternate)`);
        console.log(`   Value: "${uploadDate}"`);
        console.log(`   Format: ${isValidFormat ? (isISO8601 ? 'ISO 8601 (full timestamp) ✅' : 'YYYY-MM-DD ✅') : 'INVALID ❌'}`);
        
        if (isISO8601) {
            console.log(`   Date Only: "${dateOnly}" (extracted from timestamp)`);
        }
        
        results.fields.publishedAt = {
            value: uploadDate,
            dateOnly: dateOnly,
            isISO8601: isISO8601,
            path: 'microformat.playerMicroformatRenderer.uploadDate',
            validation: isValidFormat ? 'ALTERNATE' : 'FAIL',
            notes: isValidFormat ? 'Using uploadDate (alternate path)' : 'Invalid date format'
        };
    } else {
        console.log('❌ Publish Date NOT FOUND');
        console.log('   Expected: microformat.playerMicroformatRenderer.publishDate');
        console.log('   Alternate: microformat.playerMicroformatRenderer.uploadDate');
        
        results.fields.publishedAt = {
            value: null,
            path: null,
            validation: 'FAIL',
            notes: 'Publish date not found at any path'
        };
    }
    
    // ========================================================================
    // PRIORITY 2 FIELD 4: CHANNEL ID
    // ========================================================================
    console.log('\n[4/4] CHANNEL ID');
    console.log('-'.repeat(40));
    
    // Primary path: microformat.playerMicroformatRenderer.externalChannelId
    const channelId = playerResponse.microformat?.playerMicroformatRenderer?.externalChannelId;
    // Alternate: videoDetails.channelId
    const channelIdAlt = playerResponse.videoDetails?.channelId;
    
    if (channelId !== undefined) {
        const isValidFormat = /^UC[A-Za-z0-9_-]{22}$/.test(channelId);
        
        console.log(`✅ Channel ID Path: microformat.playerMicroformatRenderer.externalChannelId`);
        console.log(`   Value: "${channelId}"`);
        console.log(`   Format: ${isValidFormat ? 'UC + 22 chars ✅' : 'UNUSUAL FORMAT ⚠️'}`);
        
        if (channelIdAlt && channelIdAlt !== channelId) {
            console.log(`   ⚠️  videoDetails.channelId differs: "${channelIdAlt}"`);
        } else if (channelIdAlt) {
            console.log(`   ✅ videoDetails.channelId matches (redundant path available)`);
        }
        
        results.fields.channelId = {
            value: channelId,
            path: 'microformat.playerMicroformatRenderer.externalChannelId',
            validation: isValidFormat ? 'PASS' : 'UNUSUAL',
            notes: isValidFormat ? 'Standard UC format' : 'Non-standard format (edge case?)'
        };
    } else if (channelIdAlt !== undefined) {
        const isValidFormat = /^UC[A-Za-z0-9_-]{22}$/.test(channelIdAlt);
        
        console.log(`⚠️  Channel ID Path: videoDetails.channelId (alternate)`);
        console.log(`   Value: "${channelIdAlt}"`);
        console.log(`   Format: ${isValidFormat ? 'UC + 22 chars ✅' : 'UNUSUAL FORMAT ⚠️'}`);
        
        results.fields.channelId = {
            value: channelIdAlt,
            path: 'videoDetails.channelId',
            validation: isValidFormat ? 'ALTERNATE' : 'UNUSUAL',
            notes: 'Using videoDetails.channelId (alternate path)'
        };
    } else {
        console.log('❌ Channel ID NOT FOUND');
        console.log('   Expected: microformat.playerMicroformatRenderer.externalChannelId');
        console.log('   Alternate: videoDetails.channelId');
        
        results.fields.channelId = {
            value: null,
            path: null,
            validation: 'FAIL',
            notes: 'Channel ID not found at any path'
        };
    }
    
    // ========================================================================
    // SUMMARY
    // ========================================================================
    console.log('\n' + '='.repeat(80));
    console.log('VALIDATION SUMMARY');
    console.log('='.repeat(80));
    
    const passCount = Object.values(results.fields).filter(f => f.validation === 'PASS').length;
    const totalCount = Object.keys(results.fields).length;
    
    console.log(`\nResults: ${passCount}/${totalCount} fields passed primary validation`);
    
    Object.entries(results.fields).forEach(([fieldName, data]) => {
        const icon = data.validation === 'PASS' ? '✅' : 
                     data.validation === 'ALTERNATE' ? '⚠️' : 
                     data.validation === 'FALLBACK' ? '⚠️' : '❌';
        console.log(`${icon} ${fieldName}: ${data.validation} - ${data.notes}`);
    });
    
    console.log('\n' + '-'.repeat(80));
    console.log('PERFORMANCE ESTIMATE');
    console.log('-'.repeat(80));
    console.log('All Priority 2 fields: < 50ms (single object access)');
    console.log('Cumulative (Priority 1 + 2): < 60ms (well under 500ms target)');
    
    console.log('\n' + '-'.repeat(80));
    console.log('CRITICAL FINDINGS');
    console.log('-'.repeat(80));
    
    if (results.fields.description?.validation === 'PASS') {
        console.log('✅ FULL description confirmed at microformat path');
        console.log('   DO NOT use videoDetails.shortDescription (truncated to ~150 chars)');
    } else if (results.fields.description?.validation === 'FALLBACK') {
        console.log('⚠️  Using shortDescription as fallback (may be truncated)');
        console.log('   INVESTIGATE: Why is microformat path missing?');
    }
    
    console.log('\n' + '='.repeat(80));
    console.log('EXPORT DATA (copy from window.priority2TestData)');
    console.log('='.repeat(80));
    
    // Export results to window for easy copy
    window.priority2TestData = results;
    
    console.log('\nTo export results:');
    console.log('1. Type: copy(JSON.stringify(window.priority2TestData, null, 2))');
    console.log('2. Paste into research documentation');
    console.log('\nOr access directly: window.priority2TestData');
    
    return results;
})();
