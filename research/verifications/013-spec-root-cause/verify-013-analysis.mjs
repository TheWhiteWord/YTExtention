// Standalone verification of Spec 013 root-cause analysis.
// Run: node research/verifications/013-spec-root-cause/verify-013-analysis.mjs
// NOT part of the test suite. Confirms, against the real PreviewDataTransformer:
//  - current SaveTab payload shape -> transformed.transcript === null, status 'pending' -> clobber fires
//  - fixed payload shape (transcript + completed insights) -> transformed.transcript set, status 'complete' -> clobber skipped
import { PreviewDataTransformer } from '../../../lib/PreviewDataTransformer.js';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const tf = new PreviewDataTransformer();
let pass = 0, fail = 0;
const ok = (name, cond) => { (cond ? pass++ : fail++); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); };

// ---- Fixture A: what SaveTab.js currently sends (SaveTab.js:235-259) ----
const currentSavePayload = {
  metadata: {
    youtubeId: 'vid123', title: 'My Video', channelTitle: 'Chan',
    canonicalUrl: 'x', publishedAt: '2026', durationSeconds: 100, thumbnailUrl: 'y'
    // NOTE: no transcript, no chapters  (SaveTab omits these)
  },
  userInputs: { collections: ['c1'], tags: [], notes: '' },
  aiInsights: { summary: '', suggestedCategory: null, generatedTags: [], confidence: 0, processingStatus: 'pending' }
};

// ---- Fixture B: the FIXED shape (transcript + completed insights plumbed through) ----
const fixedSavePayload = {
  metadata: {
    youtubeId: 'vid123', title: 'My Video', channelTitle: 'Chan',
    canonicalUrl: 'x', publishedAt: '2026', durationSeconds: 100, thumbnailUrl: 'y',
    transcript: [{ start: 0, end: 5, text: 'hello world' }],   // from this.videoData.transcript
    chapters: [{ start: 0, end: 100, title: 'Intro' }]
  },
  userInputs: { collections: ['c1'], tags: [], notes: '' },
  aiInsights: {
    summary: 'This video explains hello world.', suggestedCategory: null,
    generatedTags: [], confidence: 0.9, processingStatus: 'complete', ollamaModel: 'm'
  }
};

const A = tf.transform(currentSavePayload);
const B = tf.transform(fixedSavePayload);

// Assert the plumbing gap is real.
// NOTE: _transformAIInsights Case 2 forces processingStatus:'offline' when summary is falsy
// (overwriting SaveTab's hardcoded 'pending'). Guard at 1293 keys off !== 'complete'.
ok('A: transformed.transcript is null (plumbing gap)', A.transcript === null);
ok("A: transformed.aiInsights.processingStatus === 'offline' (transformer forces it; guard sees != complete)",
  A.aiInsights.processingStatus === 'offline');
ok('A: transformed.aiInsights.summary is null (Case 2)', A.aiInsights.summary === null);

// Assert the fix carries transcript + completed insights through
ok('B: transformed.transcript carried through', Array.isArray(B.transcript) && B.transcript.length === 1);
ok('B: transformed.chapters carried through', Array.isArray(B.chapters) && B.chapters.length === 1);
ok("B: transformed.aiInsights.processingStatus === 'complete'", B.aiInsights.processingStatus === 'complete');
ok('B: transformed.aiInsights.summary present', B.aiInsights.summary.includes('hello world'));

// Replicate the background.js:1293 guard exactly
const guardFires = (t) => t.aiInsights?.processingStatus !== 'complete';
ok("A: guard (1293) FIRES (status 'offline' != 'complete') -> processVideoWithAI runs -> clobber", guardFires(A) === true);
ok('B: guard (1293) does NOT fire -> processVideoWithAI skipped', guardFires(B) === false);

// Confirm processVideoWithAI no longer builds a title-only prompt (P3) — read real source
const bg = readFileSync(join(repoRoot, 'background.js'), 'utf8');
ok('processVideoWithAI: title-only prompt removed', !bg.includes('Analyze this YouTube video'));
ok('processVideoWithAI: routes through Summarizer.generateSummary', bg.includes('this.summarizer.generateSummary'));
ok('processVideoWithAI: surfaces failure via aiStatusManager error status', bg.includes("status: 'error'") && bg.includes('Summarization failed'));
ok('processVideoWithAI: no leftover result.content reference', !bg.includes('result.content.substring'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
