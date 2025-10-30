# Quickstart: Mode-Based Pipeline Architecture

**Feature**: Mode-Based Pipeline Architecture  
**Date**: 2025-10-30  
**Purpose**: End-to-end validation test for both Chat and Agent modes

---

## Prerequisites

✅ Chrome browser installed  
✅ Ollama running locally with qwen3:4B model loaded  
✅ Extension loaded in Chrome (load unpacked from project root)  
✅ At least 10 videos in library (for meaningful testing)  
✅ IndexedDB populated with video metadata and transcripts

**Quick Check**:
```bash
# Verify Ollama is running
ollama list | grep qwen3:4B

# Should show qwen3:4B model available
```

---

## Part 1: Chat Mode - Retrieval & Context (5 minutes)

### 1.1 Open Extension
1. Navigate to any YouTube video
2. Click extension icon → Opens side panel
3. Verify **Chat Mode** is active (toggle should show "Chat Mode")

**Expected**: Side panel shows chat interface with message input

### 1.2 Test Retrieval
1. Type: `"Find videos about machine learning"`
2. Press Enter
3. Wait for results (~2 seconds)

**Expected**:
- 5-8 video cards displayed
- Each card shows: thumbnail, title, channel, relevance score
- Each card has **[Add Context]** button

### 1.3 Attach Context
1. Click **[Add Context]** on 2 videos
2. Verify context bar appears above chat: `📹 2 videos attached [Clear]`
3. Type: `"How do these videos relate to neural networks?"`
4. Press Enter

**Expected**:
- Response starts streaming within 2 seconds
- Response references both attached videos by title
- Context bar remains visible

### 1.4 Clear Context
1. Click **[Clear]** in context bar
2. Verify context bar disappears
3. Type: `"What is backpropagation?"` (general knowledge query)

**Expected**:
- Response doesn't reference library videos
- Conversational answer from qwen3:4B

---

## Part 2: Chat Mode - CRUD Operations (3 minutes)

### 2.1 Find Videos to Tag
1. Type: `"Find videos from 3Blue1Brown"`
2. Click **[Add Context]** on 2 results

**Expected**: Context bar shows `📹 2 videos attached`

### 2.2 Tag Videos
1. Type: `"Tag these as 'mathematics'"`
2. Press Enter

**Expected**:
```
✅ Tagged 2 videos as 'mathematics'
- [Video 1 Title]
- [Video 2 Title]
```

### 2.3 Add to Collection
1. Type: `"Add these to my Learning collection"`
2. Press Enter

**Expected**:
```
✅ Added 2 videos to Learning collection
```

### 2.4 Delete Video (with confirmation)
1. Type: `"Delete the first one from my library"`
2. Press Enter

**Expected**:
```
⚠️ Are you sure you want to delete "[Video Title]"?
   This will remove the video and all associated data.
```

3. Type: `"Yes"`
4. Press Enter

**Expected**: `✅ Video deleted from library`

---

## Part 3: Chat Mode - Save Conversation (2 minutes)

### 3.1 Have Conversation
1. Clear context if needed
2. Type: `"Explain the difference between supervised and unsupervised learning"`
3. Wait for response
4. Type: `"Give me examples of each"`
5. Wait for response

**Expected**: 10+ messages in conversation history

### 3.2 Save as Study
1. Type: `/save-study "Machine Learning Basics"`
2. Press Enter

**Expected**:
```
✅ Study created: "Machine Learning Basics"
📊 Based on conversation (12 messages, 0 video sources)
```

### 3.3 Verify Study Searchable
1. Type: `"Find study about machine learning"`
2. Press Enter

**Expected**: Study card appears in results with 📄 icon

---

## Part 4: Agent Mode - Analysis Pipeline (10 minutes)

### 4.1 Switch to Agent Mode
1. Click **[Agent Mode]** toggle at top of side panel
2. Verify UI changes to Agent Mode layout:
   - Command input field
   - [Execute] button
   - [History ▾] dropdown
   - [Help] button

**Expected**: Agent Mode interface visible

### 4.2 Execute Quick Analysis
1. In command field, type: `/analyze "deep learning" --depth=quick`
2. Click **[Execute]**
3. Observe progress tree

**Expected** (completes in ~5 seconds):
```
Executing: ANALYSIS Pipeline (Quick)
Elapsed: 4.2s

✅ 1. Broad Retrieval
   └─ Found 8 videos (0.79 avg)
✅ 2. Synthesis
   └─ Generated analysis from summaries
```

4. Result viewer appears with:
   - Topic: Deep Learning
   - Sources: 8 videos
   - Preview of markdown content
   - **[View Full Study]** and **[Save as Study]** buttons

### 4.3 Execute Standard Analysis
1. Type: `/analyze "neural networks"`
2. Click **[Execute]**
3. Observe progress tree

**Expected** (completes in ~10 seconds):
```
Executing: ANALYSIS Pipeline (Standard)
Elapsed: 9.8s

✅ 1. Broad Retrieval
   └─ Found 10 videos (0.76 avg)
✅ 2. LLM Filtering
   └─ Confirmed 6 relevant videos
✅ 3. Focused Retrieval
   └─ Retrieved 18 sections
✅ 4. Synthesis
   └─ Generated structured analysis
```

4. Result has more detailed content than quick mode

### 4.4 Execute Deep Analysis
1. Type: `/analyze "reinforcement learning" --depth=deep`
2. Click **[Execute]**
3. Watch progress tree expand

**Expected** (completes in ~20 seconds):
```
Executing: ANALYSIS Pipeline (Deep)
Elapsed: 18.7s

✅ 1. Broad Retrieval
   └─ Found 7 videos (0.82 avg)
✅ 2. LLM Filtering
   └─ Confirmed 5 relevant videos
✅ 3. Focused Retrieval
   └─ Retrieved 15 sections
✅ 4. Deep Retrieval
   └─ Validated 28 chunks
✅ 5. Theme Organization
   └─ Identified 3 themes
✅ 6. Theme Analysis
   └─ Analyzed 3 themes
✅ 7. Final Synthesis
   └─ Generated comprehensive study
```

4. Result has thematic organization, richer citations

### 4.5 Save Analysis as Study
1. Click **[Save as Study]**
2. Enter title: `"Reinforcement Learning Deep Dive"`
3. Add tags: `reinforcement-learning, deep-analysis`
4. Click **[Save]**

**Expected**: `✅ Study saved successfully`

---

## Part 5: Agent Mode - Comparison Pipeline (5 minutes)

### 5.1 Find Videos to Compare
1. Return to Chat Mode
2. Type: `"Find videos about backpropagation"`
3. Note 3 video IDs from results (shown in URLs or metadata)

### 5.2 Execute Comparison
1. Switch to Agent Mode
2. Type: `/compare video-id-1,video-id-2,video-id-3 "approach to backpropagation"`
3. Click **[Execute]**

**Expected** (completes in ~12 seconds):
```
Executing: COMPARISON Pipeline (Standard)
Elapsed: 11.3s

✅ 1. Extract
   └─ Extracted 9 sections (3 per video)
✅ 2. Individual Analysis
   └─ Analyzed 3 perspectives
✅ 3. Comparative Synthesis
   └─ Generated comparison
```

4. Result shows:
   - Overview section
   - Per-video summaries
   - Similarities across videos
   - Differences in approach
   - Synthesis

---

## Part 6: Agent Mode - Connections Pipeline (3 minutes)

### 6.1 Select Video for Connection Analysis
1. Note video ID of an intermediate-level video (e.g., "Neural Networks Part 2")

### 6.2 Execute Connections
1. Type: `/connections video-id`
2. Click **[Execute]**

**Expected** (completes in ~3 seconds):
```
Executing: CONNECTIONS Pipeline
Elapsed: 2.8s

✅ 1. Load Source Video
   └─ Loaded: "Neural Networks Basics"
✅ 2. Get Candidates
   └─ Found 47 videos
✅ 3. Run Discovery
   └─ Applied 5 strategies
✅ 4. Filter & Rank
   └─ Found 12 connections
✅ 5. Format Results
   └─ Grouped by type
```

3. Result shows connection map:
   - Prerequisites (3)
   - Follow-ups (5)
   - Similar Themes (4)
   - Each with confidence score and reason

---

## Part 7: Agent Mode - Timeline Pipeline (5 minutes)

### 7.1 Execute Timeline
1. Type: `/timeline "web development"`
2. Click **[Execute]**

**Expected** (completes in ~10 seconds):
```
Executing: TIMELINE Pipeline
Elapsed: 9.5s

✅ 1. Semantic Retrieval
   └─ Found 15 relevant videos
✅ 2. Build Dependency Graph
   └─ Detected 8 prerequisites
✅ 3. Topological Sort
   └─ Ordered 15 videos
✅ 4. Group by Difficulty
   └─ Foundational: 5, Core: 7, Advanced: 3
✅ 5. Format as Study
   └─ Generated learning path
```

3. Result shows learning path:
   - Stage 1: Foundational (Start Here)
     - HTML/CSS Basics
     - JavaScript Fundamentals
   - Stage 2: Core Concepts
     - DOM Manipulation
     - Async JavaScript
   - Stage 3: Advanced Topics
     - React/Vue frameworks
     - Build tools

---

## Part 8: Agent Mode - Gap Analysis (5 minutes)

### 8.1 Execute Gap Analysis
1. Type: `/gaps "machine learning"`
2. Click **[Execute]**

**Expected** (completes in ~12 seconds):
```
Executing: GAP ANALYSIS Pipeline
Elapsed: 11.8s

✅ 1. Find Domain Videos
   └─ Found 23 videos
✅ 2. Extract Concepts
   └─ Extracted 45 concepts
✅ 3. Analyze Coverage
   └─ Categorized concepts
```

3. Result shows:
   - Well Covered (60%)
     - Neural networks (12 videos)
     - Backpropagation (8 videos)
   - Partially Covered (30%)
     - Optimization algorithms (2 videos) → Suggestion: Find Adam, RMSprop tutorials
   - Missing Topics (10%)
     - Regularization techniques
     - Cross-validation

---

## Part 9: Context Selector Modal (3 minutes)

### 9.1 Test from Chat Mode
1. Switch to Chat Mode
2. Type: `"Compare these videos"` (without context)
3. System prompts: `"Which videos would you like to compare?"`
4. Click **[Select Videos]** button

**Expected**: ContextSelector modal opens full-screen

### 9.2 Use Modal
1. Search field auto-focused
2. Type: `"machine learning"`
3. Filter: Select **● Videos** radio
4. Click **[Select]** on 3 video cards
5. Verify checkmarks appear

**Expected**: Bottom bar shows `Selected: 3 videos [Clear] [Continue]`

### 9.3 Finalize Selection
1. Click **[Continue]**
2. Modal closes
3. Context bar shows `📹 3 videos attached`

---

## Part 10: Error Handling (3 minutes)

### 10.1 Test No Videos Found
**Agent Mode**:
1. Type: `/analyze "quantum computing"` (assuming no videos in library)
2. Click **[Execute]**

**Expected**: `⚠️ No videos found for topic. Try broadening your search terms.`

### 10.2 Test Invalid Command
1. Type: `/analyze` (missing topic)
2. Click **[Execute]**

**Expected**: `❌ Invalid command syntax. Use: /analyze [topic] or /analyze [video-ids] [topic]`

### 10.3 Test Ollama Unavailable
1. Stop Ollama: `ollama stop` (in terminal)
2. Switch to Chat Mode
3. Type: `"Find videos about AI"`
4. Press Enter

**Expected**: `⚠️ AI service unavailable. Check that Ollama is running.`

5. Restart Ollama: `ollama serve`
6. Retry query

**Expected**: Works normally

---

## Part 11: Mode Switching State Preservation (2 minutes)

### 11.1 Chat to Agent Mid-Operation
**Chat Mode**:
1. Attach 2 videos to context
2. Type a message (don't send yet)

**Switch to Agent Mode**:
3. Click **[Agent Mode]** toggle
4. Verify Agent UI appears

**Switch back to Chat Mode**:
5. Click **[Chat Mode]** toggle

**Expected**:
- Context bar still shows 2 videos attached
- Message input preserved
- Conversation history intact

### 11.2 Agent to Chat During Pipeline
**Agent Mode**:
1. Start long-running pipeline: `/analyze "AI" --depth=deep`
2. Immediately click **[Chat Mode]** toggle

**Expected**:
- Warning modal: `⚠️ Pipeline in progress. Switching modes will cancel it. Continue?`
3. Click **[Cancel]**

**Expected**: Stays in Agent Mode, pipeline continues

---

## Part 12: Performance Validation (2 minutes)

### 12.1 Chat Mode Streaming
1. Type long query: `"Explain the history of machine learning from the 1950s to today"`
2. Measure time to first token

**Expected**: First chunk appears within 2 seconds

### 12.2 Agent Mode Progress Updates
1. Execute: `/analyze "deep learning" --depth=standard`
2. Measure time between stage updates

**Expected**: Each stage update within 500ms of stage completion

### 12.3 Context Selector Search
1. Open ContextSelector
2. Type search query
3. Measure time to results

**Expected**: Results appear within 1 second (for library with 100+ videos)

---

## Success Criteria Checklist

### Chat Mode
- [  ] Retrieval displays video cards within 2 seconds
- [  ] Context attachment shows in context bar
- [  ] Context-aware responses reference attached videos
- [  ] CRUD operations confirm actions
- [  ] Conversation can be saved as study
- [  ] Chat commands work (`/save-study`, `/help`)

### Agent Mode
- [  ] Quick depth completes in ~5 seconds
- [  ] Standard depth completes in ~10 seconds
- [  ] Deep depth completes in ~20 seconds
- [  ] Progress tree shows real-time updates
- [  ] All 5 pipeline types execute successfully
- [  ] Results can be saved as studies

### Shared Features
- [  ] ContextSelector modal works from both modes
- [  ] Mode switching preserves state appropriately
- [  ] Error messages are user-friendly
- [  ] Studies created by both modes are searchable

### Performance
- [  ] Chat streaming starts within 2 seconds
- [  ] Progress updates within 500ms latency
- [  ] Context selector search within 1 second
- [  ] Pipeline parallelization visible (total time < sum of call times)

---

## Troubleshooting

### Extension Not Loading
```bash
# Check manifest errors in chrome://extensions
# Reload extension after code changes
```

### Ollama Connection Issues
```bash
# Verify Ollama is running
curl http://127.0.0.1:11434/api/tags

# Should return JSON with model list
```

### IndexedDB Empty
```bash
# Save a few YouTube videos first via content script
# Or import test data using db_utils/debug-db-reset.html
```

### Progress Tree Not Updating
```javascript
// Check browser console for callback errors
// Verify onProgress function is being called
```

---

## Next Steps After Quickstart

If all checks pass:
1. ✅ Mark Phase 2 (Task Planning) as ready
2. Create `tasks.md` with numbered implementation tasks
3. Begin Phase 3 (Implementation) following roadmap

If issues found:
1. Document failures in issue tracker
2. Revisit design in Phase 1 artifacts
3. Update contracts as needed
4. Re-run quickstart after fixes
