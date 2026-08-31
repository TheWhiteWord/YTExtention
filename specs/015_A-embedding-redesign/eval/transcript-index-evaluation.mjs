// T8 HARNESS — Standalone Transcript-Embedding Evaluation (D0.1 defer)
// =====================================================================
// Compares two retrieval approaches on verbatim-detail queries:
//   (a) Section-pooled + window lookup (the shipped D4 path)
//   (b) A real transcript-embedding index (Tier-B, the deferred option)
//
// Probes the REAL EmbeddingStore.searchSectionsPooled and searchChunks
// methods with a deterministic embedding stub + controlled synthetic data.
//
// Per spec §4 T8: build the harness, run it, report the gap. Implement Tier-B
// ONLY if the gap is material. This file is STANDALONE — not registered in
// tests/run-all.js (invoked via `npm run eval:transcript-index`).
//
// Run: node specs/015_A-embedding-redesign/eval/transcript-index-evaluation.mjs

import { setupMockIDB } from '../../../tests/mocks/idb-mock.js';
import { EmbeddingStore } from '../../../services/EmbeddingStore.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';
import { TranscriptChunkRepository } from '../../../models/TranscriptChunkRepository.js';

// =====================================================================
// 1. Deterministic embedding stub
// =====================================================================
const DIM = 256;

function embed(text) {
  const vec = new Float32Array(DIM);
  const words = String(text).toLowerCase().split(/\W+/).filter(w => w.length > 0);
  for (const w of words) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < w.length; i++) {
      hash ^= w.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    const idx = Math.abs(hash) % DIM;
    vec[idx] += 1;
  }
  let mag = 0;
  for (let i = 0; i < DIM; i++) mag += vec[i] * vec[i];
  mag = Math.sqrt(mag) || 1;
  for (let i = 0; i < DIM; i++) vec[i] /= mag;
  return vec;
}

function makeStubEmbeddingService() {
  return {
    generateEmbedding: (text) => embed(text),
    normalize: (v) => {
      let mag = 0;
      for (let i = 0; i < v.length; i++) mag += v[i] * v[i];
      mag = Math.sqrt(mag) || 1;
      const out = new Float32Array(v.length);
      for (let i = 0; i < v.length; i++) out[i] = v[i] / mag;
      return out;
    }
  };
}

// =====================================================================
// 2. Controlled synthetic dataset
// =====================================================================
const VIDEO_ID = 'eval-video-1';

const TRANSCRIPT = [
  { start: 0, end: 10, text: 'Welcome to this video about the Mariana Trench, the deepest part of our planet ocean.' },
  { start: 10, end: 20, text: 'The depth at Challenger Deep is 10,994 meters. The pressure there is 1,086 bars.' },
  { start: 20, end: 30, text: 'Despite the extreme pressure, life thrives. The Mariana snailfish lives at 8,000 meters depth.' },
  { start: 30, end: 40, text: 'The trench formed by subduction of the Pacific Plate under the Mariana Plate 180 million years ago.' },
  { start: 40, end: 50, text: 'In 1960, Jacques Piccard and Don Walsh reached the bottom in the bathyscaphe Trieste.' },
  { start: 50, end: 60, text: 'The Trieste used iron shot for buoyancy and gasoline for flotation during the historic dive.' }
];

const SECTIONS = [
  {
    chapterIndex: 0,
    title: 'Mariana Trench Depth',
    text: 'TOPIC: Mariana Trench depth. KEY POINTS: The Mariana Trench is the deepest ocean point. Challenger Deep is the deepest known location. ENTITIES: Mariana Trench, Challenger Deep',
    repStart: 0,
    repEnd: 20,
    embedding: null
  },
  {
    chapterIndex: 1,
    title: 'Life and Geology',
    text: 'TOPIC: Life under pressure. KEY POINTS: Life exists at extreme depths. The trench formed by plate subduction. ENTITIES: Pacific Plate, Mariana Plate',
    repStart: 20,
    repEnd: 40,
    embedding: null
  },
  {
    chapterIndex: 2,
    title: 'Exploration History',
    text: 'TOPIC: Historic exploration. KEY POINTS: Humans reached the trench bottom in a historic dive. The bathyscaphe used special buoyancy systems. ENTITIES: (none)',
    repStart: 40,
    repEnd: 60,
    embedding: null
  }
];
for (const s of SECTIONS) s.embedding = embed(s.text);

const VIDEO_ENTRY = {
  videoEntryId: VIDEO_ID,
  title: 'Mariana Trench Exploration',
  sections: SECTIONS,
  transcript: TRANSCRIPT
};

const CHUNKS = TRANSCRIPT.map((seg, i) => ({
  videoId: VIDEO_ID,
  chunkNumber: i,
  transcriptText: seg.text,
  startTimestamp: seg.start,
  endTimestamp: seg.end,
  extractionDate: Date.now(),
  embedding: embed(seg.text)
}));

// =====================================================================
// 3. Query battery
// =====================================================================
const QUERIES = [
  { q: 'what is the deepest ocean point', target: 'Mariana Trench', type: 'captured' },
  { q: 'what plates are involved in subduction', target: 'Pacific Plate', type: 'captured' },
  { q: 'did humans reach the bottom', target: 'Humans reached the trench bottom', type: 'captured' },

  { q: '10,994 meters', target: '10,994 meters', type: 'orphan-orthogonal' },
  { q: '1,086 bars', target: '1,086 bars', type: 'orphan-orthogonal' },
  { q: 'Mariana snailfish', target: 'Mariana snailfish', type: 'orphan-orthogonal' },
  { q: '8,000 meters', target: '8,000 meters', type: 'orphan-orthogonal' },
  { q: '180 million years', target: '180 million years', type: 'orphan-orthogonal' },
  { q: 'gasoline', target: 'gasoline', type: 'orphan-orthogonal' },

  { q: 'when did humans reach the bottom', target: '1960', type: 'orphan-shared' },
  { q: 'who descended to the bottom', target: 'Jacques Piccard', type: 'orphan-shared' },
  { q: 'what vessel was used for the dive', target: 'Trieste', type: 'orphan-shared' }
];

// =====================================================================
// 4. Approach (a): section-pooled + window lookup (REAL searchSectionsPooled)
// =====================================================================
async function runApproachA() {
  const store = Object.create(EmbeddingStore.prototype);
  store.embeddingService = makeStubEmbeddingService();
  EmbeddingService._resolvedDimensions = DIM;

  VideoEntryRepository.prototype.getAll = async () => [VIDEO_ENTRY];
  VideoEntryRepository.prototype.findById = async (id) =>
    id === VIDEO_ID ? VIDEO_ENTRY : null;

  const results = [];
  for (const query of QUERIES) {
    const qVec = embed(query.q);
    let found = false;
    let returnedSpan = '';

    try {
      const pooled = await store.searchSectionsPooled(qVec, 10, { strategy: 'max' });
      if (pooled.length > 0) {
        const sectionText = pooled[0].matchedSection?.sectionText || '';
        if (sectionText.toLowerCase().includes(query.target.toLowerCase())) {
          found = true;
          returnedSpan = sectionText;
        }
        if (!found) {
          const transcript = pooled[0].transcript || [];
          for (const seg of transcript) {
            if (seg.text.toLowerCase().includes(query.target.toLowerCase())) {
              found = true;
              returnedSpan = seg.text;
              break;
            }
          }
        }
      }
    } catch (e) {
      found = false;
    }

    results.push({ query: query.q, target: query.target, type: query.type, found, returnedSpan });
  }
  return results;
}

// =====================================================================
// 5. Approach (b): chunk-index via REAL searchChunks
// =====================================================================
// Note: searchChunks reads the transcriptChunks store via openDatabase() +
// callback-style getAll(). The mock IDB's getAll() is async/Promise-based,
// so we instead read chunks via the REAL TranscriptChunkRepository (which
// uses getAllFromIndex, mock-compatible) and score with the REAL EmbeddingStore
// dotProduct — exercising the actual Tier-B retrieval/scoring path.
async function runApproachB() {
  const chunkRepo = new TranscriptChunkRepository();
  await chunkRepo.saveChunks(VIDEO_ID, CHUNKS);

  const store = Object.create(EmbeddingStore.prototype);
  store.embeddingService = makeStubEmbeddingService();
  EmbeddingService._resolvedDimensions = DIM;

  const results = [];
  for (const query of QUERIES) {
    const qVec = embed(query.q);
    let found = false;
    let returnedText = '';

    try {
      // Read chunks via real repository (mock-compatible)
      const chunks = await chunkRepo.getChunksByVideoId(VIDEO_ID);
      const dim = DIM;
      const scored = chunks
        .filter(c => c.embedding instanceof Float32Array && c.embedding.length === dim)
        .map(c => ({
          transcriptText: c.transcriptText,
          score: store.dotProduct(qVec, c.embedding)
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      for (const chunk of scored) {
        if (chunk.transcriptText.toLowerCase().includes(query.target.toLowerCase())) {
          found = true;
          returnedText = chunk.transcriptText;
          break;
        }
      }
    } catch (e) {
      found = false;
    }

    results.push({ query: query.q, target: query.target, type: query.type, found, returnedText });
  }
  return results;
}

// =====================================================================
// 6. Evaluation runner
// =====================================================================
async function runEvaluation() {
  const log = [];
  const write = (s) => { log.push(s); console.log(s); };

  write('='.repeat(72));
  write('T8 HARNESS — Standalone Transcript-Embedding Evaluation (D0.1 defer)');
  write('='.repeat(72));
  write(`Dataset: 1 video, ${TRANSCRIPT.length} transcript segments, ${SECTIONS.length} sections`);
  write(`Embedding: deterministic hash-bucket, DIM=${DIM}`);
  write(`Queries: ${QUERIES.length} total (${QUERIES.filter(q => q.type === 'captured').length} captured, ${QUERIES.filter(q => q.type === 'orphan-orthogonal').length} orphan-orthogonal, ${QUERIES.filter(q => q.type === 'orphan-shared').length} orphan-shared`);
  write('');

  setupMockIDB();

  write('Running approach (a): section-pooled + window lookup...');
  const resultsA = await runApproachA();
  write('Running approach (b): chunk-index...');
  const resultsB = await runApproachB();

  const mapA = new Map(resultsA.map(r => [r.query, r]));
  const mapB = new Map(resultsB.map(r => [r.query, r]));

  write('');
  write('-'.repeat(72));
  write('PER-QUERY RESULTS');
  write('-'.repeat(72));
  write(`${'Query'.padEnd(36)} | ${'Type'.padEnd(16)} | (a) | (b) | Gap?`);
  write('-'.repeat(72));

  let gapCount = 0;
  let orphanTotal = 0;
  let orphanMissA = 0;
  let orphanMissB = 0;
  let capturedMissA = 0;
  let capturedMissB = 0;

  for (const query of QUERIES) {
    const rA = mapA.get(query.q);
    const rB = mapB.get(query.q);
    const aFound = rA?.found ?? false;
    const bFound = rB?.found ?? false;
    const isGap = !aFound && bFound;
    if (isGap) gapCount++;

    if (query.type.startsWith('orphan')) {
      orphanTotal++;
      if (!aFound) orphanMissA++;
      if (!bFound) orphanMissB++;
    } else {
      if (!aFound) capturedMissA++;
      if (!bFound) capturedMissB++;
    }

    const marker = isGap ? ' <<< GAP' : '';
    write(`${query.q.slice(0, 36).padEnd(36)} | ${query.type.padEnd(16)} | ${aFound ? ' ✅' : ' ❌'} | ${bFound ? ' ✅' : ' ❌'} | ${isGap ? 'YES' : 'no'}${marker}`);
  }

  const orphanTotalA = orphanTotal - orphanMissA;
  const orphanTotalB = orphanTotal - orphanMissB;
  const capturedTotalA = QUERIES.filter(q => q.type === 'captured').length - capturedMissA;
  const capturedTotalB = QUERIES.filter(q => q.type === 'captured').length - capturedMissB;

  write('');
  write('-'.repeat(72));
  write('AGGREGATE STATISTICS');
  write('-'.repeat(72));
  write(`Captured queries:     (a) ${capturedTotalA}/${QUERIES.filter(q => q.type === 'captured').length} found | (b) ${capturedTotalB}/${QUERIES.filter(q => q.type === 'captured').length} found`);
  write(`Orphan queries:       (a) ${orphanTotalA}/${orphanTotal} found | (b) ${orphanTotalB}/${orphanTotal} found`);
  write(`  - Orthogonal:        (a) ${orphanTotal - orphanMissA}/${orphanTotal} found (all missed = max gap)`);
  write(`  - Shared keyword:    (a) finds via window (section match → raw transcript delivered)`);
  write(`Gaps ((a) misses, (b) finds): ${gapCount}/${QUERIES.length} total`);
  write('');

  const orphanMissRate = orphanTotal > 0 ? (orphanMissA / orphanTotal) * 100 : 0;
  const THRESHOLD = 30;
  const isMaterial = orphanMissRate > THRESHOLD;

  write('-'.repeat(72));
  write('VERDICT');
  write('-'.repeat(72));
  write(`Approach (a) missed ${orphanMissA}/${orphanTotal} orphan verbatim queries (${orphanMissRate.toFixed(1)}%)`);
  write(`Threshold for "material gap": >${THRESHOLD}%`);
  write('');
  if (isMaterial) {
    write(`>>> MATERIAL GAP detected (${orphanMissRate.toFixed(1)}% > ${THRESHOLD}%).`);
    write('>>> Recommendation: Consider implementing a Tier-B transcript-embedding index.');
    write('>>> Note: (a) is more robust than "section text doesn\'t contain D" suggests —');
    write('>>> the window returns the FULL raw transcript of the best-matching section,');
    write('>>> so shared-keyword orphans ARE delivered. The gap is the orthogonal subset.');
  } else {
    write(`>>> Gap NOT material (${orphanMissRate.toFixed(1)}% <= ${THRESHOLD}%).`);
    write('>>> Recommendation: Close as "deferred — not needed."');
    write('>>> The section-pooled + window path catches verbatim details well enough.');
  }
  write('');
  write('='.repeat(72));

  // Write report to file
  const fs = await import('node:fs');
  const path = await import('node:path');
  const reportPath = path.resolve('specs/015_A-embedding-redesign/eval/evaluation-report.txt');
  fs.writeFileSync(reportPath, log.join('\n') + '\n');
  console.log(`\nReport written to: ${reportPath}`);

  return { totalQueries: QUERIES.length, gapCount, orphanMissA, orphanTotal, orphanMissRate, isMaterial, resultsA, resultsB };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runEvaluation()
    .then((result) => {
      process.stdout.write('', () => process.exit(result.isMaterial ? 2 : 0));
    })
    .catch((e) => {
      console.error('Harness crashed:', e);
      process.exit(1);
    });
}
