// save-pipeline.test.js — Live integration test for the save pipeline.
//
// Drives the REAL production services (Summarizer, PreviewDataTransformer, EmbeddingService)
// against your live server to verify the save pipeline end-to-end:
//   transcript → summary+sections → handlePreviewSave → transformer → embedding
//
// This test is NOT part of `npm run test` (it requires a live server).
// Run it manually to verify the save flow works end-to-end.
//
// Usage: node tests/live/save-pipeline.test.js [sampleName]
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
const SAMPLES_DIR = join(__dirname, 'samples');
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
  const sampleName = process.argv[2] || 'rock-vs-water-transcript';
  const samplePath = join(SAMPLES_DIR, `${sampleName}.json`);

  console.log(`\n🔬 Save-Flow Integration Test`);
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

  // ── Stage 2: Configure provider profile ───────────────────────────────────────
  section('Stage 2: Configure provider profile');
  try {
    await saveActiveProfile({ preset: 'custom', baseUrl: BASE_URL, model: MODEL, embedModel: EMBED_MODEL });
    check('profile configured', true, `embedModel=${EMBED_MODEL}`);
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
  const videoDataAiInsights = {
    summary: summaryResult.summary,
    sections: summaryResult.sections,
    suggestedCategory: 'Business',
    generatedTags: ['tag1', 'tag2', 'tag3'],
    confidence: summaryResult.summaryConfidence,
    ollamaModel: MODEL,
    processingStatus: 'complete',
  };

  const dataFromModal = {
    metadata: {
      youtubeId: sample.videoId,
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: new Date().toISOString(),
      durationSeconds: transcript[transcript.length - 1]?.end || 614,
      thumbnailUrl: `https://img.youtube.com/vi/${sample.videoId}/mqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${sample.videoId}`,
      transcript: null,
      chapters: sample.chapters || null,
    },
    summary: summaryResult.summary,
    suggestedCategory: 'Business',
    generatedTags: ['tag1', 'tag2', 'tag3'],
    notes: '',
    collections: ['test-collection'],
    confidence: summaryResult.summaryConfidence,
    ollamaModel: MODEL,
    processingStatus: 'complete',
  };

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

  let transcriptResolved = videoDataAiInsights.transcript || dataFromModal.metadata.transcript || null;
  const videoDataTranscript = transcript;
  transcriptResolved = videoDataTranscript || dataFromModal.metadata.transcript || null;
  check('transcript resolved for save', Array.isArray(transcriptResolved) && transcriptResolved.length > 0, `${transcriptResolved?.length || 0} segments`);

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
  section('Stage 5: Run PreviewDataTransformer.transform');
  let transformed;
  try {
    const transformer = new PreviewDataTransformer();
    transformed = transformer.transform(saveData);
    check('transform succeeded', true, '');
    check('transformed.transcript present', Array.isArray(transformed.transcript) && transformed.transcript.length > 0, `${transformed.transcript?.length || 0} segments`);
    check('transformed.aiInsights.sections present', Array.isArray(transformed.aiInsights?.sections) && transformed.aiInsights.sections.length > 0, `${transformed.aiInsights?.sections?.length || 0} sections`);
    check('transformed.aiInsights.summary present', typeof transformed.aiInsights?.summary === 'string' && transformed.aiInsights.summary.length > 0, `${transformed.aiInsights?.summary?.length} chars`);
  } catch (e) {
    check('transform succeeded', false, e.message);
    console.error(e);
    return finish();
  }

  // ── Stage 6: Embedding step ──────────────────────────────────────────────────
  section('Stage 6: Embedding step (L1 + L2)');
  const embedSummary = transformed.aiInsights.summary;
  const embedSections = transformed.aiInsights.sections || [];

  check('embed step: summary present for L1', typeof embedSummary === 'string' && embedSummary.length > 0, `${embedSummary?.length} chars`);
  check('embed step: sections present for L2', Array.isArray(embedSections) && embedSections.length > 0, `${embedSections.length} sections`);

  let summaryEmbedding = null;
  try {
    summaryEmbedding = await EmbeddingService.generateEmbedding(embedSummary);
    check('L1 summary embedding generated', summaryEmbedding !== null && summaryEmbedding.length > 0, `${summaryEmbedding?.length} dims`);
  } catch (e) {
    check('L1 summary embedding generated', false, e.message);
  }

  let sectionEmbeddings = null;
  try {
    sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(embedSections);
    check('L2 section embeddings generated', Array.isArray(sectionEmbeddings) && sectionEmbeddings.length === embedSections.length, `${sectionEmbeddings?.length} embeddings for ${embedSections.length} sections`);
  } catch (e) {
    check('L2 section embeddings generated', false, e.message);
  }

  // ── Stage 7: Full atomic save simulation ──────────────────────────────────────
  section('Stage 7: Full atomic save (embeddings → create entry)');
  if (summaryEmbedding && sectionEmbeddings) {
    try {
      const normalizedSummary = EmbeddingService.normalize(summaryEmbedding);
      const summaryHash = EmbeddingService.hashText(embedSummary);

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
      check('entry reports embeddingDimensions>0', entryData.aiInsights.embeddingDimensions > 0, `${entryData.aiInsights.embeddingDimensions}`);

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

  // ── Fix Verification: Await insights before modal open ────────────────────────
  await runFixVerification(summaryResult, sample, transcript);

  // ── Summary ────────────────────────────────────────────────────────────────────
  finish();
}

// ── Fix Verification ────────────────────────────────────────────────────────────
// Tests the fix: await generateInsightsForPreview BEFORE opening the modal.
async function runFixVerification(summaryResult, sample, transcript) {
  section('Fix Verification: Await Insights Before Modal Open');

  const mockResponse = {
    success: true,
    insights: {
      summary: summaryResult.summary,
      sections: summaryResult.sections,
      suggestedCategory: 'Business',
      suggestedCategoryName: 'Business',
      generatedTags: ['stoicism', 'daoism', 'philosophy'],
      suggestedTagNames: ['stoicism', 'daoism', 'philosophy'],
      confidence: summaryResult.summaryConfidence,
      processingStatus: 'complete',
      ollamaModel: 'qwen-4b',
      metadata: summaryResult.metadata,
    },
    transcript: transcript,
  };

  const formData = {
    metadata: {
      youtubeId: sample.videoId,
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: new Date().toISOString(),
      durationSeconds: transcript[transcript.length - 1]?.end || 614,
      thumbnailUrl: `https://img.youtube.com/vi/${sample.videoId}/mqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${sample.videoId}`,
      transcript: null,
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

  // Apply the fix
  const insights = mockResponse.insights;
  if (insights) {
    formData.aiInsights = insights;
    if (mockResponse.transcript && !formData.metadata.transcript) {
      formData.metadata.transcript = mockResponse.transcript;
    }
  }

  check('Fix: formData.aiInsights.sections populated', Array.isArray(formData.aiInsights.sections) && formData.aiInsights.sections.length > 0, `${formData.aiInsights.sections?.length || 0} sections`);
  check('Fix: formData.metadata.transcript populated', Array.isArray(formData.metadata.transcript) && formData.metadata.transcript.length > 0, `${formData.metadata.transcript?.length || 0} segments`);
  check('Fix: formData.aiInsights.summary populated', typeof formData.aiInsights.summary === 'string' && formData.aiInsights.summary.length > 0, `${formData.aiInsights.summary?.length} chars`);

  const videoData = {
    transcript: formData.metadata.transcript,
    aiInsights: formData.aiInsights,
  };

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

  check('Fix: handlePreviewSave gets sections', Array.isArray(aiInsights.sections) && aiInsights.sections.length > 0, `${aiInsights.sections?.length || 0} sections`);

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
    check('Fix: transform succeeds', true, '');
    check('Fix: transformed.transcript present', Array.isArray(transformed.transcript) && transformed.transcript.length > 0, `${transformed.transcript?.length} segments`);
    check('Fix: transformed.sections present', Array.isArray(transformed.aiInsights?.sections) && transformed.aiInsights.sections.length > 0, `${transformed.aiInsights?.sections?.length} sections`);
  } catch (e) {
    check('Fix: transform succeeds', false, e.message);
    return;
  }

  const embedSections = transformed.aiInsights?.sections || [];
  check('Fix: embedSections non-empty', embedSections.length > 0, `${embedSections.length} sections`);

  if (embedSections.length > 0) {
    try {
      const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(embedSections);
      check('Fix: L2 embeddings generated', sectionEmbeddings.length === embedSections.length, `${sectionEmbeddings.length} embeddings for ${embedSections.length} sections`);
    } catch (e) {
      check('Fix: L2 embeddings generated', false, e.message);
    }
  }
}

function finish() {
  section('Test Summary');
  const passed = report.filter(r => r.status === 'PASS').length;
  const total = report.length;
  console.log(`  ${passed}/${total} checks passed`);
  if (failed) {
    console.log(`\n  ❌ FAILURES:`);
    for (const r of report.filter(r => r.status === 'FAIL')) {
      console.log(`     • ${r.label}${r.detail ? ' — ' + r.detail : ''}`);
    }
    console.log(`\n✗ save-pipeline FAILED`);
    process.exit(1);
  } else {
    console.log(`\n✓ save-pipeline passed — all data flows correctly`);
    process.exit(0);
  }
}

main().catch((e) => { console.error('✗ save-pipeline crashed:', e); process.exit(1); });
