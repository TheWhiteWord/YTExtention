// Unit test for execute-agent-command context pass-through (design/018 phase 3,
// tasks/CHAT-CONTEXT-DESIGN.md): thin context refs { type: 'video'|'study', id,
// title? } in payload.context.items must reach PipelineOrchestrator.executeAgent
// and be resolved server-side into videoIds/studyIds that scope the analysis.
//
// Two layers are locked in:
// (A) The REAL background.js router (case 'execute-agent-command') forwards
//     payload.context as executeAgent's third argument, and the agent-progress
//     notification additively carries message/progress for the extension bridge
//     (src/shared/bridge/extension.ts) while keeping the raw pipeline fields.
// (B) PipelineOrchestrator._resolveAgentContext resolves refs against the REAL
//     VideoEntryRepository/StudyRepository on the mock IndexedDB, and
//     executeAgent passes the resolved ids into analysisPipeline.execute params
//     (context videoIds win over command-line ids; no context = unchanged).
//
// Bare-instance pattern from tests/unit/background/execute-agent-command.test.js
// and tests/unit/background/studies-update.test.js.
//
// Also locks in the optional `instructions` directive (design/018 study preview
// Regenerate, user decision 2027-01-01 answer B): payload.instructions reaches
// executeAgent as the fourth argument, executeAgent merges it into the analysis
// params as `instructions` when non-empty (absent/blank = params unchanged), and
// AnalysisPipeline appends it as a 'User directive:' section to the synthesis
// prompt only when present (byte-identical prompt when absent).

import { YouTubeCollectionsBackground } from '../../../background.js';
import PipelineOrchestrator from '../../../services/PipelineOrchestrator.js';
import AnalysisPipeline from '../../../services/pipelines/AnalysisPipeline.js';
import { saveActiveProfile } from '../../../services/ProviderProfile.js';
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';
import { StudyRepository } from '../../../models/StudyRepository.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';
import { setupMockIDB } from '../../mocks/idb-mock.js';
import assert from 'node:assert';

class ExecuteAgentCommandContextTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Agent Command Context Pass-through';

    // Mock IndexedDB (Node has no native IDB) before constructing the repos.
    setupMockIDB();

    // Deterministic offline embedding stub: StudyRepository.create generates an
    // embedding and the real generateEmbedding needs a configured endpoint. A
    // null embedding is a supported state (studies-update.test.js does the same).
    this._originalGenerateEmbedding = EmbeddingService.generateEmbedding;
    EmbeddingService.generateEmbedding = async () => null;

    // Real repos — context resolution must hit the real storage layer.
    this.videoRepo = new VideoEntryRepository();
    this.studyRepo = new StudyRepository();

    // (A) Bare background instance off the prototype — skips the constructor
    // (AIStatusManager timers, chrome wiring). Stub orchestrator captures the
    // (command, onProgress, context, instructions) quadruple.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    this.agentCalls = [];
    this.progressCallbacks = [];
    bg.pipelineOrchestrator = {
      executeAgent: async (command, onProgress, context, instructions) => {
        this.agentCalls.push({ command, context, instructions });
        this.progressCallbacks.push(onProgress);
        return {
          type: 'analysis',
          status: 'completed',
          result: { title: 'Analysis: transformers', content: 'Body', tags: ['ai'] },
        };
      },
    };
    this.bg = bg;

    // Capture the progress notifications the case emits via chrome.runtime.
    // Set AFTER the background.js import so the module-level `new
    // YouTubeCollectionsBackground()` still sees no chrome and skips wiring.
    this.sentMessages = [];
    globalThis.chrome = {
      runtime: {
        sendMessage: (message) => {
          this.sentMessages.push(message);
          return Promise.resolve();
        },
      },
    };

    // Drive the REAL message router, same shape as chrome.runtime.sendMessage.
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });

    // (B) Bare orchestrator off the prototype — skips the constructor (pipeline
    // wiring); only the deps executeAgent/_resolveAgentContext touch. The
    // analysisPipeline stub captures the params it receives.
    this.orch = Object.create(PipelineOrchestrator.prototype);
    this.orch.videoEntryRepo = this.videoRepo;
    this.orch.studyRepo = this.studyRepo;
    this.pipelineCalls = [];
    this.orch.analysisPipeline = {
      execute: async (mode, params, onProgress) => {
        this.pipelineCalls.push({ mode, params });
        return { type: mode, status: 'completed', result: {} };
      },
    };

    // (C) Bare AnalysisPipeline off the prototype for the synthesis-prompt
    // directive tests — only aiClient is touched (_synthesizeSingle /
    // _comparePerspectives build their prompt, then call aiClient.generate).
    // resolveTaskCall needs a configured model, seeded in runAllTests via
    // saveActiveProfile (ProviderProfile falls back to its memory store here:
    // globalThis.chrome has no storage.local in this suite).
    this.pipeline = Object.create(AnalysisPipeline.prototype);
    this.generatedPrompts = [];
    this.pipeline.aiClient = {
      generate: async (model, prompt, options) => {
        this.generatedPrompts.push(prompt);
        return { content: options?.format === 'json' ? '{}' : 'stub content' };
      },
    };

    this.entryId = null;
    this.studyId = null;
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction.call(this);
      this.passed++;
      this.results.push({ testName, passed: true });
      console.log(`   ✅ ${testName}`);
    } catch (error) {
      this.failed++;
      this.results.push({ testName, passed: false, message: error.message });
      console.log(`   ❌ ${testName}: ${error.message}`);
    }
  }

  // Seed one real video entry and one real study for the resolution tests.
  async seed() {
    const saved = await this.videoRepo.create({
      youtubeId: 'ctxTest0001',
      canonicalUrl: 'https://www.youtube.com/watch?v=ctxTest0001',
      title: 'Context Test Video',
      channelTitle: 'Test Channel',
      durationSeconds: 612,
      tags: [],
      collections: [],
      aiInsights: {
        summary: 'A video used to test agent context resolution.',
        suggestedCategory: null,
        generatedTags: [],
      },
    });
    this.entryId = saved.videoEntryId;

    this.studyId = await this.studyRepo.create({
      title: 'Context Test Study',
      content: '# Context Test Study\n\nContent for context resolution testing.',
      sourceVideoIds: ['dQw4w9WgXcQ'],
      category: 'test-category',
      tags: ['test-tag'],
      metadata: { type: 'manual' },
    });
  }

  // (a) handleMessage forwards payload.context to executeAgent as arg 3.
  async testContextIsForwardedToExecuteAgent() {
    const context = {
      items: [{ type: 'video', id: this.entryId, title: 'Context Test Video' }],
    };
    const res = await this.send('execute-agent-command', {
      command: '/analyze "transformers" --depth=standard',
      context,
    });

    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(res.result.status, 'completed', 'result carries the agent status');
    assert.strictEqual(this.agentCalls.length, 1, 'executeAgent called exactly once');
    assert.strictEqual(
      this.agentCalls[0].command,
      '/analyze "transformers" --depth=standard',
      'command string passed through unchanged',
    );
    assert.deepStrictEqual(
      this.agentCalls[0].context,
      context,
      'context object forwarded as the third executeAgent argument',
    );
  }

  // (c) No context -> legacy call shape: executeAgent receives null/undefined.
  async testNoContextKeepsLegacyCallShape() {
    this.agentCalls.length = 0;
    const res = await this.send('execute-agent-command', {
      command: '/gaps "machine learning" --depth=deep',
    });

    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(this.agentCalls.length, 1, 'executeAgent called exactly once');
    assert.ok(
      this.agentCalls[0].context == null,
      'no context in payload -> executeAgent third argument is null/undefined',
    );
  }

  // (b) agent-progress additively carries message/progress for the bridge.
  async testAgentProgressCarriesBridgeFieldsAdditively() {
    this.sentMessages.length = 0;
    this.progressCallbacks.length = 0;

    const res = await this.send('execute-agent-command', {
      command: '/analyze "transformers" --depth=quick',
    });
    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(this.progressCallbacks.length, 1, 'onProgress callback captured');

    // Raw AnalysisPipeline progress shape: stage object + allStages array.
    this.progressCallbacks[0]({
      currentStage: { label: 'Embedding sections', index: 1 },
      allStages: [{}, {}, {}],
    });

    const progressMessages = this.sentMessages.filter(
      (message) => message?.kind === 'agent-progress',
    );
    assert.strictEqual(progressMessages.length, 1, 'one agent-progress notification emitted');
    const payload = progressMessages[0].payload;

    // Bridge fields (src/shared/bridge/extension.ts reads payload.message/progress).
    assert.strictEqual(
      payload.message,
      'Embedding sections',
      'bridge label comes from currentStage.label',
    );
    assert.strictEqual(
      payload.progress,
      67,
      'bridge percent derived from stage index over allStages length',
    );

    // Original pipeline fields intact (additive only).
    assert.deepStrictEqual(
      payload.currentStage,
      { label: 'Embedding sections', index: 1 },
      'original currentStage field preserved',
    );
    assert.strictEqual(payload.allStages.length, 3, 'original allStages field preserved');
  }

  // Bridge label falls back to 'Working' when the progress object has no label.
  async testAgentProgressFallsBackToWorking() {
    this.sentMessages.length = 0;
    this.progressCallbacks.length = 0;

    const res = await this.send('execute-agent-command', {
      command: '/analyze "transformers" --depth=quick',
    });
    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);

    this.progressCallbacks[0]({});
    this.progressCallbacks[0](undefined);

    const progressMessages = this.sentMessages.filter(
      (message) => message?.kind === 'agent-progress',
    );
    assert.strictEqual(progressMessages.length, 2, 'both notifications emitted');
    for (const message of progressMessages) {
      assert.strictEqual(message.payload.message, 'Working', 'label falls back to Working');
      assert.strictEqual(message.payload.progress, undefined, 'no numeric progress to forward');
    }
  }

  // _resolveAgentContext: a saved video item resolves to videoIds.
  async testResolveAgentContextResolvesSavedVideoItem() {
    const resolved = await this.orch._resolveAgentContext({
      items: [{ type: 'video', id: this.entryId, title: 'Context Test Video' }],
    });

    assert.deepStrictEqual(resolved.videoIds, [this.entryId], 'video item resolved to videoIds');
    assert.deepStrictEqual(resolved.studyIds, [], 'no study items -> empty studyIds');
    assert.strictEqual(resolved.items.length, 1, 'resolved item kept for contextItems');
  }

  // _resolveAgentContext: unknown video ids and malformed study ids are skipped.
  async testResolveAgentContextSkipsUnknownAndMalformedIds() {
    const resolved = await this.orch._resolveAgentContext({
      items: [
        { type: 'video', id: 'missing-entry-id' },
        { type: 'study', id: 'not-a-uuid' },
        { type: 'video', id: this.entryId },
      ],
    });

    assert.deepStrictEqual(
      resolved.videoIds,
      [this.entryId],
      'unknown video id skipped, saved id kept',
    );
    assert.deepStrictEqual(resolved.studyIds, [], 'malformed study id skipped');
    assert.strictEqual(resolved.items.length, 1, 'only the resolved item is kept');
  }

  // _resolveAgentContext: a saved study item resolves to studyIds.
  async testResolveAgentContextResolvesSavedStudyItem() {
    const resolved = await this.orch._resolveAgentContext({
      items: [{ type: 'study', id: this.studyId, title: 'Context Test Study' }],
    });

    assert.deepStrictEqual(resolved.studyIds, [this.studyId], 'study item resolved to studyIds');
    assert.deepStrictEqual(resolved.videoIds, [], 'no video items -> empty videoIds');
  }

  // executeAgent: context videoIds win over command-line videoIds.
  async testExecuteAgentContextVideoIdsWinOverInlineIds() {
    this.pipelineCalls.length = 0;
    const result = await this.orch.executeAgent(
      '/analyze inline-1,inline-2 "transformers" --depth=standard',
      () => {},
      { items: [{ type: 'video', id: this.entryId }] },
    );

    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    assert.strictEqual(this.pipelineCalls.length, 1, 'analysisPipeline.execute called once');
    const { mode, params } = this.pipelineCalls[0];
    assert.strictEqual(mode, 'analyze', 'analyze mode dispatched');
    assert.deepStrictEqual(
      params.videoIds,
      [this.entryId],
      'context-resolved videoIds override the command-line ids',
    );
    assert.strictEqual(params.topic, 'transformers', 'parsed topic preserved');
    assert.strictEqual(params.depth, 'standard', 'parsed depth preserved');
    assert.strictEqual(params.contextItems.length, 1, 'context items passed through');
  }

  // executeAgent with no context (legacy 2-arg call): params unchanged.
  async testExecuteAgentWithoutContextLeavesParamsUnchanged() {
    this.pipelineCalls.length = 0;
    const result = await this.orch.executeAgent(
      '/analyze inline-1,inline-2 "transformers" --depth=standard',
      () => {},
    );

    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    const { params } = this.pipelineCalls[0];
    assert.deepStrictEqual(
      params.videoIds,
      ['inline-1', 'inline-2'],
      'command-line videoIds preserved when no context is passed',
    );
    assert.strictEqual(params.studyIds, undefined, 'no studyIds injected');
    assert.strictEqual(params.contextItems, undefined, 'no contextItems injected');
    assert.strictEqual(params.instructions, undefined, 'no instructions injected');
    assert.strictEqual(params.topic, 'transformers', 'parsed topic preserved');
    assert.strictEqual(params.depth, 'standard', 'parsed depth preserved');
  }

  // executeAgent: resolved study ids pass through to the pipeline params.
  async testExecuteAgentPassesResolvedStudyIdsThrough() {
    this.pipelineCalls.length = 0;
    const result = await this.orch.executeAgent(
      '/analyze "transformers" --depth=quick',
      () => {},
      { items: [{ type: 'study', id: this.studyId }] },
    );

    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    const { params } = this.pipelineCalls[0];
    assert.deepStrictEqual(params.studyIds, [this.studyId], 'study ids passed to the pipeline');
    assert.strictEqual(params.videoIds, undefined, 'no video context -> no videoIds override');
    assert.strictEqual(params.contextItems.length, 1, 'context items passed through');
  }

  // executeAgent: the gaps branch keeps its domain mapping and takes context params.
  async testExecuteAgentGapsKeepsDomainMappingWithContext() {
    this.pipelineCalls.length = 0;
    const result = await this.orch.executeAgent(
      '/gaps "machine learning" --depth=deep',
      () => {},
      { items: [{ type: 'video', id: this.entryId }] },
    );

    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    const { mode, params } = this.pipelineCalls[0];
    assert.strictEqual(mode, 'gaps', 'gaps mode dispatched');
    assert.strictEqual(params.domain, 'machine learning', 'topic mapped to domain');
    assert.deepStrictEqual(params.videoIds, [this.entryId], 'context videoIds passed to gaps');
  }

  // (a) handleMessage forwards payload.instructions (trimmed) to executeAgent
  // as the fourth argument, alongside the context third argument.
  async testInstructionsAreForwardedToExecuteAgent() {
    this.agentCalls.length = 0;
    const context = {
      items: [{ type: 'video', id: this.entryId, title: 'Context Test Video' }],
    };
    const res = await this.send('execute-agent-command', {
      command: '/analyze "transformers" --depth=standard',
      context,
      instructions: '  focus on conclusions  ',
    });

    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(this.agentCalls.length, 1, 'executeAgent called exactly once');
    assert.strictEqual(
      this.agentCalls[0].instructions,
      'focus on conclusions',
      'instructions trimmed and forwarded as the fourth executeAgent argument',
    );
    assert.deepStrictEqual(
      this.agentCalls[0].context,
      context,
      'context still forwarded as the third argument',
    );
  }

  // (a2) Absent/blank payload.instructions stays null (legacy callers).
  async testBlankOrAbsentInstructionsStayNull() {
    this.agentCalls.length = 0;
    let res = await this.send('execute-agent-command', {
      command: '/analyze "transformers"',
      instructions: '   ',
    });
    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(this.agentCalls[0].instructions, null, 'blank instructions -> null');

    this.agentCalls.length = 0;
    res = await this.send('execute-agent-command', { command: '/analyze "transformers"' });
    assert.strictEqual(res.success, true, `execute-agent-command failed: ${res.error}`);
    assert.strictEqual(this.agentCalls[0].instructions, null, 'absent instructions -> null');
  }

  // (b) executeAgent merges a non-empty directive into the analysis params of
  // all three branches (analyze / compare / gaps).
  async testExecuteAgentMergesInstructionsIntoParams() {
    this.pipelineCalls.length = 0;
    let result = await this.orch.executeAgent(
      '/analyze "transformers" --depth=standard',
      () => {},
      null,
      'focus on conclusions',
    );
    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    assert.strictEqual(this.pipelineCalls[0].mode, 'analyze', 'analyze mode dispatched');
    assert.strictEqual(
      this.pipelineCalls[0].params.instructions,
      'focus on conclusions',
      'directive merged into analyze params',
    );

    this.pipelineCalls.length = 0;
    result = await this.orch.executeAgent(
      '/compare v1,v2 "transformers"',
      () => {},
      null,
      'focus on conclusions',
    );
    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    assert.strictEqual(this.pipelineCalls[0].mode, 'compare', 'compare mode dispatched');
    assert.strictEqual(
      this.pipelineCalls[0].params.instructions,
      'focus on conclusions',
      'directive merged into compare params',
    );

    this.pipelineCalls.length = 0;
    result = await this.orch.executeAgent(
      '/gaps "machine learning"',
      () => {},
      null,
      'focus on conclusions',
    );
    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    assert.strictEqual(this.pipelineCalls[0].mode, 'gaps', 'gaps mode dispatched');
    assert.strictEqual(this.pipelineCalls[0].params.domain, 'machine learning', 'topic mapped to domain');
    assert.strictEqual(
      this.pipelineCalls[0].params.instructions,
      'focus on conclusions',
      'directive merged into gaps params',
    );
  }

  // (b2) A blank directive at the orchestrator level leaves params untouched.
  async testExecuteAgentBlankInstructionsLeaveParamsUnchanged() {
    this.pipelineCalls.length = 0;
    const result = await this.orch.executeAgent(
      '/analyze "transformers" --depth=standard',
      () => {},
      null,
      '   ',
    );

    assert.strictEqual(result.status, 'completed', `agent execution failed: ${result.error?.message}`);
    const { params } = this.pipelineCalls[0];
    assert.strictEqual(params.instructions, undefined, 'blank directive not merged');
    assert.strictEqual(params.topic, 'transformers', 'parsed topic preserved');
    assert.strictEqual(params.depth, 'standard', 'parsed depth preserved');
  }

  // (c) _withDirective returns the prompt byte-identical when no directive.
  async testWithDirectiveIsByteIdenticalWhenAbsent() {
    const prompt = 'Line one\nLine two\n';
    assert.strictEqual(this.pipeline._withDirective(prompt, null), prompt, 'null directive -> unchanged');
    assert.strictEqual(this.pipeline._withDirective(prompt), prompt, 'omitted directive -> unchanged');
    assert.strictEqual(this.pipeline._withDirective(prompt, ''), prompt, 'empty directive -> unchanged');
    assert.strictEqual(this.pipeline._withDirective(prompt, '   '), prompt, 'blank directive -> unchanged');
    assert.strictEqual(this.pipeline._withDirective(prompt, 42), prompt, 'non-string directive -> unchanged');
  }

  // (c2) The analyze synthesis prompt (_synthesizeSingle) carries the directive
  // only when present, appended after the unchanged base prompt.
  async testSynthesizeSinglePromptIncludesDirectiveOnlyWhenPresent() {
    const videoSections = [
      {
        video: { title: 'Transformers Explained' },
        videoId: 'v1',
        sections: [{ chapterTitle: 'Attention', text: 'Attention is all you need.' }],
        chunks: [{ startTimestamp: 10, transcriptText: 'Query key value.' }],
      },
    ];

    this.generatedPrompts.length = 0;
    await this.pipeline._synthesizeSingle(videoSections, 'transformers');
    const withoutDirective = this.generatedPrompts[0];
    assert.ok(!withoutDirective.includes('User directive:'), 'no directive section when absent');

    this.generatedPrompts.length = 0;
    await this.pipeline._synthesizeSingle(videoSections, 'transformers', 'focus on conclusions');
    const withDirective = this.generatedPrompts[0];
    assert.ok(
      withDirective.includes('User directive: focus on conclusions'),
      'directive section appended when present',
    );
    assert.ok(
      withDirective.startsWith(withoutDirective),
      'directive appended after the byte-identical base prompt',
    );
  }

  // (c3) The compare synthesis prompt (_comparePerspectives) carries the
  // directive only when present.
  async testComparePerspectivesPromptIncludesDirectiveOnlyWhenPresent() {
    const analyses = [
      { videoTitle: 'Video A', analysis: 'Analysis A' },
      { videoTitle: 'Video B', analysis: 'Analysis B' },
    ];

    this.generatedPrompts.length = 0;
    await this.pipeline._comparePerspectives(analyses, 'transformers');
    const withoutDirective = this.generatedPrompts[0];
    assert.ok(!withoutDirective.includes('User directive:'), 'no directive section when absent');

    this.generatedPrompts.length = 0;
    await this.pipeline._comparePerspectives(analyses, 'transformers', null, null, null, 'focus on conclusions');
    const withDirective = this.generatedPrompts[0];
    assert.ok(
      withDirective.includes('User directive: focus on conclusions'),
      'directive section appended when present',
    );
    assert.ok(
      withDirective.startsWith(withoutDirective),
      'directive appended after the byte-identical base prompt',
    );
  }

  // (c4) Gaps assembles result.content from the coverage analysis (no
  // free-text synthesis call), so the directive rides on _analyzeCoverage's
  // prompt — only when present.
  async testAnalyzeCoveragePromptIncludesDirectiveOnlyWhenPresent() {
    const concepts = [{ concept: 'c1', coverage: 'covered' }];
    const curriculum = { foundations: ['c1'], core: [], advanced: [] };

    this.generatedPrompts.length = 0;
    await this.pipeline._analyzeCoverage(concepts, 'ml', curriculum);
    const withoutDirective = this.generatedPrompts[0];
    assert.ok(!withoutDirective.includes('User directive:'), 'no directive section when absent');

    this.generatedPrompts.length = 0;
    await this.pipeline._analyzeCoverage(concepts, 'ml', curriculum, 'focus on conclusions');
    const withDirective = this.generatedPrompts[0];
    assert.ok(
      withDirective.includes('User directive: focus on conclusions'),
      'directive section appended when present',
    );
    assert.ok(
      withDirective.startsWith(withoutDirective),
      'directive appended after the byte-identical base prompt',
    );
  }

  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    try {
      await this.seed();
      // Seed a provider profile so resolveTaskCall works in the synthesis-prompt
      // tests (same pattern as tests/integration/AnalysisPipeline.test.js).
      await saveActiveProfile({
        preset: 'Toolbox',
        baseUrl: 'http://127.0.0.1:8000',
        model: 'test-model',
        embedModel: 'embedding',
      });
      await this.runTest(
        'payload.context is forwarded to pipelineOrchestrator.executeAgent as the third argument',
        this.testContextIsForwardedToExecuteAgent,
      );
      await this.runTest(
        'no context keeps the legacy call shape (third argument null/undefined)',
        this.testNoContextKeepsLegacyCallShape,
      );
      await this.runTest(
        'agent-progress additively carries message/progress for the bridge with original fields intact',
        this.testAgentProgressCarriesBridgeFieldsAdditively,
      );
      await this.runTest(
        "agent-progress falls back to 'Working' when the progress object has no label",
        this.testAgentProgressFallsBackToWorking,
      );
      await this.runTest(
        '_resolveAgentContext resolves a saved video item to videoIds',
        this.testResolveAgentContextResolvesSavedVideoItem,
      );
      await this.runTest(
        '_resolveAgentContext skips unknown video ids and malformed study ids',
        this.testResolveAgentContextSkipsUnknownAndMalformedIds,
      );
      await this.runTest(
        '_resolveAgentContext resolves a saved study item to studyIds',
        this.testResolveAgentContextResolvesSavedStudyItem,
      );
      await this.runTest(
        'executeAgent context videoIds win over command-line videoIds',
        this.testExecuteAgentContextVideoIdsWinOverInlineIds,
      );
      await this.runTest(
        'executeAgent with no context (legacy 2-arg call) leaves analysis params unchanged',
        this.testExecuteAgentWithoutContextLeavesParamsUnchanged,
      );
      await this.runTest(
        'executeAgent passes resolved study ids through to the pipeline params',
        this.testExecuteAgentPassesResolvedStudyIdsThrough,
      );
      await this.runTest(
        'executeAgent gaps branch keeps its domain mapping and takes context params',
        this.testExecuteAgentGapsKeepsDomainMappingWithContext,
      );
      await this.runTest(
        'payload.instructions is trimmed and forwarded to executeAgent as the fourth argument',
        this.testInstructionsAreForwardedToExecuteAgent,
      );
      await this.runTest(
        'blank or absent payload.instructions stays null (legacy callers)',
        this.testBlankOrAbsentInstructionsStayNull,
      );
      await this.runTest(
        'executeAgent merges a non-empty directive into analyze/compare/gaps params',
        this.testExecuteAgentMergesInstructionsIntoParams,
      );
      await this.runTest(
        'executeAgent with a blank directive leaves analysis params unchanged',
        this.testExecuteAgentBlankInstructionsLeaveParamsUnchanged,
      );
      await this.runTest(
        '_withDirective returns the prompt byte-identical when no directive is given',
        this.testWithDirectiveIsByteIdenticalWhenAbsent,
      );
      await this.runTest(
        'analyze synthesis prompt includes the directive only when present',
        this.testSynthesizeSinglePromptIncludesDirectiveOnlyWhenPresent,
      );
      await this.runTest(
        'compare synthesis prompt includes the directive only when present',
        this.testComparePerspectivesPromptIncludesDirectiveOnlyWhenPresent,
      );
      await this.runTest(
        'gaps coverage-analysis prompt includes the directive only when present',
        this.testAnalyzeCoveragePromptIncludesDirectiveOnlyWhenPresent,
      );
    } finally {
      EmbeddingService.generateEmbedding = this._originalGenerateEmbedding;
      delete globalThis.chrome;
    }

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: this.category,
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed || 1),
      results: this.results,
    };
  }
}

// Self-executing runner: importing background.js alone does not call process.exit, so a bare
// `node <file>` run would hang with the event loop alive. This makes the test bounded.
if (import.meta.url === `file://${process.argv[1]}`) {
  new ExecuteAgentCommandContextTestSuite()
    .runAllTests()
    .then((summary) => {
      console.log(
        `\n📊 ${summary.passed}/${summary.total} passed (${Math.round(summary.successRate * 100)}%)`,
      );
      process.exit(summary.failed > 0 ? 1 : 0);
    })
    .catch((e) => {
      console.error('Test runner crashed:', e);
      process.exit(1);
    });
}

export { ExecuteAgentCommandContextTestSuite };
