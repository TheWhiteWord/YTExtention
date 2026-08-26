/**
 * Unit test: youtubeTranscriptSource (spec 011, Phase 1)
 *
 * Verifies the ms->s segment mapping and the junk-free guard. We stub the vendored
 * library's `YoutubeTranscript.fetchTranscript` (no network). This is the regression
 * test for the "youtube youtube youtube" symptom — a transcript of repeated UI
 * strings must never pass through.
 */

import { YoutubeTranscript, YoutubeTranscriptDisabledError } from '../../../../services/transcript/vendored/youtube-transcript.js';
import { fetchTranscriptSegments } from '../../../../services/transcript/youtubeTranscriptSource.js';
import { TranscriptNotAvailableError } from '../../../../services/TranscriptExtractor.js';

// Stub the (statically imported) library's fetch so we never hit the network.
const realFetch = YoutubeTranscript.fetchTranscript;
let mockImpl = null;
YoutubeTranscript.fetchTranscript = (videoId, config) => mockImpl(videoId, config);

function setMock(segments) { mockImpl = async () => segments; }
function setMockThrow(err) { mockImpl = async () => { throw err; }; }

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (!cond) { failed++; console.error('  ✗ ' + msg); throw new Error(msg); }
  passed++; console.log('  ✓ ' + msg);
}

async function run() {
  // --- ms -> s mapping ---
  setMock([
    { text: 'Hello world', duration: 1680, offset: 1360, lang: 'en' },
    { text: 'Second line', duration: 3240, offset: 18640, lang: 'en' }
  ]);
  const r = await fetchTranscriptSegments('dQw4w9WgXcQ');
  assert(r.segments.length === 2, 'returns both segments');
  assert(Math.abs(r.segments[0].start - 1.36) < 1e-6, 'start mapped ms->s (1.36)');
  assert(Math.abs(r.segments[0].end - (1.36 + 1.68)) < 1e-6, 'end = start + dur/1000');
  assert(r.segments[0].text === 'Hello world', 'text preserved');
  assert(r.language === 'en', 'language passed through');
  console.log('✓ ms->s mapping correct');

  // --- junk guard: repeated "youtube" must throw not-available ---
  setMock([
    { text: 'YouTube', duration: 1000, offset: 0, lang: 'en' },
    { text: 'youtube', duration: 1000, offset: 1000, lang: 'en' }
  ]);
  let threw = false;
  try { await fetchTranscriptSegments('dQw4w9WgXcQ'); }
  catch (e) { threw = e instanceof TranscriptNotAvailableError; }
  assert(threw, 'junk-only transcript throws TranscriptNotAvailableError (regression guard)');
  console.log('✓ junk-free guard works');

  // --- empty segments -> not available ---
  setMock([]);
  threw = false;
  try { await fetchTranscriptSegments('dQw4w9WgXcQ'); }
  catch (e) { threw = e instanceof TranscriptNotAvailableError; }
  assert(threw, 'empty result throws TranscriptNotAvailableError');
  console.log('✓ empty result handled');

  // --- library "disabled" error -> TranscriptNotAvailableError ---
  setMockThrow(new YoutubeTranscriptDisabledError('abc'));
  threw = false;
  try { await fetchTranscriptSegments('abc'); }
  catch (e) { threw = e instanceof TranscriptNotAvailableError; }
  assert(threw, 'library DisabledError maps to TranscriptNotAvailableError');
  console.log('✓ disabled -> not-available');

  // --- invalid video id -> not available ---
  threw = false;
  try { await fetchTranscriptSegments('bad'); }
  catch (e) { threw = e instanceof TranscriptNotAvailableError; }
  assert(threw, 'invalid video id throws TranscriptNotAvailableError');
  console.log('✓ invalid id handled');

  // restore real fetch (cleanliness)
  YoutubeTranscript.fetchTranscript = realFetch;

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch(e => { console.error('TEST ERROR:', e.message); process.exit(1); });
