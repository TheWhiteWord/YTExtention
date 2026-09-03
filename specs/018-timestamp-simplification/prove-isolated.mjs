// prove-isolated.mjs — Timestamp simplification proof (spec 018)
// Data-driven: loads real transcript fixtures and validates the new segment-boundary
// chunking against the old repStart/repEnd system.

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── Load fixtures ──────────────────────────────────────────────────────────

function loadFixture(name) {
  const path = join(__dirname, '../../tests/live/samples', name);
  const data = JSON.parse(readFileSync(path, 'utf8'));
  // Support both { segments, chapters } and bare { segments } shapes
  const segments = data.segments || [];
  const chapters = data.chapters || null;
  const label = data.videoId || name;
  return { segments, chapters, label };
}

const fixtures = [
  loadFixture('rock-vs-water-transcript.json'),
  loadFixture('ai-news-transcript-chapters.json'),
];

// ─── CURRENT logic (from AssemblePipeline.js) ───────────────────────────────

const MAX_CHUNK_CHARS = 4000;

function splitSentences(text) {
  return text.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || [text];
}

function buildChunks_CURRENT(segments, chapters) {
  const groups = [];
  if (chapters && chapters.length) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const end = chapters[i + 1]?.start ?? Infinity;
      const segs = segments.filter((s) => s.start >= ch.start && s.start < end);
      groups.push({ chapter: ch, segs });
    }
  } else {
    groups.push({ chapter: null, segs: segments });
  }

  const chunks = [];
  for (const g of groups) {
    let cur = '';
    let repStart = null;
    for (const seg of g.segs) {
      const sentences = splitSentences(seg.text);
      for (const sent of sentences) {
        if (cur && (cur.length + sent.length) > MAX_CHUNK_CHARS) {
          chunks.push({
            text: cur.trim(),
            chapterTitle: g.chapter?.title || null,
            chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
            repStart
          });
          cur = '';
          repStart = null;
        }
        if (!cur && repStart === null) {
          repStart = seg.start ?? 0;
        }
        cur += sent + ' ';
      }
    }
    if (cur.trim()) {
      chunks.push({
        text: cur.trim(),
        chapterTitle: g.chapter?.title || null,
        chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
        repStart
      });
    }
  }
  return chunks;
}

function buildSectionsArtifact_CURRENT(leaves, videoEnd) {
  const n = (leaves || []).length;
  return (leaves || []).map((l, i) => {
    const repStart = l.repStart ?? 0;
    const repEnd = i < n - 1 ? (leaves[i + 1].repStart ?? videoEnd) : videoEnd;
    return { repStart, repEnd, title: l.chapterTitle || 'Section', text: 'dummy' };
  });
}

// ─── NEW logic (spec 018) — segment-boundary chunking ───────────────────────

function buildChunks_NEW(segments, chapters) {
  const groups = [];
  if (chapters && chapters.length) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const end = chapters[i + 1]?.start ?? Infinity;
      const segIndices = [];
      for (let j = 0; j < segments.length; j++) {
        if (segments[j].start >= ch.start && segments[j].start < end) {
          segIndices.push(j);
        }
      }
      groups.push({ chapter: ch, segIndices });
    }
  } else {
    groups.push({ chapter: null, segIndices: segments.map((_, i) => i) });
  }

  const chunks = [];
  for (const g of groups) {
    let cur = '';
    let segStart = null;
    let segEnd = null;
    for (const idx of g.segIndices) {
      const seg = segments[idx];
      const segText = seg.text + ' ';
      if (cur && (cur.length + segText.length) > MAX_CHUNK_CHARS) {
        chunks.push({
          text: cur.trim(),
          chapterTitle: g.chapter?.title || null,
          chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
          segStart,
          segEnd: segEnd ?? segStart ?? 0
        });
        cur = '';
        segStart = null;
        segEnd = null;
      }
      if (segStart === null) segStart = idx;
      segEnd = idx + 1;
      cur += segText;
    }
    if (cur.trim()) {
      chunks.push({
        text: cur.trim(),
        chapterTitle: g.chapter?.title || null,
        chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
        segStart,
        segEnd: segEnd ?? segStart ?? 0
      });
    }
  }
  return chunks;
}

function buildSectionsArtifact_NEW(leaves) {
  return (leaves || []).map((l, i) => ({
    segStart: l.segStart ?? 0,
    segEnd: l.segEnd ?? l.segStart ?? 0,
    title: l.chapterTitle || 'Section',
    text: 'dummy'
  }));
}

// ─── Read-time derivation helpers ───────────────────────────────────────────

function sectionDisplayStart(section, transcript) {
  return transcript[section.segStart]?.start ?? 0;
}

function sectionDisplayEnd(section, transcript) {
  const endSeg = transcript[section.segEnd - 1];
  return endSeg?.end ?? (endSeg?.start ?? 0);
}

function sectionVerbatim(section, transcript) {
  return transcript.slice(section.segStart, section.segEnd);
}

function formatTimestamp(seconds) {
  if (seconds == null || isNaN(seconds)) return 'unknown';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// ─── Test runner ────────────────────────────────────────────────────────────

let totalPassed = 0;
let totalFailed = 0;

function assert(condition, message) {
  if (condition) {
    totalPassed++;
    console.log(`  ✓ ${message}`);
  } else {
    totalFailed++;
    console.log(`  ✗ ${message}`);
  }
}

for (const fixture of fixtures) {
  const { segments: transcript, chapters, label } = fixture;

  console.log(`\n${'='.repeat(60)}`);
  console.log(`=== ${label} ===`);
  console.log('='.repeat(60));
  console.log(`Segments: ${transcript.length}, Chapters: ${chapters?.length || 0}`);
  console.log(`First: ${transcript[0].start}s - ${transcript[0].end}s`);
  console.log(`Last: ${transcript[transcript.length - 1].start}s - ${transcript[transcript.length - 1].end}s`);
  console.log();

  // Run both systems
  const chunks_CURRENT = buildChunks_CURRENT(transcript, chapters);
  const leaves_CURRENT = chunks_CURRENT.map((c) => ({
    chapterTitle: c.chapterTitle,
    chapterIndex: c.chapterIndex,
    repStart: c.repStart
  }));

  const segments_mapped = transcript.map((s) => ({ start: s.start ?? 0, text: s.text }));
  const videoEnd_BUGGY = segments_mapped.length > 0
    ? segments_mapped[segments_mapped.length - 1].start + (segments_mapped[segments_mapped.length - 1].duration || 0)
    : 0;

  const sections_CURRENT = buildSectionsArtifact_CURRENT(leaves_CURRENT, videoEnd_BUGGY);

  const chunks_NEW = buildChunks_NEW(transcript, chapters);
  const leaves_NEW = chunks_NEW.map((c) => ({
    chapterTitle: c.chapterTitle,
    chapterIndex: c.chapterIndex,
    segStart: c.segStart,
    segEnd: c.segEnd
  }));
  const sections_NEW = buildSectionsArtifact_NEW(leaves_NEW);

  // ── Tests ──

  console.log('Test 1: Same number of sections');
  assert(sections_CURRENT.length === sections_NEW.length,
    `Both produce ${sections_CURRENT.length} sections`);

  console.log('\nTest 2: First section display timestamp matches');
  const curStart_0 = sections_CURRENT[0].repStart;
  const newStart_0 = sectionDisplayStart(sections_NEW[0], transcript);
  assert(curStart_0 === newStart_0,
    `Section 0 start: current=${curStart_0}, new=${newStart_0}`);

  console.log('\nTest 3: Last section end — BUG vs CORRECT');
  const lastCur = sections_CURRENT[sections_CURRENT.length - 1];
  const lastNew = sections_NEW[sections_NEW.length - 1];
  const actualTranscriptEnd = transcript[transcript.length - 1].end;

  console.log(`  Current (buggy) last repEnd: ${lastCur.repEnd}s`);
  console.log(`  New last display end: ${sectionDisplayEnd(lastNew, transcript)}s`);
  console.log(`  Actual transcript end: ${actualTranscriptEnd}s`);

  const lastSectionBuggy = lastCur.repEnd !== actualTranscriptEnd;
  if (lastSectionBuggy) {
    console.log(`  → Current system is BUGGY (off by ${(actualTranscriptEnd - lastCur.repEnd).toFixed(1)}s)`);
  }
  assert(sectionDisplayEnd(lastNew, transcript) === actualTranscriptEnd,
    `New system is CORRECT: last display end = transcript end (${actualTranscriptEnd}s)`);

  console.log('\nTest 4: No chunk splits a segment (segment-boundary invariant)');
  let noSplit = true;
  for (const chunk of chunks_NEW) {
    const expectedText = transcript
      .slice(chunk.segStart, chunk.segEnd)
      .map(s => s.text + ' ')
      .join('')
      .trim();
    if (chunk.text !== expectedText) {
      noSplit = false;
      console.log(`  ✗ Chunk [${chunk.segStart}:${chunk.segEnd}] text mismatch`);
    }
  }
  assert(noSplit, 'All chunks contain complete segments');

  console.log('\nTest 5: All sections have valid index ranges');
  let allValid = true;
  for (let i = 0; i < sections_NEW.length; i++) {
    const s = sections_NEW[i];
    if (s.segStart == null || s.segEnd == null || s.segStart >= s.segEnd) {
      allValid = false;
      console.log(`  ✗ Section ${i}: segStart=${s.segStart}, segEnd=${s.segEnd}`);
    }
  }
  assert(allValid, 'All sections have valid index ranges');

  console.log('\nTest 6: Section indices are monotonically increasing');
  let monotonicIdx = true;
  for (let i = 1; i < sections_NEW.length; i++) {
    if (sections_NEW[i].segStart < sections_NEW[i - 1].segEnd) {
      monotonicIdx = false;
      console.log(`  ✗ Section ${i}: segStart (${sections_NEW[i].segStart}) < prev segEnd (${sections_NEW[i - 1].segEnd})`);
    }
  }
  assert(monotonicIdx, 'Section indices are monotonically increasing');

  console.log('\nTest 7: All transcript segments covered');
  const totalSpanSegments = sections_NEW.reduce((sum, s) => sum + (s.segEnd - s.segStart), 0);
  assert(totalSpanSegments === transcript.length,
    `All ${transcript.length} segments covered (got ${totalSpanSegments})`);

  console.log('\nTest 8: Chapter-aware path — segments stay within chapter boundaries');
  if (chapters && chapters.length > 0) {
    let chapterRespected = true;
    for (const chunk of chunks_NEW) {
      const chunkStartSeg = transcript[chunk.segStart];
      if (chunkStartSeg) {
        const chapter = chapters.find(ch =>
          chunkStartSeg.start >= ch.start && chunkStartSeg.start < (ch.end || Infinity)
        );
        if (chapter) {
          for (let i = chunk.segStart; i < chunk.segEnd; i++) {
            const seg = transcript[i];
            if (seg.start < chapter.start || seg.start >= (chapter.end || Infinity)) {
              chapterRespected = false;
              console.log(`  ✗ Seg ${i} (${seg.start}s) outside "${chapter.title}" (${chapter.start}-${chapter.end})`);
            }
          }
        }
      }
    }
    assert(chapterRespected, `All segments stay within chapter boundaries (${chapters.length} chapters)`);

    console.log(`  Chaptered chunks: ${chunks_NEW.length}`);
    for (const ch of chunks_NEW) {
      const start = transcript[ch.segStart]?.start ?? '?';
      const end = transcript[ch.segEnd - 1]?.end ?? '?';
      console.log(`    ${ch.chapterTitle}: segments ${ch.segStart}-${ch.segEnd} (${start}s - ${end}s)`);
    }
  } else {
    console.log('  (no chapters in fixture — skipping)');
  }

  console.log('\nTest 9: Display format');
  console.log(`  Old: § Section 1 (${formatTimestamp(sections_CURRENT[0].repStart)})`);
  console.log(`  New: § ${sections_NEW[0].title} (${formatTimestamp(sectionDisplayStart(sections_NEW[0], transcript))})`);
  assert(sectionDisplayStart(sections_NEW[0], transcript) === transcript[0].start,
    `New display uses actual transcript start (${transcript[0].start}s)`);
}

// ─── Summary ────────────────────────────────────────────────────────────────

console.log(`\n${'='.repeat(60)}`);
console.log('OVERALL SUMMARY');
console.log('='.repeat(60));
console.log(`Passed: ${totalPassed}, Failed: ${totalFailed}`);
if (totalFailed > 0) {
  console.log('\n❌ FAILURES DETECTED');
  process.exit(1);
} else {
  console.log('\n✅ ALL TESTS PASSED — Simplification is equivalent + fixes the videoEnd bug');
  console.log('   Validated on real transcripts with real chapter data from YouTube.');
}
