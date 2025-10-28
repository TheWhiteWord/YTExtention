# Data Model: Agentic Knowledge Synthesis System

**Feature**: 008-agentic-knowledge-synthesis  
**Date**: 2025-10-28  
**Database**: YouTubeCollections (IndexedDB v8)

## Schema Overview

### Database Version Migration
- **Current**: v7 (Phase 8 conversational chat with fixed schema)
- **Target**: v8 (multi-level embeddings + studies)
- **Migration strategy**: Drop and rebuild (clean slate, no backward compatibility)

---

## Entity Definitions

### 1. VideoEntry (EXTENDED)

**Description**: Represents a saved YouTube video with multi-level searchable content

**ObjectStore**: `videoEntries`  
**KeyPath**: `youtubeId`  
**Indexes**:
- `title` (non-unique)
- `channelTitle` (non-unique)
- `savedDate` (non-unique)

**Schema**:
```javascript
{
  // Core metadata (existing)
  youtubeId: string,              // Primary key, e.g., "dQw4w9WgXcQ"
  title: string,                  // Video title from YouTube API
  channelTitle: string,           // Channel name
  description: string,            // Video description
  
  // Content (existing + extended)
  summary: string,                // 5000-15000 char AI-generated summary
  embedding: Float32Array[768],   // Level 1: Full summary embedding (first 8K chars)
  
  // NEW in v8: Multi-level embeddings
  sections: [                     // Level 2: 5-10 semantic sections per video
    {
      sectionNumber: number,      // 0-indexed
      sectionTitle: string,       // LLM-generated, e.g., "Gerontocracy Definition"
      text: string,               // 1500-2500 chars (target 2000)
      embedding: Float32Array[768],
      startChar: number,          // Offset in summary
      endChar: number
    }
  ],
  
  // NEW in v4: Chapter metadata
  youtubeChapters: [              // Original YouTube chapters (if available)
    {
      title: string,              // Chapter title from YouTube
      startSeconds: number        // Timestamp in video
    }
  ],
  
  // Timestamps
  savedDate: number,              // Unix timestamp (ms)
  lastModified: number
}
```

**Validation Rules**:
- `youtubeId`: Non-empty string, matches YouTube ID format (11 chars)
- `embedding`: Must be Float32Array of length 768, normalized (||v|| = 1.0)
- `sections`: Array length 3-15 (practical range for video content)
- `sections[].embedding`: Float32Array[768], normalized
- `sections[].text`: 500-3000 chars (flexible around 2000 target)
- `youtubeChapters`: Optional, but if present, timestamps must be ascending

**State Transitions**: None (immutable after save, except lastModified on re-generation)

**Example**:
```javascript
{
  youtubeId: "abc123xyz",
  title: "Secret History #3: Death by Gerontocracy",
  channelTitle: "Academy of Ideas",
  description: "Exploring the concept of gerontocracy...",
  summary: "In this video, the speaker discusses... (15000 chars)",
  embedding: Float32Array[768],
  sections: [
    {
      sectionNumber: 0,
      sectionTitle: "Introduction to Gerontocracy",
      text: "Gerontocracy refers to rule by the elderly... (2000 chars)",
      embedding: Float32Array[768],
      startChar: 0,
      endChar: 2000
    },
    {
      sectionNumber: 1,
      sectionTitle: "Economic Control Mechanisms",
      text: "The elderly maintain power through property... (1800 chars)",
      embedding: Float32Array[768],
      startChar: 2000,
      endChar: 3800
    }
  ],
  youtubeChapters: [
    { title: "Intro", startSeconds: 0 },
    { title: "What is Gerontocracy?", startSeconds: 120 },
    { title: "Economic Impacts", startSeconds: 540 }
  ],
  savedDate: 1698765432000,
  lastModified: 1698765432000
}
```

---

### 2. TranscriptChunk (EXTENDED)

**Description**: 30-second segment of video transcript with searchable embedding

**ObjectStore**: `transcriptChunks`  
**KeyPath**: `['videoId', 'chunkNumber']` (compound)  
**Indexes**:
- `videoId` (non-unique, for querying all chunks of a video)

**Schema**:
```javascript
{
  videoId: string,                // Foreign key to VideoEntry.youtubeId
  chunkNumber: number,            // 0-indexed, sequential
  transcriptText: string,         // ~500 chars (30-sec segment)
  
  // NEW in v8
  embedding: Float32Array[768],   // Level 3: Precise chunk embedding
  
  startTimestamp: number,         // Seconds from video start
  endTimestamp: number
}
```

**Validation Rules**:
- `videoId`: Must reference existing VideoEntry.youtubeId
- `chunkNumber`: Non-negative integer
- `transcriptText`: 100-1000 chars (typical 30-sec transcript)
- `embedding`: Float32Array[768], normalized
- `startTimestamp < endTimestamp`
- `endTimestamp - startTimestamp ≤ 60` (sanity check for ~30-sec chunks)

**Relationships**:
- Many TranscriptChunks → One VideoEntry (via videoId)

**Example**:
```javascript
{
  videoId: "abc123xyz",
  chunkNumber: 0,
  transcriptText: "Welcome to this exploration of gerontocracy. Today we'll examine how societies governed by the elderly often face unique challenges related to economic stagnation and youth exploitation.",
  embedding: Float32Array[768],
  startTimestamp: 0,
  endTimestamp: 30
}
```

---

### 3. Study (NEW in v8)

**Description**: User-created knowledge synthesis document with markdown content

**ObjectStore**: `studies`  
**KeyPath**: `studyId`  
**Indexes**:
- `title` (non-unique)
- `createdDate` (non-unique)
- `lastModified` (non-unique)

**Schema**:
```javascript
{
  studyId: string,                // UUID v4
  title: string,                  // User-provided or AI-generated
  content: string,                // Markdown text (can be 10KB+ for complex studies)
  
  sourceVideoIds: string[],       // Array of VideoEntry.youtubeId references
  tags: string[],                 // User-defined categories, e.g., ["philosophy", "society"]
  
  createdDate: number,            // Unix timestamp (ms)
  lastModified: number,
  version: number,                // Increments on each edit/append
  
  changeHistory: [                // Audit trail
    {
      timestamp: number,
      operation: 'create' | 'append' | 'edit',
      contentLength: number,      // Content length after this change
      videosAdded: string[]       // New video IDs referenced in this change
    }
  ]
}
```

**Validation Rules**:
- `studyId`: Valid UUID v4 format
- `title`: 1-200 chars
- `content`: Markdown string, 0-100KB (practical limit)
- `sourceVideoIds`: All IDs must reference existing VideoEntries
- `tags`: Max 10 tags, each 1-30 chars
- `version`: Positive integer, matches changeHistory.length
- `changeHistory`: Non-empty array, sorted by timestamp ascending

**State Transitions**:
```
[None] → create → [Version 1]
[Version N] → append → [Version N+1]
[Version N] → edit → [Version N+1]
```

**Relationships**:
- One Study → Many VideoEntries (via sourceVideoIds)

**Example**:
```javascript
{
  studyId: "550e8400-e29b-41d4-a716-446655440000",
  title: "Power Dynamics Synthesis",
  content: `# Power Dynamics Synthesis

## Framework Comparison

### 1. Class-Based Power (Videos #2, #3)

Power flows through finance-intelligence-religion nexus...

> "The elite use middle class as rent seekers" (Source 2, 28:15)

### 2. Generational Power (Video #3)

Elderly control via property & stocks...`,
  
  sourceVideoIds: ["abc123xyz", "def456uvw"],
  tags: ["philosophy", "society", "power"],
  
  createdDate: 1698765432000,
  lastModified: 1698770000000,
  version: 2,
  
  changeHistory: [
    {
      timestamp: 1698765432000,
      operation: "create",
      contentLength: 1500,
      videosAdded: ["abc123xyz", "def456uvw"]
    },
    {
      timestamp: 1698770000000,
      operation: "append",
      contentLength: 2200,
      videosAdded: []
    }
  ]
}
```

---

### 4. ToolExecution (NEW in v8 - Optional for MVP)

**Description**: Logs agent tool invocations for debugging and transparency

**ObjectStore**: `toolExecutions`  
**KeyPath**: `executionId`  
**Indexes**:
- `timestamp` (non-unique)
- `toolName` (non-unique)

**Schema**:
```javascript
{
  executionId: string,            // UUID v4
  queryId: string,                // Links multiple tool calls in same query
  
  toolName: string,               // e.g., "semantic_search", "create_study"
  inputParams: object,            // JSON parameters passed to tool
  
  outputResult: object | string,  // Tool return value (can be large)
  
  success: boolean,
  errorMessage: string | null,
  
  timestamp: number,              // Unix timestamp (ms)
  duration: number                // Milliseconds
}
```

**Validation Rules**:
- `executionId`, `queryId`: Valid UUID v4
- `toolName`: One of known tool names (semantic_search, get_detailed_chunks, etc.)
- `success`: Boolean
- `duration`: Non-negative number

**Usage**: Optional for MVP. Enables debugging of agent behavior and transparency for users.

**Example**:
```javascript
{
  executionId: "123e4567-e89b-12d3-a456-426614174000",
  queryId: "999e4567-e89b-12d3-a456-426614174999",
  
  toolName: "semantic_search",
  inputParams: {
    query: "gerontocracy",
    topK: 10,
    level: "section"
  },
  
  outputResult: [
    { videoId: "abc123", sectionNumber: 1, score: 0.87 },
    { videoId: "def456", sectionNumber: 3, score: 0.82 }
  ],
  
  success: true,
  errorMessage: null,
  
  timestamp: 1698765432000,
  duration: 42
}
```

---

## Relationships Diagram

```
VideoEntry (1) ──────< (many) TranscriptChunk
    │                         (via videoId)
    │
    │
    └──< (many-to-many) ──< Study
           (via sourceVideoIds)

ToolExecution (independent, optional logging)
```

---

## Storage Estimates

### Per Video
- **VideoEntry**: 
  - Metadata: ~2KB
  - Summary embedding: 768 × 4 bytes = 3KB
  - 7 sections: 7 × (2KB text + 3KB embedding) = 35KB
  - **Total per video**: ~40KB

- **TranscriptChunks**: 
  - 40 chunks × (0.5KB text + 3KB embedding) = 140KB
  - **Total per video**: 140KB

- **Combined**: 180KB per video

### Per 100 Videos
- VideoEntries: 4MB
- TranscriptChunks: 14MB
- **Total**: 18MB (well under 50MB limit)

### Studies
- 100 studies × 10KB average = 1MB (negligible)

### Database Overhead
- IndexedDB metadata: ~1-2MB
- **Grand Total**: ~20-25MB for 100 videos + 100 studies

---

## Migration Script

```javascript
// lib/idb-compat.js
async function upgradeToV8(db, oldVersion) {
  console.log(`Upgrading database from v${oldVersion} to v8...`);
  
  // Drop v7 stores (clean slate approach)
  if (db.objectStoreNames.contains('videoEntries')) {
    db.deleteObjectStore('videoEntries');
  }
  if (db.objectStoreNames.contains('transcriptChunks')) {
    db.deleteObjectStore('transcriptChunks');
  }
  if (db.objectStoreNames.contains('categories')) {
    db.deleteObjectStore('categories');  // Obsolete in v8
  }
  if (db.objectStoreNames.contains('tags')) {
    db.deleteObjectStore('tags');  // Obsolete in v8
  }
  
  // Create v8 stores
  const videoStore = db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
  videoStore.createIndex('title', 'title', { unique: false });
  videoStore.createIndex('channelTitle', 'channelTitle', { unique: false });
  videoStore.createIndex('savedDate', 'savedDate', { unique: false });
  
  const transcriptStore = db.createObjectStore('transcriptChunks', { 
    keyPath: ['videoId', 'chunkNumber'] 
  });
  transcriptStore.createIndex('videoId', 'videoId', { unique: false });
  
  const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
  studyStore.createIndex('title', 'title', { unique: false });
  studyStore.createIndex('createdDate', 'createdDate', { unique: false });
  studyStore.createIndex('lastModified', 'lastModified', { unique: false });
  
  // Optional: ToolExecutions for debugging
  const toolStore = db.createObjectStore('toolExecutions', { keyPath: 'executionId' });
  toolStore.createIndex('timestamp', 'timestamp', { unique: false });
  toolStore.createIndex('toolName', 'toolName', { unique: false });
  
  console.log('Database upgrade to v8 complete.');
}

// Usage in openDatabase()
const request = indexedDB.open('YouTubeCollections', 8);
request.onupgradeneeded = (event) => {
  const db = event.target.result;
  upgradeToV8(db, event.oldVersion);
};
```

---

## Validation Functions

```javascript
// models/validators.js (extend existing)

class Validators {
  static validateVideoEntry(entry) {
    if (!entry.youtubeId || entry.youtubeId.length !== 11) {
      throw new Error('Invalid youtubeId');
    }
    if (!(entry.embedding instanceof Float32Array) || entry.embedding.length !== 768) {
      throw new Error('Invalid summary embedding');
    }
    if (!Array.isArray(entry.sections) || entry.sections.length < 3 || entry.sections.length > 15) {
      throw new Error('Invalid sections array (expected 3-15 sections)');
    }
    for (const section of entry.sections) {
      if (!(section.embedding instanceof Float32Array) || section.embedding.length !== 768) {
        throw new Error(`Invalid embedding for section ${section.sectionNumber}`);
      }
      if (section.text.length < 500 || section.text.length > 3000) {
        throw new Error(`Section ${section.sectionNumber} text out of range (500-3000 chars)`);
      }
    }
  }
  
  static validateTranscriptChunk(chunk) {
    if (!chunk.videoId || typeof chunk.videoId !== 'string') {
      throw new Error('Invalid videoId');
    }
    if (typeof chunk.chunkNumber !== 'number' || chunk.chunkNumber < 0) {
      throw new Error('Invalid chunkNumber');
    }
    if (!(chunk.embedding instanceof Float32Array) || chunk.embedding.length !== 768) {
      throw new Error('Invalid chunk embedding');
    }
    if (chunk.startTimestamp >= chunk.endTimestamp) {
      throw new Error('Invalid timestamps (start must be < end)');
    }
  }
  
  static validateStudy(study) {
    if (!study.studyId || !this.isValidUUID(study.studyId)) {
      throw new Error('Invalid studyId (must be UUID v4)');
    }
    if (!study.title || study.title.length > 200) {
      throw new Error('Invalid title (1-200 chars)');
    }
    if (!Array.isArray(study.sourceVideoIds) || study.sourceVideoIds.length === 0) {
      throw new Error('Study must reference at least one video');
    }
    if (study.tags.length > 10) {
      throw new Error('Too many tags (max 10)');
    }
    if (study.version !== study.changeHistory.length) {
      throw new Error('Version number does not match changeHistory length');
    }
  }
  
  static isValidUUID(uuid) {
    const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return regex.test(uuid);
  }
}
```

---

## Indexes Strategy

### Query Patterns

1. **List all videos** (sidepanel):
   - Query: `videoEntries.getAll()` ordered by `savedDate DESC`
   - Index: `savedDate`

2. **Search videos by channel** (filter):
   - Query: `videoEntries.index('channelTitle').getAll('Academy of Ideas')`
   - Index: `channelTitle`

3. **Get all chunks for a video** (detail view):
   - Query: `transcriptChunks.index('videoId').getAll('abc123')`
   - Index: `videoId`

4. **List all studies** (studies tab):
   - Query: `studies.getAll()` ordered by `lastModified DESC`
   - Index: `lastModified`

5. **Similarity search** (embedding retrieval):
   - Query: `videoEntries.getAll()` → in-memory dot product scoring
   - No index needed (linear scan acceptable for 100-1000 videos)

---

## Summary

- **4 main entities**: VideoEntry (extended), TranscriptChunk (extended), Study (new), ToolExecution (new, optional)
- **v7 → v8 migration**: Drop and rebuild (clean slate)
- **Storage**: ~20-25MB for 100 videos + 100 studies (well under 50MB limit)
- **Indexes**: Optimized for common UI query patterns (date-based sorting, channel filtering)
- **Validation**: Strict schema validation for embeddings, UUIDs, and relationships
