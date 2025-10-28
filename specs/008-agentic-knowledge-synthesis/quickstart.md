# Quickstart Guide: Agentic Knowledge Synthesis System

**Feature**: 008-agentic-knowledge-synthesis  
**Date**: 2025-10-28  
**Purpose**: Validate complete user journey from video save to study document creation

---

## Prerequisites

1. **Ollama installed and running**:
   ```bash
   ollama serve
   ```

2. **Required models pulled**:
   ```bash
   ollama pull embeddinggemma      # Embeddings (768-dim)
   ollama pull qwen3:4b             # Depth 1 (fast lookups)
   ollama pull qwen3:8B           # Depth 2 (factual queries)
   ollama pull qwen2.5:14b          # Depth 3 (synthesis)
   ```

3. **Chrome extension loaded**:
   - Open `chrome://extensions/`
   - Enable "Developer mode"
   - "Load unpacked" → select repository root
   - Extension should appear with green checkmark

4. **Test data prepared**:
   - Have 3-5 YouTube video URLs ready (philosophical content recommended)
   - Each video should have transcripts available

---

## Journey 1: Save Video with Multi-Level Embeddings

### Step 1: Navigate to YouTube video
1. Open YouTube video (e.g., "Academy of Ideas - Gerontocracy")
2. Wait for video metadata to load (title, description visible)

### Step 2: Trigger video save
1. Click extension icon → "Save Video" button
2. Observe loading indicator: "Generating summary..."
3. Wait for multi-level embedding generation (30-90 seconds)

### Expected Behavior:
- ✅ Loading indicator shows progress stages:
  - "Extracting transcript..." (5-10s)
  - "Generating summary..." (20-30s)
  - "Creating sections..." (10-15s)
  - "Generating embeddings..." (30-40s)
- ✅ Success message: "Video saved with 7 sections and 42 transcript chunks"
- ✅ Sidepanel updates showing new video in list

### Validation:
Open debug console (`F12`) and run:
```javascript
// Check video was saved with multi-level embeddings
const db = await indexedDB.databases();
console.log('Databases:', db);  // Should show YouTubeCollections v8

const request = indexedDB.open('YouTubeCollections', 8);
request.onsuccess = () => {
  const db = request.result;
  const tx = db.transaction(['videoEntries'], 'readonly');
  tx.objectStore('videoEntries').getAll().onsuccess = (e) => {
    const videos = e.target.result;
    console.log('Videos:', videos);
    console.log('First video sections:', videos[0].sections);
    console.log('Section embeddings valid:', videos[0].sections.every(s => 
      s.embedding instanceof Float32Array && s.embedding.length === 768
    ));
  };
};
```

Expected output:
```
Databases: YouTubeCollections (version 8)
Videos: [{ youtubeId: 'abc123', sections: [7 items], ... }]
First video sections: [{ sectionNumber: 0, sectionTitle: 'Introduction', ... }]
Section embeddings valid: true
```

---

## Journey 2: Simple Lookup Query (Depth 1)

### Step 1: Open sidepanel chat
1. Click extension icon → "Chat" tab
2. Verify chat interface is visible with input box

### Step 2: Ask simple question
1. Type: "What videos discuss society?"
2. Press Enter or click "Send"

### Expected Behavior:
- ✅ Model tier indicator shows: "Thinking with Qwen 4B..."
- ✅ Response appears within 3 seconds
- ✅ Response lists 2-5 relevant videos with titles
- ✅ No detailed quotes or timestamps (summary-level only)

Example response:
```
I found 3 videos that discuss society:

1. Secret History #2: How Societies Collapse
2. Secret History #3: Death by Gerontocracy
3. The Collapse of Complex Societies

Would you like me to explain specific concepts from these videos?
```

### Validation:
Check console for performance:
```javascript
// In sidepanel console
performance.getEntriesByType('measure').filter(m => m.name.includes('query'));
// Should show execution time <3000ms
```

---

## Journey 3: Factual Query (Depth 2)

### Step 1: Ask definition question
Type in chat: "What is gerontocracy?"

### Expected Behavior:
- ✅ Model tier indicator: "Thinking with Qwen 7B..."
- ✅ Response appears within 10 seconds
- ✅ Response includes definition with section context
- ✅ Response references specific section titles
- ✅ No verbatim quotes yet (section-level, not chunk-level)

Example response:
```
Gerontocracy refers to rule by the elderly (from Secret History #3, section "Gerontocracy Definition"). 

The speaker explains that gerontocratic societies occur when elderly individuals control key resources like property, stocks, and political power. This system typically emerges in late-stage civilizations experiencing demographic shifts and economic abstraction.

In section "Economic Mechanisms", the video argues that elderly populations exploit younger generations through pension systems and real estate monopolies, creating intergenerational wealth transfers that favor the old at the expense of the young.

Would you like me to find more detailed examples or compare this with other power structures?
```

### Validation:
- Response mentions section titles (confirms section-level retrieval)
- Execution time <10 seconds
- Model indicator shows Depth 2 (7B) was used

---

## Journey 4: Synthesis Query & Study Creation (Depth 3)

### Step 1: Ask complex comparison question
Type in chat: "Compare how different videos discuss power structures and create a study document"

### Expected Behavior:
- ✅ Model tier indicator: "Thinking with Qwen 14B..."
- ✅ Progress feedback shows multi-step execution:
  - "Searching 10 videos for power-related content..."
  - "Extracting 20 precise transcript chunks..."
  - "Comparing perspectives across frameworks..."
  - "Generating study document..."
- ✅ Response appears within 30 seconds
- ✅ Response includes framework comparison with specific quotes and timestamps
- ✅ Study document created notification

Example response:
```
I analyzed 10 videos and identified 3 distinct frameworks for understanding power:

## 1. Class-Based Power (Videos #2, #3, #5)

Power flows through a finance-intelligence-religion nexus (Secret History #2, 28:15):

> "The elite create a middle class that functions as rent seekers, enforcing the system on behalf of the rulers while extracting value from workers."

This framework sees society as hierarchical layers where each class serves specific control functions.

## 2. Generational Power (Video #3)

Gerontocracy emerges as elderly accumulate assets (Secret History #3, 32:40):

> "In gerontocracies, young people are used for prisons and wars while the elderly monopolize wealth through property and pensions."

Unlike class-based models, this emphasizes age cohorts rather than economic position.

## 3. Civilizational Cycle Power (Videos #2, #4)

Power structures evolve through Spengler's phases (Secret History #2, 18:32):

> "Gerontocracy appears in the megacity phase because societies become abstract and detached from reality, concentrating power among those who've accumulated the most during the decline."

This framework sees power as historically contingent, not static.

---

✅ I've created a study document titled **"Power Dynamics Synthesis"** with these frameworks, detailed citations, and source links. You can find it in the Studies tab or ask me to "add section on economic implications" to expand it further.
```

### Step 2: Verify study was created
1. Click "Studies" tab in sidepanel
2. Look for study titled "Power Dynamics Synthesis"

### Expected Behavior:
- ✅ Study appears in list with:
  - Title: "Power Dynamics Synthesis"
  - Preview: First 100 chars of content
  - Source count: "3 videos"
  - Last modified: Current date
  - Version: 1

### Step 3: Open study viewer
1. Click on study card
2. Verify markdown rendering

### Expected Behavior:
- ✅ Study opens in viewer with:
  - Formatted markdown (headings, quotes, lists)
  - Clickable source links to YouTube videos
  - Export button visible
  - Metadata (created date, version, sources)

### Validation:
```javascript
// In console
const db = await indexedDB.open('YouTubeCollections', 8);
db.onsuccess = () => {
  const tx = db.result.transaction(['studies'], 'readonly');
  tx.objectStore('studies').getAll().onsuccess = (e) => {
    const studies = e.target.result;
    console.log('Studies:', studies);
    console.log('First study version history:', studies[0].changeHistory);
  };
};
```

Expected output:
```
Studies: [{ studyId: 'uuid...', title: 'Power Dynamics Synthesis', version: 1, ... }]
First study version history: [{ operation: 'create', timestamp: 1698765432000, ... }]
```

---

## Journey 5: Study Iteration (Append)

### Step 1: Request study expansion
Type in chat: "Add a section on economic financialization to the Power Dynamics study"

### Expected Behavior:
- ✅ Agent recognizes existing study reference
- ✅ Searches for relevant content on financialization
- ✅ Generates new section
- ✅ Appends to existing study
- ✅ Confirmation message with version update

Example response:
```
I've added a new section on economic financialization to your "Power Dynamics Synthesis" study (now version 2).

## Added Section: Economic Financialization

The financialization of economies concentrates power in abstract financial instruments rather than productive assets (Secret History #2, 42:15):

> "When economies shift from manufacturing to finance, power moves from those who make things to those who control debt and speculation."

This creates a gerontocratic advantage because elderly populations hold more financial assets, while youth carry debt...

---

The study now includes 4 frameworks and 12 source videos. Would you like to explore contradictions between these theories?
```

### Step 2: Verify study version update
1. Navigate to Studies tab
2. Open "Power Dynamics Synthesis"

### Expected Behavior:
- ✅ Version number: 2
- ✅ Last modified: Updated to current time
- ✅ Content includes new section at bottom
- ✅ Change history shows 2 entries:
  - Entry 1: create
  - Entry 2: append

### Validation:
```javascript
// Check version history
const study = await StudyRepository.get(studyId);
console.log('Version:', study.version);  // Should be 2
console.log('Change history:', study.changeHistory);
// Should show 2 entries: create, append
```

---

## Journey 6: Study Export

### Step 1: Export study as markdown
1. Open study in viewer
2. Click "Export as Markdown" button

### Expected Behavior:
- ✅ Browser download dialog appears
- ✅ Filename: `Power-Dynamics-Synthesis.md`
- ✅ File size: ~5-15KB

### Step 2: Open exported file
1. Open downloaded `.md` file in text editor or Markdown viewer

### Expected Content:
```markdown
# Power Dynamics Synthesis

*Created*: 2025-10-28
*Last Modified*: 2025-10-28
*Version*: 2

## Sources

- [Secret History #2: How Societies Collapse](https://youtube.com/watch?v=abc123)
- [Secret History #3: Death by Gerontocracy](https://youtube.com/watch?v=def456)

---

# Power Dynamics Synthesis

## Framework Comparison

### 1. Class-Based Power (Videos #2, #3, #5)

Power flows through a finance-intelligence-religion nexus (Secret History #2, 28:15):

> "The elite create a middle class that functions as rent seekers..."

[... rest of content ...]
```

### Validation:
- ✅ All section headers (H1, H2, H3) render correctly
- ✅ Blockquotes are properly formatted
- ✅ YouTube URLs are clickable
- ✅ Timestamps are present (e.g., "28:15")

---

## Journey 7: Power Mode (Force Depth 3)

### Step 1: Use power mode for simple query
Type in chat: "/power What videos discuss society?"

### Expected Behavior:
- ✅ Model tier indicator: "Power Mode: Qwen 14B..."
- ✅ Response uses Depth 3 even though query is simple
- ✅ Execution time longer (5-10s vs. 2-3s for Depth 1)
- ✅ Response includes more detailed analysis than Journey 2

### Validation:
- Confirm Depth 3 model was used despite simple query
- Execution time >3s (slower than Depth 1)
- Response quality higher (more detailed)

---

## Performance Validation

### Step 1: Test execution times
Run these queries and measure:

1. **Depth 1**: "What videos discuss X?"  
   → Target: <3 seconds

2. **Depth 2**: "What is gerontocracy?"  
   → Target: <10 seconds

3. **Depth 3**: "Compare power theories"  
   → Target: <30 seconds

### Step 2: Check VRAM usage
In terminal where Ollama is running:
```bash
ollama ps
```

Expected output:
```
NAME           SIZE    PROCESSOR  UNTIL
qwen3:4b       2.8GB   100% GPU   4 minutes from now
```

After Depth 3 query:
```
NAME           SIZE    PROCESSOR  UNTIL
qwen3:4b       2.8GB   100% GPU   4 minutes from now
qwen2.5:14b    8.9GB   100% GPU   4 minutes from now
```

After 5 minutes idle (Depth 3 should unload):
```
NAME           SIZE    PROCESSOR  UNTIL
qwen3:4b       2.8GB   100% GPU   4 minutes from now
```

### Step 3: Verify storage limits
```javascript
// In console
navigator.storage.estimate().then(estimate => {
  const usedMB = (estimate.usage / 1024 / 1024).toFixed(2);
  const quotaMB = (estimate.quota / 1024 / 1024).toFixed(2);
  console.log(`Storage used: ${usedMB} MB / ${quotaMB} MB`);
  console.log(`Percentage: ${(estimate.usage / estimate.quota * 100).toFixed(1)}%`);
});
```

Expected for 10 videos:
```
Storage used: 2.5 MB / 50000 MB
Percentage: 0.005%
```

---

## Edge Case Testing

### Test 1: Ollama offline
1. Stop Ollama: `killall ollama`
2. Try to save a video

Expected:
- ✅ Error message: "Ollama isn't running. Start it with: ollama serve"
- ✅ No crash or silent failure

### Test 2: Missing model
1. Ensure `qwen2.5:14b` is not pulled
2. Ask synthesis question

Expected:
- ✅ Fallback message: "Using faster model (Depth 2). For best synthesis, ensure Qwen2.5:14B is running."
- ✅ Query still completes with Depth 2

### Test 3: Empty database
1. Clear database: `indexedDB.deleteDatabase('YouTubeCollections')`
2. Reload extension
3. Ask question: "What is gerontocracy?"

Expected:
- ✅ Response: "No videos saved yet. Save some YouTube videos to start building your knowledge base."

---

## Success Criteria Summary

✅ **Journey 1**: Video saved with 5-10 sections, all embeddings valid  
✅ **Journey 2**: Simple query completes in <3s with Depth 1  
✅ **Journey 3**: Factual query returns sections in <10s with Depth 2  
✅ **Journey 4**: Synthesis creates study in <30s with Depth 3  
✅ **Journey 5**: Study appended successfully, version incremented  
✅ **Journey 6**: Markdown export works correctly  
✅ **Journey 7**: Power mode forces Depth 3 override  
✅ **Performance**: All timing targets met  
✅ **Storage**: <50MB for 100 videos  
✅ **Edge cases**: Graceful degradation on failures  

---

## Troubleshooting

### Issue: "Model not found" error
**Solution**: Pull required models:
```bash
ollama pull embeddinggemma
ollama pull qwen3:4b
ollama pull qwen3:8B
ollama pull qwen2.5:14b
```

### Issue: Slow embedding generation (>2 minutes per video)
**Solution**: 
- Check Ollama VRAM usage: `ollama ps`
- Ensure GPU is being used (not CPU fallback)
- Close other GPU-intensive applications

### Issue: Study not appearing in Studies tab
**Solution**:
- Open console, check for errors
- Verify study was created: `StudyRepository.getAll()`
- Reload extension

### Issue: VRAM overflow (OOM errors)
**Solution**:
- Ensure only Depth 1 (4B) is always loaded
- Check Depth 3 unloads after queries
- Reduce model sizes if needed (8B → 7B, 14B → 7B)

---

## Next Steps

After completing quickstart:
1. Generate 10+ test videos for performance testing
2. Validate storage efficiency at 50, 100 video scale
3. User acceptance testing with real philosophical content
4. Performance profiling for query execution bottlenecks
