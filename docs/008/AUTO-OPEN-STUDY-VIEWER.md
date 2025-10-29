# Auto-Open Study Viewer on Creation

## Overview

When a study is created via the conversational chat interface (using synthesis queries like "Compare power dynamics across videos and create a study"), the system now automatically opens the newly created study in a new browser tab. This eliminates the need for users to manually navigate to the Studies tab to view their newly created study.

## User Experience Flow

### Before
1. User asks: "Compare power dynamics across videos and create a study"
2. AI creates the study and responds with confirmation message
3. User sees: "Study created successfully. You can find it in the Studies tab."
4. User must manually:
   - Switch to Studies tab
   - Find the study in the list
   - Click to open it

### After
1. User asks: "Compare power dynamics across videos and create a study"
2. AI creates the study and responds with confirmation message
3. **System automatically opens the study viewer in a new tab**
4. User can immediately view the newly created study without any manual navigation

## Implementation Details

### Data Flow

```
User Query
   ↓
ChatService.askQuestion()
   ↓
RAGService.executeWithAdaptiveDepth()
   ↓
[Depth 3 → Tool-Calling Agent]
   ↓
ToolCallingAgent.executeQuery()
   ↓
ToolCallingAgent.executeTool('create_study')
   ↓
StudyRepository.create() → returns studyId
   ↓
[studyId propagated back through the stack]
   ↓
sidepanel.handleSendChatMessage() → detects studyId
   ↓
sidepanel.openStudyInNewTab(studyId)
```

### Modified Files

#### 1. `/services/ToolCallingAgent.js`

**Change**: Capture and return `studyId` from `create_study` tool execution

```javascript
// Store full tool result for metadata extraction
executionLog.push({
  iteration: toolCallCount + 1,
  toolName,
  params: toolParams,
  result: toolResult,  // ← Now includes full result
  resultSummary: '...'
});

// Extract studyId from create_study results
const createStudyResult = executionLog.find(log => log.toolName === 'create_study');
const studyId = createStudyResult?.result?.studyId || null;

return {
  response: finalResponse,
  toolsUsed,
  executionLog,
  studyId  // ← New field
};
```

#### 2. `/services/RAGService.js`

**Change**: Propagate `studyId` from ToolCallingAgent through the RAG pipeline

```javascript
// For chunk level (tier 3), use tool-calling agent
if (retrievalLevel === 'chunk') {
  const agent = new ToolCallingAgent();
  const result = await agent.executeQuery(userQuery, 3);
  return {
    response: result.response,
    studyId: result.studyId || null  // ← Capture studyId
  };
}

// For non-agentic responses
return { response: response.response, studyId: null };

// In executeWithAdaptiveDepth return
return {
  response: responseData.response,
  tier,
  model,
  retrievalLevel,
  sources,
  executionTime,
  studyId: responseData.studyId || null  // ← Include in response
};
```

#### 3. `/services/ChatService.js`

**Change**: Include `studyId` in chat response metadata

```javascript
const response = {
  messageId: aiMessage.messageId,
  sessionId: activeSessionId,
  answer: answerText,
  sources: result.sources,
  conversationContext: relevantHistory,
  studyId: result.studyId || null,  // ← New field
  metadata: { /* ... */ }
};
```

#### 4. `/sidepanel.js`

**Change**: Detect `studyId` and auto-open study viewer

```javascript
async handleSendChatMessage() {
  // ... execute query ...
  
  // Update session ID for follow-ups
  this.currentChatSessionId = response.sessionId;
  
  // Auto-open study viewer if a study was created
  if (response.studyId) {
    console.log('📚 Study created, opening viewer:', response.studyId);
    this.openStudyInNewTab(response.studyId);  // ← Automatic navigation
  }
  
  console.log('✅ Chat response complete:', response.metadata);
}
```

## Key Design Decisions

### 1. **Programmatic Propagation (Not in Chat Text)**

The `studyId` is passed through the response metadata, **not embedded in the AI's text response**. This ensures:
- Clean separation of concerns
- No risk of parsing errors
- Consistent behavior regardless of AI response phrasing
- Easy to test and debug

### 2. **Non-Intrusive Behavior**

The study viewer opens in a **new browser tab**, not within the sidepanel. This allows users to:
- Continue the conversation in the chat
- Reference the study while asking follow-up questions
- Keep both contexts (chat and study) visible simultaneously

### 3. **Null Safety**

All layers check for `studyId` existence with safe optional chaining:
```javascript
studyId: result.studyId || null
if (response.studyId) { /* ... */ }
```

This prevents errors when:
- No study is created (non-synthesis queries)
- Tier 1 or 2 queries (no tool-calling)
- Study creation fails

### 4. **Backward Compatibility**

The change is fully backward compatible:
- Existing queries without study creation work unchanged
- Manual study viewing via Studies tab still works
- No breaking changes to existing APIs

## Testing

### Manual Test Case

1. **Prerequisites**:
   - Extension installed and sidepanel open
   - Ollama running with `qwen3:14B` model
   - At least 3-5 videos saved with embeddings

2. **Test Steps**:
   ```
   Open Chat tab → Type:
   "Compare power dynamics across videos and create a study"
   
   Press Enter
   ```

3. **Expected Behavior**:
   - ✅ Chat shows synthesis response
   - ✅ New browser tab opens automatically
   - ✅ Study viewer displays the newly created study
   - ✅ Study has proper markdown formatting
   - ✅ Source video links are clickable

4. **Verification**:
   - Check browser tabs (new tab should appear)
   - Verify study content matches synthesis
   - Confirm source videos are correctly linked
   - Check console for: `📚 Study created, opening viewer: <uuid>`

### Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Non-synthesis query (Depth 1/2) | No study created, no auto-open |
| Study creation fails | Error shown in chat, no auto-open |
| User closes tab immediately | No impact, can re-open from Studies tab |
| Multiple studies in one session | Each auto-opens in separate tab |

## Future Enhancements

### Potential Improvements

1. **User Preference Toggle**:
   ```javascript
   settings: {
     autoOpenStudyViewer: true  // Allow users to disable
   }
   ```

2. **Focus Management**:
   - Option to keep focus on chat tab instead of switching to study
   - Notification badge showing "Study ready"

3. **In-Panel Preview**:
   - Show quick preview of study in chat interface
   - "View Full Study" button as alternative to auto-open

4. **Study List Update**:
   - Highlight newly created study in Studies tab
   - "New" badge for studies created in current session

## Related Documentation

- **Test Guide**: `/tests/integration/agentic-synthesis-journeys/MANUAL-TESTING-GUIDE.md`
- **Study Viewer**: `/lib/StudyViewer.js`
- **Tool Calling**: `/services/ToolCallingAgent.js`
- **Study Management**: `/STUDIES.md`

## Changelog

**Date**: October 29, 2025  
**Version**: Phase 008 - Agentic Knowledge Synthesis  
**Author**: User Request Implementation  

**Changes**:
- Added `studyId` field to ToolCallingAgent response
- Propagated `studyId` through RAGService → ChatService
- Implemented auto-open in sidepanel.handleSendChatMessage()
- Maintained backward compatibility with existing flows
