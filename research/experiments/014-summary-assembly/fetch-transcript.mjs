// fetch-transcript.mjs — standalone transcript/chapters fetcher for the 014 experiment.
//
// CONTAINED: lives under research/experiments/014-summary-assembly/. No chrome.*, no test-suite coupling.
//
// Output shape (matches what Summarizer receives in prod — see
// youtubeTranscriptSource.js:51-59):
//   { url, videoId, language,
//     segments: [{ start, end, text }],   // seconds
//     chapters: [{ start, end, title }] } // seconds; [] if none
//
// NOTE on transcript source: the app's vendored youtube-transcript parser uses the
// InnerTube API + HTML scrape, which server-side IPs (this node fetcher) routinely
// get blocked from, returning an empty array. yt-dlp uses a more resilient path, so
// we pull the transcript via yt-dlp --write-auto-subs (json3) and merge word-events
// into caption cues. The final {start,end,text}/seconds shape is identical to prod.
// Chapters also via yt-dlp (same {start,end,title} shape the app's DOM scraper yields).
//
// Usage: node fetch-transcript.mjs <youtube-url> [outName]
//   outName defaults to <videoId>.json, written to research/fixtures/summary/

import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = join(__dirname, '../../fixtures/summary');
const RE_YOUTUBE = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i;

function extractVideoId(url) {
  const m = url.match(RE_YOUTUBE);
  if (!m) throw new Error(`Could not extract 11-char video id from: ${url}`);
  return m[1];
}

function parseJson3Sub(path) {
  const s = readFileSync(path, 'utf8');
  const j = JSON.parse(s.slice(s.indexOf('{'))); // strip any leading non-JSON byte
  const evs = j.events || [];
  const cues = [];
  let cur = '';
  let start = null;
  let end = null;
  for (const e of evs) {
    if (!e.segs) continue;
    const txt = (e.segs.map((s) => s.utf8 || '').join(''));
    if (start === null) start = e.tStartMs;
    end = e.tStartMs + (e.dDurationMs || 0);
    if (txt.includes('\n')) {
      cur += txt.replace('\n', '');
      if (cur.trim()) cues.push({ start: start / 1000, end: end / 1000, text: cur.trim() });
      cur = '';
      start = null;
    } else {
      cur += txt;
    }
  }
  if (cur.trim()) cues.push({ start: start / 1000, end: end / 1000, text: cur.trim() });
  return cues;
}

function ytDlp(url, args) {
  const res = spawnSync('yt-dlp', ['--no-warnings', '--no-playlist', ...args, url], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) throw new Error(`yt-dlp failed: ${(res.stderr || res.stdout || '').slice(-200)}`);
  return res;
}

function fetchSegments(url, tmpBase) {
  const outPath = `/tmp/${tmpBase}`;
  ytDlp(url, [
    '--write-auto-subs', '--sub-lang', 'en', '--sub-format', 'json3',
    '--skip-download', '-o', outPath,
  ]);
  const subPath = `${outPath}.en.json3`;
  if (!existsSync(subPath)) throw new Error('no en subs produced');
  const segments = parseJson3Sub(subPath);
  return { segments, language: 'en' };
}

function fetchChapters(url) {
  const res = ytDlp(url, ['--dump-json']);
  try {
    const meta = JSON.parse(res.stdout);
    const ch = Array.isArray(meta.chapters) ? meta.chapters : [];
    return ch
      .map((c) => ({ start: c.start_time ?? 0, end: c.end_time ?? 0, title: c.title ?? '' }))
      .filter((c) => c.title);
  } catch {
    return [];
  }
}

async function main() {
  const url = process.argv[2];
  const outName = process.argv[3];
  if (!url) {
    console.error('Usage: node fetch-transcript.mjs <youtube-url> [outName]');
    process.exit(2);
  }
  const videoId = extractVideoId(url);
  const tmpBase = `yt-x-014-${videoId}`;

  console.log(`→ transcript: ${videoId} (yt-dlp auto-subs)`);
  const { segments, language } = fetchSegments(url, tmpBase);

  console.log(`→ chapters: ${videoId} (yt-dlp)`);
  const chapters = fetchChapters(url);

  const out = { url, videoId, language, segments, chapters };
  if (!existsSync(SAMPLES_DIR)) mkdirSync(SAMPLES_DIR, { recursive: true });
  const fileName = `${outName || videoId}.json`;
  const outPath = join(SAMPLES_DIR, fileName);
  writeFileSync(outPath, JSON.stringify(out, null, 2));

  console.log(
    `✓ wrote ${outPath}\n  segments=${segments.length}  chapters=${chapters.length}  ` +
      `lang=${language}  duration=${segments.at(-1)?.end?.toFixed(0)}s`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('✗ fetch failed:', err.message);
  process.exit(1);
});
