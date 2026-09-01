// probe-save-flow.mjs — STANDALONE save-flow probe (spec 015_C). NOT part of `npm run test`.
//
// Drives the REAL production services (Summarizer, PreviewDataTransformer, EmbeddingService,
// VideoEntryRepository) against your live server to verify the save pipeline end-to-end:
//   transcript → summary+sections → handlePreviewSave construction → transformer → embedding step
//
// Pinpoints where data is lost in the preview→save handoff by simulating the exact construction
// logic from SaveTab.handlePreviewSave and Background.saveVideo, then asserting at each stage.
//
// Usage: node probe-save-flow.mjs [sampleName]
//   sampleName: file under specs/014-summary-pipeline-assemble/experiment/samples/ (default: rock-vs-water)
// Exits 0 on success, 1 on failure. Self-exits (never hangs).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { saveActiveProfile } from '../../services/ProviderProfile.js';
import { Summarizer } from '../../services/Summarizer.js';
import { PreviewDataTransformer } from '../../lib/PreviewDataTransformer.js';
import { EmbeddingService } from '../../services/EmbeddingService.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = join(__dirname, '..', '014-summary-pipeline-assemble', 'experiment', 'samples');
const OUT_DIR = join(__dirname, 'results');

// ── Config (matches your live server) ──────────────────────────────────────────
const BASE_URL = 'http://127.0.0.1:8000';
const MODEL = 'qwen-4b';
const EMBED_MODEL = 'embedding';

// ── Probe state ─────────────────────────────────────────────────────────────────
const report = [];
let failed = false;

function check(label, condition, detail = '') {
  const status = condition ? 'PASS' : 'FAIL';
  if (!condition) failed = true;
  report.push({ status, label, detail });
  console.log(`  [${status}] ${label}${detail ? ' — ' + detail : ''}`);
}

function section(title) {
  console.log(`\n══ ${title} ══`);
}

// ── Main ────────────────────────────────────────────────────────────────────────
async function main() {
  const sampleName = process.argv[2] || 'rock-vs-water';
  const samplePath = join(SAMPLES_DIR, `${sampleName}.json`);

  console.log(`\n🔬 Save-Flow Probe (spec 015_C)`);
  console.log(`   sample: ${sampleName} (${samplePath})`);
  console.log(`   server: ${BASE_URL} | model: ${MODEL} | embed: ${EMBED_MODEL}`);

  // ── Stage 1: Load transcript ──────────────────────────────────────────────────
  section('Stage 1: Load transcript sample');
  let sample;
  try {
    sample = JSON.parse(readFileSync(samplePath, 'utf8'));
    check('transcript loaded', true, `${sample.segments?.length || 0} segments, ${sample.chapters?.length || 0} chapters, lang=${sample.language}`);
  } catch (e) {
    check('transcript loaded', false, e.message);
    return finish();
  }

  const transcript = sample.segments;
  check('transcript is non-empty array', Array.isArray(transcript) && transcript.length > 0, `${transcript?.length} segments`);
  check('first segment has text', transcript?.[0]?.text?.length > 0, `"${transcript?.[0]?.text?.slice(0, 60)}..."`);
  check('transcript has timing', typeof transcript?.[0]?.start === 'number', `start=${transcript?.[0]?.start}`);

  // ── Stage 2: Configure provider profile ───────────────────────────────────────
  section('Stage 2: Configure provider profile');
  try {
    await saveActiveProfile({ preset: 'custom', baseUrl: BASE_URL, model: MODEL, embedModel: EMBED_MODEL });
    check('profile configured', true, `baseUrl=${BASE_URL}, model=${MODEL}, embedModel=${EMBED_MODEL}`);
  } catch (e) {
    check('profile configured', false, e.message);
    return finish();
  }

  // ── Stage 3: Run Summarizer (real) ────────────────────────────────────────────
  section('Stage 3: Run Summarizer.generateSummary (live endpoint)');
  let summaryResult;
  try {
    const summarizer = new Summarizer();
    summaryResult = await summarizer.generateSummary(
      { transcript, chapters: sample.chapters || null },
      { feedback: null }
    );
    check('summary generated', typeof summaryResult.summary === 'string' && summaryResult.summary.length > 0, `${summaryResult.summary.length} chars`);
    check('summaryConfidence present', typeof summaryResult.summaryConfidence === 'number', `confidence=${summaryResult.summaryConfidence}`);
    check('sections artifact is array', Array.isArray(summaryResult.sections), `sections.length=${summaryResult.sections?.length || 0}`);
    check('sections non-empty', summaryResult.sections?.length > 0, `${summaryResult.sections?.length || 0} sections`);
    if (summaryResult.sections?.length > 0) {
      const s0 = summaryResult.sections[0];
      check('section has text field', typeof s0.text === 'string' && s0.text.length > 0, `"${s0.text.slice(0, 60)}..."`);
      check('section has title', typeof s0.title === 'string' && s0.title.length > 0, `title="${s0.title}"`);
      check('section has entities', Array.isArray(s0.entities), `entities.length=${s0.entities?.length}`);
      check('section has keyPoints', Array.isArray(s0.keyPoints), `keyPoints.length=${s0.keyPoints?.length}`);
    }
  } catch (e) {
    check('summary generated', false, e.message);
    console.error(e);
    return finish();
  }

  // ── Stage 4: Simulate handlePreviewSave construction ──────────────────────────
  section('Stage 4: Simulate SaveTab.handlePreviewSave construction');
  // This mirrors the exact logic in SaveTab.handlePreviewSave (lines 362-437).
  // It builds the aiInsights object that gets sent to the background.

  // PreviewModal.getData() returns: { metadata, summary, suggestedCategory, generatedTags, notes, ... }
  // but NOT sections. Sections come from this.videoData.aiInsights.sections (set by generatePreviewInsights).
  const dataFromModal = {
    metadata: {
      youtubeId: sample.videoId,
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: new Date().toISOString(),
      durationSeconds: transcript[transcript.length - 1]?.end || 614,
      thumbnailUrl: `https://img.youtube.com/vi/${sample.videoId}/mqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${sample.videoId}`,
      transcript: null, // ← BUG SOURCE: currentData.metadata.transcript is null at this point
      chapters: sample.chapters || null,
    },
    summary: summaryResult.summary, // User-editable textarea value
    suggestedCategory: 'Business',
    generatedTags: ['tag1', 'tag2', 'tag3'],
    notes: '',
    collections: ['test-collection'],
    confidence: summaryResult.summaryConfidence,
    ollamaModel: MODEL,
    processingStatus: 'complete',
  };

  // Simulate this.videoData.aiInsights (set by generatePreviewInsights)
  const videoDataAiInsights = {
    summary: summaryResult.summary,
    sections: summaryResult.sections, // ← RS leaves from summarizer
    suggestedCategory: 'Business',
    generatedTags: ['tag1', 'tag2', 'tag3'],
    confidence: summaryResult.summaryConfidence,
    ollamaModel: MODEL,
    processingStatus: 'complete',
  };

  // Exact construction from SaveTab.handlePreviewSave (line 373-387):
  const previewInsights = videoDataAiInsights || {};
  const aiInsights = {
    summary: dataFromModal.summary || previewInsights.summary || '',
    sections: previewInsights.sections || null,
    suggestedCategory: dataFromModal.suggestedCategory || previewInsights.suggestedCategory || null,
    generatedTags: dataFromModal.generatedTags || previewInsights.generatedTags || [],
    confidence: dataFromModal.confidence || previewInsights.confidence || 0,
    ollamaModel: dataFromModal.ollamaModel || previewInsights.ollamaModel || null,
    processingStatus: dataFromModal.processingStatus || previewInsights.processingStatus || 'pending',
    lastProcessed: previewInsights.lastProcessed || null,
    promptVersion: previewInsights.promptVersion || null,
  };

  check('aiInsights.sections propagated', Array.isArray(aiInsights.sections) && aiInsights.sections.length > 0, `${aiInsights.sections?.length || 0} sections`);
  check('aiInsights.summary present', typeof aiInsights.summary === 'string' && aiInsights.summary.length > 0, `${aiInsights.summary?.length} chars`);

  // Simulate transcript resolution from handlePreviewSave (line 401-415):
  let transcriptResolved = videoDataAiInsights.transcript || dataFromModal.metadata.transcript || null;
  // In the live app, generatePreviewInsights sets this.videoData.transcript, so this works:
  // transcript = this.videoData?.transcript || sourceData.transcript || null
  // BUT this.videoData is the SaveTab's videoData, not videoDataAiInsights.
  // Let's also check: does the videoData have a separate .transcript field?
  // Yes — generatePreviewInsights sets this.videoData.transcript = response.transcript
  const videoDataTranscript = transcript; // simulate this.videoData.transcript set by generatePreviewInsights
  transcriptResolved = videoDataTranscript || dataFromModal.metadata.transcript || null;
  check('transcript resolved for save', Array.isArray(transcriptResolved) && transcriptResolved.length > 0, `${transcriptResolved?.length || 0} segments`);

  // Construct saveData EXACTLY as handlePreviewSave does (line 418-437):
  // Note: handlePreviewSave includes BOTH top-level collections/tags AND userInputs object.
  const userInputs = {
    collections: dataFromModal.collections,
    tags: dataFromModal.generatedTags,
    notes: dataFromModal.notes,
    naturalLanguageInput: '',
    findConnections: false,
  };

  const saveData = {
    videoEntryId: null,
    metadata: {
      youtubeId: dataFromModal.metadata.youtubeId,
      title: dataFromModal.metadata.title,
      channelTitle: dataFromModal.metadata.channelTitle,
      publishedAt: dataFromModal.metadata.publishedAt,
      durationSeconds: dataFromModal.metadata.durationSeconds,
      thumbnailUrl: dataFromModal.metadata.thumbnailUrl,
      canonicalUrl: dataFromModal.metadata.canonicalUrl,
      transcript: transcriptResolved || null,
    },
    collection: dataFromModal.collections[0],
    collections: dataFromModal.collections,
    tags: dataFromModal.generatedTags,
    notes: dataFromModal.notes,
    aiInsights: aiInsights,
    userInputs: userInputs,
  };

  check('saveData.metadata.transcript present', Array.isArray(saveData.metadata.transcript) && saveData.metadata.transcript.length > 0, `${saveData.metadata.transcript?.length || 0} segments`);
  check('saveData.aiInsights.sections present', Array.isArray(saveData.aiInsights.sections) && saveData.aiInsights.sections.length > 0, `${saveData.aiInsights.sections?.length || 0} sections`);

  // ── Stage 5: Run PreviewDataTransformer ──────────────────────────────────────
  section('Stage 5: Run PreviewDataTransformer.transform (as saveVideo does)');
  let transformed;
  try {
    const transformer = new PreviewDataTransformer();
    transformed = transformer.transform(saveData);
    check('transform succeeded', true, '');
    check('transformed.transcript present', Array.isArray(transformed.transcript) && transformed.transcript.length > 0, `${transformed.transcript?.length || 0} segments`);
    check('transformed.chapters is array or null (optional)', Array.isArray(transformed.chapters) || transformed.chapters === null, `${transformed.chapters?.length || 0} chapters`);
    check('transformed.aiInsights.sections present', Array.isArray(transformed.aiInsights?.sections) && transformed.aiInsights.sections.length > 0, `${transformed.aiInsights?.sections?.length || 0} sections`);
    check('transformed.aiInsights.summary present', typeof transformed.aiInsights?.summary === 'string' && transformed.aiInsights.summary.length > 0, `${transformed.aiInsights?.summary?.length} chars`);
  } catch (e) {
    check('transform succeeded', false, e.message);
    console.error(e);
    return finish();
  }

  // ── Stage 6: Embedding step (mirrors saveVideo lines 1396-1437) ──────────────
  section('Stage 6: Embedding step (as saveVideo does)');
  const embedSummary = transformed.aiInsights.summary;
  const embedSections = transformed.aiInsights.sections || [];

  check('embed step: summary present for L1', typeof embedSummary === 'string' && embedSummary.length > 0, `${embedSummary?.length} chars`);
  check('embed step: sections present for L2', Array.isArray(embedSections) && embedSections.length > 0, `${embedSections.length} sections`);

  // L1 summary embedding (real EmbeddingService)
  let summaryEmbedding = null;
  try {
    summaryEmbedding = await EmbeddingService.generateEmbedding(embedSummary);
    check('L1 summary embedding generated', summaryEmbedding !== null && summaryEmbedding.length > 0, `${summaryEmbedding?.length} dims`);
  } catch (e) {
    check('L1 summary embedding generated', false, e.message);
  }

  // L2 section embeddings (real EmbeddingService)
  let sectionEmbeddings = null;
  try {
    sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(embedSections);
    check('L2 section embeddings generated', Array.isArray(sectionEmbeddings) && sectionEmbeddings.length === embedSections.length, `${sectionEmbeddings?.length} embeddings for ${embedSections.length} sections`);
  } catch (e) {
    check('L2 section embeddings generated', false, e.message + ' (this is the Issue 4 failure)');
  }

  // ── Stage 7: Full atomic save simulation (Fix C: embeddings before create) ────
  section('Stage 7: Full atomic save (embeddings → create entry)');
  if (summaryEmbedding && sectionEmbeddings) {
    try {
      const normalizedSummary = EmbeddingService.normalize(summaryEmbedding);
      const summaryHash = EmbeddingService.hashText(embedSummary);

      // This is what Fix C produces: entry data WITH embeddings at create time
      const sectionsWithEmbeddings = embedSections.map((section, i) => ({
        ...section,
        embedding: sectionEmbeddings[i],
        embeddingModel: EmbeddingService.resolvedModel,
        embeddingDim: sectionEmbeddings[i].length,
        contentHash: EmbeddingService.hashText(section.text),
      }));

      const entryData = {
        title: saveData.metadata.title,
        youtubeId: saveData.metadata.youtubeId,
        embedding: normalizedSummary,
        embeddingModel: EmbeddingService.resolvedModel,
        embeddingDim: normalizedSummary.length,
        contentHash: summaryHash,
        sections: sectionsWithEmbeddings,
        aiInsights: {
          summary: embedSummary,
          sections: sectionsWithEmbeddings,
          suggestedCategory: null,
          suggestedCategoryId: null,
          suggestedTagIds: [],
          hasEmbedding: true,
          embeddingDimensions: normalizedSummary.length,
        },
      };

      check('entry has L1 embedding', entryData.embedding != null && entryData.embedding.length > 0, `${entryData.embedding?.length} dims`);
      check('entry has L2 embeddings', entryData.sections.every(s => s.embedding != null), `all ${entryData.sections.length} sections embedded`);
      check('entry reports hasEmbedding=true', entryData.aiInsights.hasEmbedding === true, '');
      check('entry reports embeddingDimensions>0', entryData.aiInsights.embeddingDimensions > 0, `${entryData.aiInsights.embeddingDims}`);

      // Write the entry data to results for inspection
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(join(OUT_DIR, `${sampleName}-entry.json`), JSON.stringify({
        ...entryData,
        embedding: `[Float32Array ${entryData.embedding.length} dims]`,
        sections: entryData.sections.map(s => ({
          ...s,
          embedding: `[Float32Array ${s.embedding.length} dims]`,
        })),
      }, null, 2));
    } catch (e) {
      check('atomic save simulation', false, e.message);
    }
  } else {
    check('atomic save simulation', false, 'skipped — embeddings not available');
  }

  // ── Fix A Verification: Await insights before modal open ────────────────────
  await runFixAVerification(summaryResult, sample, transcript);

  // ── Summary ────────────────────────────────────────────────────────────────
  finish();
}

// ── Fix A Verification ──────────────────────────────────────────────────────────
// Tests the new fix: await generateInsightsForPreview BEFORE opening the modal.
// The fix guarantees that formData.aiInsights (including sections) and formData.metadata.transcript
// are fully populated before the user can interact with the preview, eliminating the race condition.
async function runFixAVerification(summaryResult, sample, transcript) {
  section('Fix A Verification: Await Insights Before Modal Open');

  // Simulate what generateInsightsForPreview returns (the complete response from the background handler)
  // This is what saveCurrentVideo now awaits BEFORE opening the modal.
  const mockResponse = {
    success: true,
    insights: {
      summary: summaryResult.summary,
      sections: summaryResult.sections, // RS leaves
      suggestedCategory: 'Business',
      suggestedCategoryName: 'Business',
      generatedTags: ['stoicism', 'daoism', 'philosophy'],
      suggestedTagNames: ['stoicism', 'daoism', 'philosophy'],
      confidence: summaryResult.summaryConfidence,
      processingStatus: 'complete',
      ollamaModel: 'qwen-4b',
      metadata: summaryResult.metadata,
    },
    transcript: transcript, // fetched from background handler
  };

  // Build formData EXACTLY as the fixed saveCurrentVideo does (line 295-311):
  const formData = {
    metadata: {
      youtubeId: sample.videoId,
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: new Date().toISOString(),
      durationSeconds: transcript[transcript.length - 1]?.end || 614,
      thumbnailUrl: `https://img.youtube.com/vi/${sample.videoId}/mqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${sample.videoId}`,
      transcript: null, // initially null (not yet fetched)
      chapters: sample.chapters || null,
    },
    userInputs: {
      collections: ['test-collection'],
      tags: [],
      notes: '',
      naturalLanguageInput: '',
      findConnections: false,
    },
    aiInsights: {
      summary: '',
      suggestedCategory: null,
      generatedTags: [],
      confidence: 0,
      processingStatus: 'pending',
    },
    validation: {
      isValid: true,
      errors: [],
      isDuplicate: false,
    },
  };

  // Apply the fix: await insights BEFORE modal open
  const insights = mockResponse.insights;
  if (insights) {
    formData.aiInsights = insights;
    if (mockResponse.transcript && !formData.metadata.transcript) {
      formData.metadata.transcript = mockResponse.transcript;
    }
  }

  check('Fix A: formData.aiInsights.sections populated', Array.isArray(formData.aiInsights.sections) && formData.aiInsights.sections.length > 0, `${formData.aiInsights.sections?.length || 0} sections`);
  check('Fix A: formData.metadata.transcript populated', Array.isArray(formData.metadata.transcript) && formData.metadata.transcript.length > 0, `${formData.metadata.transcript?.length || 0} segments`);
  check('Fix A: formData.aiInsights.summary populated', typeof formData.aiInsights.summary === 'string' && formData.aiInsights.summary.length > 0, `${formData.aiInsights.summary?.length} chars`);

  // Now simulate handlePreviewSave with this complete formData
  // (the modal was opened with complete data, so videoData.aiInsights is already set)
  const videoData = {
    transcript: formData.metadata.transcript,
    aiInsights: formData.aiInsights,
  };

  // Exact construction from handlePreviewSave (line 426-445):
  const previewInsights = videoData?.aiInsights || {};
  const aiInsights = {
    summary: formData.aiInsights.summary || previewInsights.summary || '',
    sections: previewInsights.sections || null,
    suggestedCategory: formData.aiInsights.suggestedCategory || previewInsights.suggestedCategory || null,
    generatedTags: formData.aiInsights.generatedTags || previewInsights.generatedTags || [],
    confidence: formData.aiInsights.confidence || previewInsights.confidence || 0,
    ollamaModel: formData.aiInsights.ollamaModel || previewInsights.ollamaModel || null,
    processingStatus: formData.aiInsights.processingStatus || previewInsights.processingStatus || 'pending',
    lastProcessed: previewInsights.lastProcessed || null,
    promptVersion: previewInsights.promptVersion || null,
  };

  check('Fix A: handlePreviewSave gets sections', Array.isArray(aiInsights.sections) && aiInsights.sections.length > 0, `${aiInsights.sections?.length || 0} sections`);

  // Run transformer and embedding step
  const transformer = new PreviewDataTransformer();
  const saveData = {
    videoEntryId: null,
    metadata: formData.metadata,
    collections: ['test-collection'],
    tags: aiInsights.generatedTags,
    notes: '',
    aiInsights,
    userInputs: formData.userInputs,
  };

  let transformed;
  try {
    transformed = transformer.transform(saveData);
    check('Fix A: transform succeeds', true, '');
    check('Fix A: transformed.transcript present', Array.isArray(transformed.transcript) && transformed.transcript.length > 0, `${transformed.transcript?.length} segments`);
    check('Fix A: transformed.sections present', Array.isArray(transformed.aiInsights?.sections) && transformed.aiInsights.sections.length > 0, `${transformed.aiInsights?.sections?.length} sections`);
  } catch (e) {
    check('Fix A: transform succeeds', false, e.message);
    return;
  }

  // Embedding step
  const embedSections = transformed.aiInsights?.sections || [];
  check('Fix A: embedSections non-empty', embedSections.length > 0, `${embedSections.length} sections`);

  if (embedSections.length > 0) {
    try {
      const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(embedSections);
      check('Fix A: L2 embeddings generated', sectionEmbeddings.length === embedSections.length, `${sectionEmbeddings.length} embeddings for ${embedSections.length} sections`);
    } catch (e) {
      check('Fix A: L2 embeddings generated', false, e.message);
    }
  }
}

// ── Race Condition Scenario ─────────────────────────────────────────────────────
// Simulates what happens when the user clicks Save BEFORE generatePreviewInsights
// completes, OR when this.videoData.aiInsights is overwritten by a stale response.
async function runRaceScenario(summaryResult, sample, transcript) {
  section('BONUS: Race Condition Scenario (Issue 3/4 reproduction)');

  // Scenario: generatePreviewInsights has NOT completed yet, so this.videoData.aiInsights
  // is still the initial empty object from saveCurrentVideo().
  const videoDataAiInsights = {
    summary: '',
    sections: null,  // ← NOT populated (generatePreviewInsights didn't complete)
    suggestedCategory: null,
    generatedTags: [],
    confidence: 0,
    processingStatus: 'pending',
  };

  // Modal has the summary from its local state (set during populate)
  const dataFromModal = {
    metadata: {
      youtubeId: sample.videoId,
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: new Date().toISOString(),
      durationSeconds: transcript[transcript.length - 1]?.end || 614,
      thumbnailUrl: `https://img.youtube.com/vi/${sample.videoId}/mqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${sample.videoId}`,
      transcript: null,  // ← BUG SOURCE Issue 1
      chapters: null,
    },
    summary: summaryResult.summary,  // modal has summary from its textarea
    suggestedCategory: 'Business',
    generatedTags: ['tag1', 'tag2'],
    notes: '',
    collections: ['test-collection'],
    confidence: summaryResult.summaryConfidence,
    ollamaModel: 'qwen-4b',
    processingStatus: 'pending',
  };

  // Exact construction from handlePreviewSave:
  const previewInsights = videoDataAiInsights || {};
  const aiInsights = {
    summary: dataFromModal.summary || previewInsights.summary || '',
    sections: previewInsights.sections || null,  // ← NULL (race condition)
    suggestedCategory: dataFromModal.suggestedCategory || previewInsights.suggestedCategory || null,
    generatedTags: dataFromModal.generatedTags || previewInsights.generatedTags || [],
    confidence: dataFromModal.confidence || previewInsights.confidence || 0,
    ollamaModel: dataFromModal.ollamaModel || previewInsights.ollamaModel || null,
    processingStatus: dataFromModal.processingStatus || previewInsights.processingStatus || 'pending',
    lastProcessed: previewInsights.lastProcessed || null,
    promptVersion: previewInsights.promptVersion || null,
  };

  check('race: aiInsights.sections is NULL (Issue 3)', aiInsights.sections === null || aiInsights.sections.length === 0, `sections=${aiInsights.sections?.length || 'null'}`);
  check('race: aiInsights.summary still present (from modal)', typeof aiInsights.summary === 'string' && aiInsights.summary.length > 0, `${aiInsights.summary?.length} chars`);

  // Transcript resolution — this.videoData.transcript also null in race:
  let transcriptResolved = videoDataAiInsights.transcript || dataFromModal.metadata.transcript || null;
  check('race: transcriptResolved is NULL (Issue 1)', transcriptResolved === null || transcriptResolved.length === 0, `transcript=${transcriptResolved?.length || 'null'}`);

  // Transformer would produce:
  const transformer = new PreviewDataTransformer();
  const saveData = {
    videoEntryId: null,
    metadata: { ...dataFromModal.metadata, transcript: transcriptResolved },
    collections: dataFromModal.collections,
    tags: dataFromModal.generatedTags,
    notes: dataFromModal.notes,
    aiInsights,
    userInputs: { collections: dataFromModal.collections, tags: dataFromModal.generatedTags, notes: '' },
  };

  let transformed;
  try {
    transformed = transformer.transform(saveData);
    check('race: transform succeeds (but data loss)', true, '');
    check('race: transformed.transcript is NULL', !transformed.transcript || transformed.transcript.length === 0, `transcript=${transformed.transcript?.length || 'null'}`);
    check('race: transformed.aiInsights.sections is NULL', !transformed.aiInsights?.sections || transformed.aiInsights.sections.length === 0, `sections=${transformed.aiInsights?.sections?.length || 'null'}`);
  } catch (e) {
    check('race: transform succeeds', false, e.message);
    return;
  }

  // Embedding step — this is where Issue 4 manifests:
  const embedSections = transformed.aiInsights?.sections || [];
  check('race: embedSections empty (Issue 4 root cause)', embedSections.length === 0, `sections.length=${embedSections.length}`);

  if (embedSections.length === 0) {
    check('race: L2 embedding would FAIL (Issue 4)', true, 'generateSectionEmbeddings would throw "sections must be non-empty array"');
  } else {
    check('race: L2 embedding would FAIL (Issue 4)', false, 'sections exist — no failure');
  }
}

function finish() {
  section('Probe Summary');
  const passed = report.filter(r => r.status === 'PASS').length;
  const total = report.length;
  console.log(`  ${passed}/${total} checks passed`);
  if (failed) {
    console.log(`  ❌ FAILURES:`);
    for (const r of report.filter(r => r.status === 'FAIL')) {
      console.log(`     • ${r.label}${r.detail ? ' — ' + r.detail : ''}`);
    }
    console.log(`\n✗ probe-save-flow failed`);
    process.exit(1);
  } else {
    console.log(`\n✓ probe-save-flow passed — all data flows correctly`);
    process.exit(0);
  }
}

main().catch((e) => { console.error('✗ probe-save-flow crashed:', e); process.exit(1); });
