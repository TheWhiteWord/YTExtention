# Pipeline Orchestrator Contract

**Service**: PipelineOrchestrator  
**Location**: `/services/PipelineOrchestrator.js`  
**Purpose**: Single entry point for all Chat and Agent Mode operations

---

## Class Interface

```javascript
class PipelineOrchestrator {
  constructor(dependencies) {
    // dependencies: { 
    //   embeddingStore, 
    //   videoEntryRepo, 
    //   studyRepo, 
    //   ollamaClient,
    //   ragService (simplified) 
    // }
  }

  // === PUBLIC API ===

  /**
   * Execute Chat Mode operation
   * @param {string} userMessage - Natural language input
   * @param {Context} context - Attached videos/studies (optional)
   * @param {Function} onStream - Callback for streaming responses
   * @returns {Promise<ChatResult>}
   */
  async executeChat(userMessage, context, onStream)

  /**
   * Execute Agent Mode command
   * @param {string} command - Full command string (e.g., "/analyze 'topic'")
   * @param {Function} onProgress - Callback for progress updates
   * @returns {Promise<AgentResult>}
   */
  async executeAgent(command, onProgress)
}
```

---

## Method: executeChat

### Input Contract

```javascript
{
  userMessage: string,        // Non-empty natural language
  context: {
    items: [                  // Optional, can be empty array
      {
        type: "video" | "study",
        id: string,           // Valid videoId or studyId
        title: string,
        summary: string       // Cached summary for context
      }
    ],
    timestamp: number
  } | null,
  onStream: function(chunk: string) | null  // Optional streaming callback
}
```

### Output Contract

```javascript
{
  type: "retrieval" | "crud" | "exploration" | "conversation" | "study-saved",
  data: {
    // Type-specific payload
    
    // For "retrieval":
    results: [
      { videoId, title, channelTitle, relevance, thumbnail }
    ],
    
    // For "crud":
    action: "tag" | "collection" | "notes" | "delete",
    affected: [videoId],
    confirmation: string,
    
    // For "exploration":
    query: "unwatched" | "missing-topics" | "recommendations",
    results: [...],
    analysis: string,
    
    // For "conversation":
    response: string,  // Full response (if not streaming)
    
    // For "study-saved":
    studyId: string,
    title: string
  },
  error: {
    code: string,
    message: string,
    recoverable: boolean
  } | null
}
```

### Error Cases

| Error Code | Trigger | Recovery |
|------------|---------|----------|
| `EMPTY_MESSAGE` | userMessage is empty/whitespace | Ask user to type message |
| `INVALID_CONTEXT_ITEM` | Context references non-existent ID | Filter out, warn user |
| `INTENT_DETECTION_FAILED` | LLM unavailable for intent detection | Default to conversation intent |
| `CRUD_OPERATION_FAILED` | DB write fails | Offer retry |
| `NO_RESULTS` | Retrieval finds 0 videos | Suggest broader search |

---

## Method: executeAgent

### Input Contract

```javascript
{
  command: string,  // Must start with "/" and match known command
                   // Examples:
                   // "/analyze 'machine learning'"
                   // "/analyze video-123,video-456 'neural networks' --depth=deep"
                   // "/compare video-123,video-456 'approach to backprop'"
                   // "/connections video-123"
                   // "/timeline 'web development'"
                   // "/gaps 'data science'"
  
  onProgress: function(update: ProgressUpdate)  // Required callback
}
```

**ProgressUpdate Structure**:
```javascript
{
  pipelineId: string,
  type: "analysis" | "comparison" | "connections" | "timeline" | "gaps",
  status: "running" | "completed" | "failed",
  currentStage: {
    id: string,
    name: string,
    status: "in-progress" | "completed" | "failed",
    progress: number,  // 0-100
    details: string
  },
  allStages: [
    { id, name, status, progress, details }
  ],
  elapsedTime: number,  // milliseconds
  error: { code, message } | null
}
```

### Output Contract

```javascript
{
  type: "analysis" | "comparison" | "connections" | "timeline" | "gaps",
  pipelineId: string,
  status: "completed" | "failed",
  result: {
    // Common fields:
    title: string,
    content: string,  // Markdown
    sources: [videoId],
    metadata: {
      pipelineType: string,
      depth: string | null,
      executionTime: number,
      parameters: object,
      // Type-specific metadata
    },
    
    // For "connections":
    connectionMap: {
      prerequisites: [{ videoId, title, confidence, reason }],
      followUps: [...],
      similar: [...],
      sameAuthor: [...],
      complementary: [...]
    },
    
    // For "timeline":
    learningPath: {
      foundational: [{ videoId, title, reason }],
      core: [...],
      advanced: [...]
    },
    
    // For "gaps":
    gapAnalysis: {
      wellCovered: [{ concept, videoCount }],
      partiallyCovered: [{ concept, suggestion }],
      missing: [{ concept, priority }]
    }
  },
  error: {
    code: string,
    message: string,
    failedStage: string,
    recoverable: boolean
  } | null
}
```

### Error Cases

| Error Code | Trigger | Recovery |
|------------|---------|----------|
| `INVALID_COMMAND` | Command doesn't match pattern | Show help with valid commands |
| `MISSING_PARAMETERS` | Required params not provided | Prompt for parameters |
| `NO_VIDEOS_FOUND` | Retrieval stage finds 0 videos | Suggest different query |
| `OLLAMA_UNAVAILABLE` | LLM server not responding | Show status, offer retry |
| `STAGE_TIMEOUT` | Stage exceeds timeout | Cancel pipeline, offer restart |
| `INSUFFICIENT_DATA` | Too few videos for meaningful analysis | Suggest adding more videos |

---

## Private Methods (Internal Contract)

```javascript
// Intent detection for Chat Mode
_detectChatIntent(userMessage: string, context: Context): Promise<Intent>
// Returns: { type: "retrieval"|"crud"|"exploration"|"conversation"|"save-study", confidence: number }

// Intent execution handlers
_executeRetrieval(query: string, context: Context): Promise<RetrievalResult>
_executeCRUD(params: CRUDParams): Promise<CRUDResult>
_executeExploration(params: ExplorationParams): Promise<ExplorationResult>
_executeConversation(message: string, context: Context, onStream: Function): Promise<ConversationResult>
_saveConversationAsStudy(history: Message[], title: string): Promise<StudyResult>

// Command parsing for Agent Mode
_parseCommand(commandString: string): Promise<ParsedCommand>
// Returns: { command: "analyze"|"compare"|..., parameters: {...}, depth: "quick"|"standard"|"deep" }

// Pipeline selection and execution
_selectPipeline(command: string): Pipeline
_executePipeline(pipeline: Pipeline, params: object, onProgress: Function): Promise<PipelineResult>
```

---

## Dependencies

**Injected Services**:
- `EmbeddingStore`: For semantic search
- `VideoEntryRepository`: For CRUD operations
- `StudyRepository`: For study creation/retrieval
- `OllamaAPIClient`: For LLM calls
- `RAGService` (simplified): For prompt building

**Pipeline Classes** (created by orchestrator):
- `AnalysisPipeline`
- `ChatPipeline`
- `ConnectionsPipeline`
- `TimelinePipeline`

---

## State Management

**No Persistent State** - Orchestrator is stateless between calls.

**Per-Request State**:
- Current pipeline execution (if Agent Mode)
- Streaming buffer (if Chat Mode with streaming)
- Progress callback reference

---

## Performance Requirements

- Intent detection: <1 second
- Command parsing: <100ms
- Chat response streaming: First chunk within 2 seconds
- Agent pipeline: Progress update within 500ms of stage start

---

## Testing Entry Points

```javascript
// Unit tests
describe('PipelineOrchestrator', () => {
  it('should detect retrieval intent', async () => {
    const intent = await orchestrator._detectChatIntent("Find videos about X", null);
    expect(intent.type).toBe("retrieval");
  });
  
  it('should parse analyze command', async () => {
    const parsed = await orchestrator._parseCommand("/analyze 'topic' --depth=deep");
    expect(parsed.command).toBe("analyze");
    expect(parsed.parameters.topic).toBe("topic");
    expect(parsed.depth).toBe("deep");
  });
});

// Integration tests
describe('Chat Mode Integration', () => {
  it('should execute retrieval and return video cards', async () => {
    const result = await orchestrator.executeChat("Find neural network videos", null);
    expect(result.type).toBe("retrieval");
    expect(result.data.results.length).toBeGreaterThan(0);
  });
});

describe('Agent Mode Integration', () => {
  it('should execute analysis pipeline with progress callbacks', async () => {
    let progressUpdates = [];
    const result = await orchestrator.executeAgent(
      "/analyze 'machine learning'",
      (update) => progressUpdates.push(update)
    );
    expect(result.status).toBe("completed");
    expect(progressUpdates.length).toBeGreaterThan(0);
  });
});
```

---

## Backward Compatibility

**Breaking Changes** (intentional):
- Replaces `ChatService.executeQuery()` - No compatibility layer
- Replaces `AICoordinator.route()` - No compatibility layer
- Replaces `ToolCallingAgent.execute()` - No compatibility layer

**Migration Path**:
- Old services moved to `services/archive/`
- UI updated to call `PipelineOrchestrator.executeChat()` instead
- No gradual migration - clean cut after Phase 2 testing

---

## Security Considerations

1. **Command Injection**: Validate command strings before parsing (no eval)
2. **Context Poisoning**: Validate all context item IDs against DB before using
3. **LLM Prompt Injection**: Sanitize user input in prompts (escape special chars)
4. **Resource Limits**: Enforce max context size, max pipeline duration

---

## Monitoring & Logging

**Log Events**:
- Intent detection results (for tuning)
- Command parse failures (for UI improvements)
- Pipeline execution times (for optimization)
- Error frequency by type (for prioritizing fixes)

**Metrics**:
- Chat Mode: Intent detection accuracy, response time
- Agent Mode: Pipeline completion rate, stage duration distribution

---

## Example Usage

```javascript
// Chat Mode - Retrieval
const orchestrator = new PipelineOrchestrator({ 
  embeddingStore, videoEntryRepo, studyRepo, ollamaClient, ragService 
});

const result = await orchestrator.executeChat("Find videos about backpropagation", null);
console.log(result.type); // "retrieval"
console.log(result.data.results); // Array of video cards

// Chat Mode - With Context
const context = {
  items: [
    { type: "video", id: "video-123", title: "Neural Networks", summary: "..." }
  ],
  timestamp: Date.now()
};
await orchestrator.executeChat("How does this relate to CNNs?", context, (chunk) => {
  console.log(chunk); // Streaming response chunks
});

// Agent Mode - Analysis
let stages = [];
const agentResult = await orchestrator.executeAgent(
  "/analyze 'deep learning' --depth=deep",
  (update) => {
    stages = update.allStages;
    console.log(`${update.currentStage.name}: ${update.currentStage.details}`);
  }
);
console.log(agentResult.result.title); // Study title
console.log(agentResult.result.content); // Markdown study
```
