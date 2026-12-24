# `tests/live/` — Live Integration Tests

Tests in this folder require a **live server** (`127.0.0.1:8000`) and are NOT part of `npm run test`.

They drive the **real production services** (Summarizer, PreviewDataTransformer, EmbeddingService) against your running server to verify end-to-end behavior that unit tests can't cover.

## Usage

```bash
# Run the save pipeline test
node tests/live/save-pipeline.test.js [sampleName]

# Run the concurrency test (requires qwen-0.8b)
node tests/live/concurrency.test.js

# sampleName: file under tests/live/samples/ (default: rock-vs-water)
```

## Requirements

- Live server running at `127.0.0.1:8000`
- Model: `qwen-4b` (LLM for save-pipeline) or `qwen-0.8b` (for concurrency)
- Embedding model: `embedding`

## Adding a new sample

```bash
cd /media/theww/AI/Projects/Plugins/Chrome/YTExtention/research/experiments/014-summary-assembly
node fetch-transcript.mjs <youtube-url> <name>
mv ../../../fixtures/summary/<name>.json ../../../../tests/live/samples/
```

## Exit codes

- `0` — all checks passed
- `1` — one or more checks failed
