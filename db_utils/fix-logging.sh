#!/bin/bash
# Quick script to remove verbose logging

echo "Removing verbose logs..."

# Remove Summarizer.js logs
sed -i '/console\.log.*Extraction input length/d' services/Summarizer.js
sed -i '/console\.log.*After removing think blocks/d' services/Summarizer.js
sed -i '/console\.log.*After removing prefixes/d' services/Summarizer.js
sed -i '/console\.log.*Returning full cleaned text/d' services/Summarizer.js
sed -i '/console\.log.*Summary strategy/d' services/Summarizer.js
sed -i '/console\.log.*Summary generated/d' services/Summarizer.js
sed -i '/console\.log.*Chapter-aware/d' services/Summarizer.js
sed -i '/console\.log.*Chapters:/d' services/Summarizer.js
sed -i '/console\.log.*Chapter segments created/d' services/Summarizer.js
sed -i '/console\.log.*Chapter summaries generated/d' services/Summarizer.js
sed -i '/console\.log.*Final synthesis/d' services/Summarizer.js
sed -i '/console\.log.*Final synthesis prompt/d' services/Summarizer.js
sed -i '/console\.log.*Ollama raw response/d' services/Summarizer.js
sed -i '/console\.log.*Extracted summary/d' services/Summarizer.js

# Remove EmbeddingService.js logs
sed -i '/console\.log.*Embedding: Split/d' services/EmbeddingService.js
sed -i '/console\.log.*Embedding: Generating.*chunk embeddings/d' services/EmbeddingService.js
sed -i '/console\.log.*Embedding: Generated.*embeddings in/d' services/EmbeddingService.js
sed -i '/console\.log.*Embedding: magnitude/d' services/EmbeddingService.js
sed -i '/console\.log.*Multi-level embedding/d' services/EmbeddingService.js
sed -i '/console\.log.*Level [123]:/d' services/Summarizer.js

# Remove TranscriptChunkRepository log
sed -i '/this\._log.*Saved chunk/d' models/TranscriptChunkRepository.js

echo "✅ Verbose logs removed!"
