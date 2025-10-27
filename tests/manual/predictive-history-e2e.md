# E2E Chat Testing Guide - Predictive History Dataset

## Dataset Overview
- **4 videos** from "Predictive History" channel
- **Topics**: History, philosophy, geopolitics, religion, power systems, hidden agendas
- **Collections**: 3 videos in "Learning", 1 video in "Favourite"
- **Categories**: Multiple (mixed categories across videos)

---

## 🔍 STEP 1: Pre-Test Verification

### 1.1 Run Diagnostic Script
1. Open sidepanel (if not already open)
2. Right-click sidepanel → **Inspect**
3. Open **Console** tab
4. Paste the diagnostic script from `/tests/manual/sidepanel-diagnostic.js`
5. Press Enter

**Expected Output:**
```
✅ chatTab: VISIBLE
✅ chatInput: VISIBLE
✅ sendChatBtn: VISIBLE
📹 Video Entries: 4 videos
✅ Ollama Connected
📦 Available Models: 14+ (including qwen3:4b, embeddinggemma)
```

### 1.2 Verify Embeddings Exist
In the same DevTools console, run:
```javascript
const dbRequest = indexedDB.open('YouTubeCollections', 5);
dbRequest.onsuccess = (event) => {
  const db = event.target.result;
  const tx = db.transaction(['videoEntries'], 'readonly');
  const store = tx.objectStore('videoEntries');
  const getAllRequest = store.getAll();
  
  getAllRequest.onsuccess = () => {
    const videos = getAllRequest.result;
    console.log(`\n📊 EMBEDDING STATUS:`);
    videos.forEach((video, idx) => {
      const hasEmbedding = video.embedding && video.embedding.length === 768;
      console.log(`  ${hasEmbedding ? '✅' : '❌'} Video ${idx + 1}: "${video.title?.substring(0, 50)}..."`);
      console.log(`      Embedding: ${hasEmbedding ? '768-dim vector ✓' : 'MISSING'}`);
    });
  };
  
  db.close();
};
```

**Expected:** All 4 videos should have 768-dimensional embeddings.

---

## 🎯 STEP 2: Core Chat Scenarios

### Test 2.1: Basic Question (Knowledge Retrieval)
**Objective:** Verify RAG retrieval + answer generation

**Actions:**
1. Click **Chat** tab in sidepanel
2. Type: `"What topics are covered in these videos about power and systems?"`
3. Click **Send** (or press Enter)

**Expected Results:**
- ✅ Answer appears within **20 seconds**
- ✅ Answer mentions: power, systems, religion, geopolitics (from video content)
- ✅ **Sources** section shows 1-3 relevant videos
- ✅ Each source shows: thumbnail, title, channel name
- ✅ Response streams (appears word-by-word, not all at once)

**Pass Criteria:**
- Response time < 20s
- At least 1 source cited
- Answer is contextually relevant (not generic)

---

### Test 2.2: Follow-Up Question (Context Retention)
**Objective:** Verify conversation memory

**Actions:**
1. After Test 2.1 completes, type: `"Can you elaborate on the religious aspects?"`
2. Click **Send**

**Expected Results:**
- ✅ Answer references previous response context
- ✅ Answer focuses on religious themes from the videos
- ✅ Sources may include same or different videos
- ✅ No need to re-explain what videos are about

**Pass Criteria:**
- Model understands "elaborate" refers to previous answer
- Answer builds upon first response
- No repetition of basic context

---

### Test 2.3: Collection-Specific Query
**Objective:** Verify collection filtering works in semantic search

**Actions:**
1. Type: `"What's in my Learning collection?"`
2. Click **Send**

**Expected Results:**
- ✅ Answer mentions **3 videos** (from Learning collection)
- ✅ Does NOT mention the 1 video in Favourite collection
- ✅ Sources show only Learning collection videos

**Pass Criteria:**
- Correct count (3 videos)
- No cross-collection leakage

---

### Test 2.4: Specific Topic Deep Dive
**Objective:** Test semantic search quality

**Actions:**
1. Type: `"Explain the concept of hidden agendas as discussed in these videos"`
2. Click **Send**

**Expected Results:**
- ✅ Answer synthesizes information from multiple videos (if topic appears in >1 video)
- ✅ Answer is specific to video content (not generic Wikipedia-style)
- ✅ Sources cite relevant videos discussing hidden agendas

**Pass Criteria:**
- Answer shows synthesis (combines info from multiple sources if applicable)
- At least 1 source cited
- Answer reflects actual video content

---

## 🧪 STEP 3: Edge Cases

### Test 3.1: Out-of-Scope Question
**Objective:** Verify graceful handling of irrelevant queries

**Actions:**
1. Type: `"How do I bake a chocolate cake?"`
2. Click **Send**

**Expected Results:**
- ✅ Answer states: "No relevant videos found" or similar
- ✅ No sources displayed (or empty sources section)
- ✅ Polite message suggesting the topic isn't in the library

**Pass Criteria:**
- Doesn't hallucinate fake video content
- Clear "not found" messaging

---

### Test 3.2: Empty Query
**Objective:** Verify input validation

**Actions:**
1. Clear chat input
2. Click **Send** button (with empty input)

**Expected Results:**
- ✅ Nothing happens, OR
- ✅ Validation message appears
- ✅ No API call made (check DevTools Network tab)

**Pass Criteria:**
- System doesn't crash
- No wasted Ollama API calls

---

### Test 3.3: Very Long Query
**Objective:** Test input limits

**Actions:**
1. Type a 300-word question (paste a long paragraph)
2. Click **Send**

**Expected Results:**
- ✅ Query is accepted and processed
- ✅ Answer generated successfully
- ✅ No truncation errors

**Pass Criteria:**
- No crashes or errors
- Response is relevant to the long query

---

## 🎨 STEP 4: UI/UX Validation

### Test 4.1: Source Preview Modal
**Objective:** Verify clicking sources opens preview

**Actions:**
1. After any test with sources, click on a **video thumbnail** or **title** in Sources section
2. Preview modal should open

**Expected Results:**
- ✅ Modal displays video metadata (title, channel, description)
- ✅ Thumbnail loads correctly
- ✅ Close button works (click X or outside modal)

**Pass Criteria:**
- Modal opens within 500ms
- All metadata visible
- Modal closes cleanly

---

### Test 4.2: Chat Scrolling
**Objective:** Verify chat history scrolling

**Actions:**
1. Ask 5-6 questions in a row
2. Scroll up in chat messages container
3. Verify oldest messages are visible

**Expected Results:**
- ✅ All messages persist (oldest to newest)
- ✅ Scrolling is smooth
- ✅ New messages auto-scroll to bottom

**Pass Criteria:**
- No message loss
- Auto-scroll works for new messages

---

### Test 4.3: Loading States
**Objective:** Check visual feedback during processing

**Actions:**
1. Ask a question
2. Immediately observe UI during processing

**Expected Results:**
- ✅ Send button shows **loading state** (spinner or disabled)
- ✅ "Thinking..." or loading indicator appears
- ✅ Input is disabled during processing

**Pass Criteria:**
- Clear visual feedback that system is working
- User cannot send duplicate requests while processing

---

## 📊 STEP 5: Performance Metrics

### Test 5.1: Response Time Measurement
**Objective:** Measure end-to-end latency

**Actions:**
1. Open DevTools → Console
2. Before asking a question, run:
```javascript
console.time('chat-response');
```
3. Ask question and wait for complete response
4. When response finishes, run:
```javascript
console.timeEnd('chat-response');
```

**Expected Results:**
- ✅ First token arrives: **< 3 seconds**
- ✅ Full response complete: **< 20 seconds** (for typical 200-word answer)

**Pass Criteria:**
- First token latency < 3s (critical for UX)
- Total time < 20s for standard queries

---

### Test 5.2: Memory Usage
**Objective:** Check for memory leaks

**Actions:**
1. Open DevTools → Performance → Memory
2. Take heap snapshot (baseline)
3. Ask 10 questions in a row
4. Take another heap snapshot
5. Compare sizes

**Expected Results:**
- ✅ Heap growth < 50MB after 10 questions
- ✅ No exponential growth pattern

**Pass Criteria:**
- Reasonable memory usage
- No obvious memory leaks

---

## 🐛 STEP 6: Error Handling

### Test 6.1: Ollama Offline Scenario
**Objective:** Graceful degradation when AI unavailable

**Actions:**
1. Stop Ollama: `ollama stop` (or kill the process)
2. Try asking a question in chat

**Expected Results:**
- ✅ Error message: "Ollama service is offline" or similar
- ✅ No chat crash
- ✅ User is informed clearly

**Pass Criteria:**
- Clear error messaging
- System remains functional (other tabs still work)

---

### Test 6.2: Network Error Recovery
**Objective:** Handle API failures

**Actions:**
1. Open DevTools → Network tab
2. Enable **Offline** mode
3. Ask a question

**Expected Results:**
- ✅ Error message appears
- ✅ Chat doesn't freeze
- ✅ Re-enable network → can retry successfully

**Pass Criteria:**
- No silent failures
- Retry capability works

---

## ✅ SUCCESS CRITERIA SUMMARY

**PASS** if:
- ✅ Basic chat works (Test 2.1-2.4 pass)
- ✅ Sources are cited correctly
- ✅ Context retention works (Test 2.2 passes)
- ✅ Response times < 20s
- ✅ No crashes on edge cases

**FAIL** if:
- ❌ No responses generated
- ❌ No sources cited (when relevant videos exist)
- ❌ Frequent errors or crashes
- ❌ Response times > 60s consistently

---

## 📝 REPORTING TEMPLATE

After completing tests, copy this template and fill it out:

```markdown
# E2E Test Results - Predictive History Dataset

**Date:** [DATE]
**Browser:** Chrome [VERSION]
**Extension Version:** [VERSION]

## Test Results

### Core Scenarios (STEP 2)
- [ ] Test 2.1: Basic Question - PASS / FAIL
- [ ] Test 2.2: Follow-Up - PASS / FAIL
- [ ] Test 2.3: Collection Query - PASS / FAIL
- [ ] Test 2.4: Deep Dive - PASS / FAIL

### Edge Cases (STEP 3)
- [ ] Test 3.1: Out-of-Scope - PASS / FAIL
- [ ] Test 3.2: Empty Query - PASS / FAIL
- [ ] Test 3.3: Long Query - PASS / FAIL

### UI/UX (STEP 4)
- [ ] Test 4.1: Source Preview - PASS / FAIL
- [ ] Test 4.2: Chat Scrolling - PASS / FAIL
- [ ] Test 4.3: Loading States - PASS / FAIL

### Performance (STEP 5)
- First Token Latency: [X]s
- Full Response Time: [X]s
- Memory Usage: [X]MB after 10 queries

### Error Handling (STEP 6)
- [ ] Test 6.1: Ollama Offline - PASS / FAIL
- [ ] Test 6.2: Network Error - PASS / FAIL

## Issues Found
1. [Issue description]
2. [Issue description]

## Overall Assessment
PASS / FAIL

**Notes:** [Any additional observations]
```

---

## 🚀 Quick Start

**Ready to start?** Follow this sequence:

1. ✅ **Verify setup:** Run Step 1 diagnostics
2. ✅ **Core tests:** Run Tests 2.1-2.4 (most critical)
3. ✅ **Edge cases:** Run Tests 3.1-3.3
4. ✅ **UI check:** Run Tests 4.1-4.3
5. ✅ **Performance:** Run Test 5.1 (response time)

**Estimated Time:** 15-20 minutes for full suite

**Let's begin! 🎯**
