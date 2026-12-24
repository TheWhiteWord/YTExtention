// Standalone P1 verification — mirrors the REAL SaveTab save logic (handlePreviewSave),
// not the preview-modal input object. Confirms the plumbing fix carries transcript + completed
// insights into the save payload so the post-save auto-call guard does NOT fire.
// Run: node research/verifications/013-spec-root-cause/verify-013-p1.mjs
// NOT part of the test suite.

// Reproduce the edited handlePreviewSave aiInsights construction (SaveTab.js ~345)
function buildAIInsights(data, videoData) {
  const previewInsights = videoData?.aiInsights || {};
  return {
    summary: data.summary || previewInsights.summary || '',
    suggestedCategory: data.suggestedCategory || previewInsights.suggestedCategory || null,
    generatedTags: data.generatedTags || previewInsights.generatedTags || [],
    confidence: data.confidence || previewInsights.confidence || 0,
    ollamaModel: data.ollamaModel || previewInsights.ollamaModel || null,
    processingStatus: data.processingStatus || previewInsights.processingStatus || 'pending',
    lastProcessed: data.lastProcessed || previewInsights.lastProcessed || null,
    promptVersion: data.promptVersion || previewInsights.promptVersion || null
  };
}

// Reproduce saveData.metadata.transcript (SaveTab.js:375)
function buildTranscript(sourceData, videoData) {
  return sourceData.transcript || videoData?.transcript || null;
}

let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };

// ---- Scenario A: BEFORE fix (preview only updated modal display, videoData.aiInsights unset) ----
const videoDataBefore = { transcript: [{ text: 'hello' }] };  // transcript set, but aiInsights NOT persisted
const dataBefore = {                                  // getData() returns modal fields; summary empty if not typed
  summary: '', processingStatus: undefined, metadata: { transcript: undefined }
};
const aiBefore = buildAIInsights(dataBefore, videoDataBefore);
ok('A: summary falls back to videoData.aiInsights (empty) -> summary empty', aiBefore.summary === '');
ok("A: processingStatus falls back to 'pending' (videoData.aiInsights unset)", aiBefore.processingStatus === 'pending');
// transformer forces 'offline' on empty summary -> guard (processingStatus !== 'complete') FIRES
ok('A: guard would FIRE (status pending/offline != complete) -> clobber', aiBefore.processingStatus !== 'complete');

// ---- Scenario B: AFTER fix (generatePreviewInsights sets this.videoData.aiInsights = response.insights) ----
const videoDataAfter = {
  transcript: [{ text: 'hello' }],
  aiInsights: { summary: 'This video explains hello world.', processingStatus: 'complete', confidence: 0.9 }
};
const dataAfter = { summary: '', processingStatus: undefined, metadata: { transcript: undefined } }; // modal unchanged
const aiAfter = buildAIInsights(dataAfter, videoDataAfter);
ok('B: summary carried from videoData.aiInsights', aiAfter.summary.includes('hello world'));
ok("B: processingStatus carried as 'complete'", aiAfter.processingStatus === 'complete');
ok('B: transcript carried via saveData fallback', buildTranscript(dataAfter.metadata, videoDataAfter) !== null);
// guard now false -> post-save auto-call skipped
ok('B: guard does NOT fire (status complete) -> no silent clobber', aiAfter.processingStatus === 'complete');

// ---- Scenario C: user edited the summary in the modal (data.summary present) wins over preview ----
const videoDataC = { transcript: [{ text: 'x' }], aiInsights: { summary: 'preview summary', processingStatus: 'complete' } };
const dataC = { summary: 'MY edited summary', processingStatus: undefined, metadata: { transcript: undefined } };
const aiC = buildAIInsights(dataC, videoDataC);
ok('C: user-edited summary wins', aiC.summary === 'MY edited summary');
ok("C: processingStatus still 'complete' from preview", aiC.processingStatus === 'complete');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
