// AIClient.test.js - Unit tests for universal AI client (spec 010 P2)
// Tests: URL/auth resolution from profile, OpenAI payload shapes, response
// normalization, provider extras gating. Network calls go to a local stub.

import { AIClient } from '../../../services/AIClient.js';
import http from 'node:http';

const TOOLBOX_PROFILE = {
  preset: 'toolbox',
  baseUrl: 'http://127.0.0.1:8000',
  apiKey: '',
  model: 'qwen-4b',
  embedModel: 'embedding'
};

const CLOUD_PROFILE = {
  preset: 'custom',
  baseUrl: 'http://127.0.0.1:8000',
  apiKey: 'sk-test-123',
  model: 'gpt-x',
  embedModel: ''
};

class AIClientTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    this.server = null;
    this.requests = [];   // captured {method, url, headers, body}
    this.responses = new Map(); // route -> (body) => ({status, json})
  }

  assert(name, condition, detail = '') {
    this.testResults.push({ name, passed: Boolean(condition), error: detail });
    if (condition) this.passed++; else this.failed++;
    console.log(`${condition ? '✅' : '❌'} ${name}${detail && !condition ? ` — ${detail}` : ''}`);
  }

  async startStub() {
    this.server = http.createServer((req, res) => {
      let body = '';
      req.on('data', c => body += c);
      req.on('end', () => {
        this.requests.push({
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: body ? JSON.parse(body) : null
        });
        const route = req.url.replace('/v1/', '');
        const handler = this.responses.get(route) || (() => ({ status: 200, json: {} }));
        const out = handler(body ? JSON.parse(body) : null);
        res.writeHead(out.status || 200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out.json || {}));
      });
    });
    await new Promise(r => this.server.listen(0, '127.0.0.1', r));
    return this.server.address().port;
  }

  async stopStub() {
    if (this.server) await new Promise(r => this.server.close(r));
  }

  clientWith(profile) {
    return new AIClient({ profile: { ...profile, baseUrl: `http://127.0.0.1:${this.port}` }, timeout: 3000 });
  }

  lastRequest() {
    return this.requests[this.requests.length - 1];
  }

  async test_chatPayloadAndNormalization() {
    this.responses.set('chat/completions', () => ({
      status: 200,
      json: { choices: [{ message: { role: 'assistant', content: 'HELLO', tool_calls: [{ id: 't1' }] }, finish_reason: 'stop' }] }
    }));
    const client = this.clientWith(TOOLBOX_PROFILE);
    const result = await client.chat('qwen-4b', [{ role: 'user', content: 'hi' }], { temperature: 0.4, maxTokens: 100 });

    const req = this.lastRequest();
    this.assert('chat posts to /v1/chat/completions', req.url === '/v1/chat/completions');
    this.assert('chat body has model+messages', req.body.model === 'qwen-4b' && Array.isArray(req.body.messages));
    this.assert('maxTokens mapped to max_tokens', req.body.max_tokens === 100);
    this.assert('temperature passed', req.body.temperature === 0.4);
    this.assert('no auth header without apiKey', !req.headers.authorization);

    this.assert('content normalized', result.content === 'HELLO');
    this.assert('message carries tool_calls', Array.isArray(result.message.tool_calls));
    this.assert('raw preserved', Boolean(result.raw.choices));
  }

  async test_authHeaderWhenApiKeySet() {
    this.responses.set('chat/completions', () => ({ status: 200, json: { choices: [{ message: { content: 'x' } }] } }));
    const client = this.clientWith(CLOUD_PROFILE);
    await client.chat('gpt-x', [{ role: 'user', content: 'hi' }]);
    this.assert('Bearer auth sent when apiKey set',
      this.lastRequest().headers.authorization === 'Bearer sk-test-123');
  }

  async test_providerExtrasGating() {
    // Local presets carry the portable thinking control (llama.cpp/vLLM
    // chat-template kwargs); cloud-ish custom preset must NOT
    this.responses.set('chat/completions', () => ({ status: 200, json: { choices: [{ message: { content: 'x' } }] } }));

    const toolbox = this.clientWith(TOOLBOX_PROFILE);
    await toolbox.chat('m', [], {});
    this.assert('local preset defaults enable_thinking false',
      this.lastRequest().body.chat_template_kwargs?.enable_thinking === false);

    const cloud = this.clientWith(CLOUD_PROFILE);
    await cloud.chat('gpt-x', [], {});
    this.assert('custom preset sends no template kwargs',
      this.lastRequest().body.chat_template_kwargs === undefined);

    const t2 = this.clientWith(TOOLBOX_PROFILE);
    await t2.chat('m', [], { thinkingMode: 'on' });
    this.assert('explicit opt-in enables thinking', this.lastRequest().body.chat_template_kwargs?.enable_thinking === true);
  }

  async test_qwenSamplingApplied() {
    // Qwen model on local preset → recommended instruct defaults
    this.responses.set('chat/completions', () => ({ status: 200, json: { choices: [{ message: { content: 'x' } }] } }));

    const toolbox = this.clientWith(TOOLBOX_PROFILE);
    await toolbox.chat('qwen-4b', [], {});
    let body = this.lastRequest().body;
    this.assert('qwen instruct defaults: temperature 0.7', body.temperature === 0.7);
    this.assert('qwen instruct defaults: top_p 0.8', body.top_p === 0.8);
    this.assert('qwen instruct defaults: top_k 20', body.top_k === 20);
    this.assert('qwen instruct defaults: presence_penalty 1.5', body.presence_penalty === 1.5);

    // explicit caller value wins over recommendation
    const t2 = this.clientWith(TOOLBOX_PROFILE);
    await t2.chat('qwen-4b', [], { temperature: 0.2 });
    this.assert('explicit temperature overrides qwen default',
      this.lastRequest().body.temperature === 0.2);

    // non-Qwen model gets no sampling defaults
    const t3 = this.clientWith(TOOLBOX_PROFILE);
    await t3.chat('lexi-8b', [], {});
    body = this.lastRequest().body;
    this.assert('non-qwen model gets no auto sampling', body.temperature === undefined && body.top_k === undefined);

    // cloud-ish custom preset: no sampling even for qwen id
    const cloud = this.clientWith(CLOUD_PROFILE);
    await cloud.chat('qwen-cloud-turbo', [], {});
    body = this.lastRequest().body;
    this.assert('custom preset sends no sampling defaults', body.temperature === undefined && body.top_k === undefined);

    // thinking mode uses thinking table
    const t4 = this.clientWith(TOOLBOX_PROFILE);
    await t4.chat('qwen-4b', [], { thinkingMode: 'on' });
    body = this.lastRequest().body;
    this.assert('qwen thinking defaults: temperature 1.0', body.temperature === 1.0);
    this.assert('qwen thinking defaults: top_p 0.95', body.top_p === 0.95);
  }

  async test_generateWrapper() {
    this.responses.set('chat/completions', () => ({
      status: 200,
      json: { choices: [{ message: { role: 'assistant', content: 'PROMPT-REPLY' } }] }
    }));
    const client = this.clientWith(TOOLBOX_PROFILE);
    const result = await client.generate('qwen-4b', 'do thing');
    const req = this.lastRequest();
    this.assert('generate wraps prompt as user message',
      req.body.messages.length === 1 && req.body.messages[0].content === 'do thing');
    this.assert('generate returns content', result.content === 'PROMPT-REPLY');
  }

  async test_embeddings() {
    this.responses.set('embeddings', () => ({
      status: 200,
      json: { object: 'list', data: [{ index: 0, object: 'embedding', embedding: [0.1, 0.2, 0.3] }] }
    }));
    const client = this.clientWith(TOOLBOX_PROFILE);
    const result = await client.embeddings('embedding', 'some text');
    const req = this.lastRequest();

    this.assert('embeddings posts input field', req.body.input === 'some text');
    this.assert('embedding returned and dims computed',
      result.embedding.length === 3 && result.dimensions === 3);
  }

  async test_embeddingsServerDefaultWhenNoModel() {
    this.responses.set('embeddings', () => ({
      status: 200, json: { data: [{ embedding: [1] }] }
    }));
    const client = this.clientWith({ ...CLOUD_PROFILE, embedModel: '' });
    await client.embeddings('', 'text');
    this.assert('empty model omitted (server default)', this.lastRequest().body.model === undefined);
  }

  async test_emptyEmbeddingRejected() {
    this.responses.set('embeddings', () => ({ status: 200, json: { data: [] } }));
    const client = this.clientWith(TOOLBOX_PROFILE);
    let threw = false;
    try { await client.embeddings('embedding', 'text'); } catch (_) { threw = true; }
    this.assert('empty embedding throws', threw);
  }

  async test_listModels() {
    this.responses.set('models', () => ({
      status: 200,
      json: { data: [{ id: 'a' }, { id: 'b' }] }
    }));
    const client = this.clientWith(TOOLBOX_PROFILE);
    const result = await client.listModels();
    this.assert('models listed', result.models.length === 2 && result.models[1].id === 'b');
    this.assert('GET used for model list', this.lastRequest().method === 'GET');
  }

  async test_isAvailableTrueAndFalse() {
    const client = this.clientWith(TOOLBOX_PROFILE);
    this.responses.set('models', () => ({ status: 200, json: { data: [] } }));
    this.assert('isAvailable true on 200', await client.isAvailable() === true);

    this.responses.set('models', () => ({ status: 503, json: {} }));
    this.assert('isAvailable false on 5xx', await client.isAvailable() === false);
  }

  async test_clientErrorNotRetried() {
    // 400 must fail fast (no retry storm)
    let hits = 0;
    this.responses.set('chat/completions', () => { hits++; return { status: 400, json: {} }; });
    const client = this.clientWith(TOOLBOX_PROFILE);
    let threw = false;
    try { await client.chat('m', [], { timeout: 2000 }); } catch (_) { threw = true; }
    this.assert('400 throws', threw);
    this.assert('400 not retried (single attempt)', hits === 1, `hits=${hits}`);
  }

  async test_transientErrorRetried() {
    let hits = 0;
    this.responses.set('chat/completions', () => {
      hits++;
      return hits < 3 ? { status: 503, json: {} } : { status: 200, json: { choices: [{ message: { content: 'ok-after-retry' } }] } };
    });
    const client = this.clientWith(TOOLBOX_PROFILE);
    const result = await client.chat('m', [], { timeout: 5000 });
    this.assert('503 retried then succeeds', result.content === 'ok-after-retry');
    this.assert('recovers within MAX_TRANSIENT_RETRIES+1 attempts', hits === AIClient.MAX_TRANSIENT_RETRIES + 1, `hits=${hits}`);
  }

  async runAll() {
    console.log('\n' + '='.repeat(70));
    console.log('AIClient Test Suite (010 P2)');
    console.log('='.repeat(70));

    this.port = await this.startStub();
    try {
      const tests = [
        () => this.test_chatPayloadAndNormalization(),
        () => this.test_authHeaderWhenApiKeySet(),
        () => this.test_providerExtrasGating(),
        () => this.test_qwenSamplingApplied(),
        () => this.test_generateWrapper(),
        () => this.test_embeddings(),
        () => this.test_embeddingsServerDefaultWhenNoModel(),
        () => this.test_emptyEmbeddingRejected(),
        () => this.test_listModels(),
        () => this.test_isAvailableTrueAndFalse(),
        () => this.test_clientErrorNotRetried(),
        () => this.test_transientErrorRetried()
      ];
      for (const test of tests) {
        try { await test(); }
        catch (error) { this.assert(test.name, false, error.message); }
      }
    } finally {
      await this.stopStub();
    }

    console.log('='.repeat(70));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log('='.repeat(70) + '\n');
    return this.failed === 0;
  }
  /**
   * Master-runner contract (tests/run-all.js): runAllTests() → summary object.
   */
  async runAllTests() {
    await this.runAll();
    return {
      category: 'AI Client (010 P2)',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration: 0,
      successRate: this.passed / Math.max(1, this.passed + this.failed),
      results: this.testResults
    };
  }
}

if (process.argv[1]?.endsWith('ai-client.test.js')) {
  const suite = new AIClientTestSuite();
  suite.runAll().then(ok => process.exit(ok ? 0 : 1));
}

export { AIClientTestSuite };
