// EmbeddingService.test.js - Unit tests for embed-model resolution (spec 015)
// Tests: empty embedModel → throws (model is required), named embedModel →
// forwarded verbatim, no-endpoint → loud throw, any real vector length accepted.
// Network goes to a local stub matching the AIClient contract (the ai-client
// suite's pattern). EmbeddingService statically imports aiClient + getActiveProfile,
// so we drive both via the in-memory ProviderProfile store + a stub server.

import { EmbeddingService } from '../../../services/EmbeddingService.js';
import { saveActiveProfile, __testing__ as ppTesting } from '../../../services/ProviderProfile.js';
import http from 'node:http';

class EmbeddingServiceTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    this.server = null;
    this.port = 0;
    this.requests = [];
    this.responses = new Map();
  }

  assert(name, condition, detail = '') {
    this.testResults.push({ testName: name, passed: Boolean(condition), message: detail });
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
          body: body ? JSON.parse(body) : null
        });
        const route = req.url.replace('/v1/', '');
        const handler = this.responses.get(route) || (() => ({ status: 200, json: { data: [{ embedding: [0.1, 0.2, 0.3] }] } }));
        const out = handler(body ? JSON.parse(body) : null);
        res.writeHead(out.status || 200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out.json || {}));
      });
    });
    await new Promise(r => this.server.listen(0, '127.0.0.1', r));
    this.port = this.server.address().port;
    return this.port;
  }

  async stopStub() {
    if (this.server) await new Promise(r => this.server.close(r));
  }

  setProfile({ baseUrl, embedModel }) {
    return saveActiveProfile({ baseUrl: `http://127.0.0.1:${this.port}`, embedModel });
  }

  // Force the no-endpoint state. getActiveProfile resolves storage() at call
  // time: chrome.storage.local when a fake `chrome` is installed (suite context),
  // otherwise the module's in-memory fallback. Write to BOTH via their own
  // async set() so the cleared profile is what getActiveProfile actually reads.
  async clearEndpoint() {
    const cleared = { preset: 'custom', baseUrl: '', apiKey: '', model: '', embedModel: '' };
    const fb = ppTesting._fallbackStorage();
    await fb.set({ aiProviderProfile: cleared });
    if (typeof chrome !== 'undefined' && chrome?.storage?.local?.set) {
      const r = chrome.storage.local.set({ aiProviderProfile: cleared });
      if (r && typeof r.then === 'function') await r; // flush async chrome store
    }
  }

  resetService() {
    EmbeddingService.cache = new Map();
    EmbeddingService._resolvedDimensions = null;
  }

  lastRequest() {
    return this.requests[this.requests.length - 1];
  }

  async test_emptyModelThrowsLoud() {
    // embedModel '' is no longer auto-detect: the Settings UI requires it, so
    // an empty value reaching resolveEmbedModel is a genuine misconfiguration.
    this.resetService();
    await this.setProfile({ baseUrl: '', embedModel: '' });

    let threw = false, msg = '';
    try {
      await EmbeddingService.generateEmbedding('some text');
    } catch (e) {
      threw = true; msg = e.message;
    }
    this.assert('empty embedModel → throws', threw);
    this.assert('error is actionable (set Embeddings Model message)', /Embeddings Model/i.test(msg), msg);
  }

  async test_namedModelForwarded() {
    this.responses.set('embeddings', () => ({
      status: 200,
      json: { data: [{ embedding: [0.5, 0.6, 0.7] }] }
    }));
    this.resetService();
    this.requests = [];
    await this.setProfile({ baseUrl: '', embedModel: 'nomic-embed-text' });

    const result = await EmbeddingService.generateEmbedding('some text');

    this.assert('named embedModel returned verbatim in request', this.lastRequest().body.model === 'nomic-embed-text');
    this.assert('named embedModel returns a vector', result instanceof Float32Array && result.length === 3);
  }

  async test_noEndpointThrowsLoud() {
    this.resetService();
    this.clearEndpoint();

    let threw = false, msg = '';
    try {
      await EmbeddingService.generateEmbedding('some text');
    } catch (e) {
      threw = true; msg = e.message;
    }
    this.assert('no endpoint configured → throws', threw);
    this.assert('error is actionable (base URL message)', /base URL/i.test(msg), msg);
  }

  // Build a Float32Array of `dim` elements that is already normalized.
  static makeNormalizedVector(dim) {
    const v = new Float32Array(dim);
    for (let i = 0; i < dim; i++) v[i] = Math.random() - 0.5;
    let sum = 0;
    for (let i = 0; i < dim; i++) sum += v[i] * v[i];
    const mag = Math.sqrt(sum);
    for (let i = 0; i < dim; i++) v[i] /= mag;
    return v;
  }

  async test_non768DimAccepted() {
    // Gate T1: a 1536-dim model must be accepted end-to-end.
    const dim = 1536;
    this.responses.set('embeddings', () => ({
      status: 200,
      json: { data: [{ embedding: Array.from(EmbeddingServiceTestSuite.makeNormalizedVector(dim)) }] }
    }));
    this.resetService();
    this.requests = [];
    await this.setProfile({ baseUrl: '', embedModel: 'nomic-embed-text' });

    const result = await EmbeddingService.generateEmbedding('some text');
    this.assert('1536-dim embedding accepted', result instanceof Float32Array && result.length === dim);
    this.assert('resolvedDim records 1536', EmbeddingService.resolvedDim === dim);
  }

  async test_emptyEmbeddingResponseDegradesToNull() {
    // Empty embedding from endpoint is caught by generateEmbedding → returns null
    // (graceful degradation; loud path is reserve for no-endpoint misconfig).
    this.responses.set('embeddings', () => ({ status: 200, json: { data: [] } }));
    this.resetService();
    this.requests = [];
    await this.setProfile({ baseUrl: '', embedModel: 'nomic-embed-text' });

    const result = await EmbeddingService.generateEmbedding('some text');
    this.assert('empty embedding response → null (not throw)', result === null);
  }

  async test_hashTextIsPublicAndStable() {
    // hashText is public (renamed from _hashText) and returns stable 32-bit hash.
    const hash1 = EmbeddingService.hashText('hello world');
    const hash2 = EmbeddingService.hashText('hello world');
    const hash3 = EmbeddingService.hashText('different text');

    this.assert('hashText is a function', typeof EmbeddingService.hashText === 'function');
    this.assert('hashText returns same hash for same text', hash1 === hash2, `${hash1} !== ${hash2}`);
    this.assert('hashText returns different hash for different text', hash1 !== hash3, `${hash1} === ${hash3}`);
    this.assert('hashText returns string', typeof hash1 === 'string');
  }

  async runAll() {
    console.log('\n' + '='.repeat(70));
    console.log('EmbeddingService Test Suite (015)');
    console.log('='.repeat(70));

    this.port = await this.startStub();
    try {
      const tests = [
        () => this.test_emptyModelThrowsLoud(),
        () => this.test_namedModelForwarded(),
        () => this.test_noEndpointThrowsLoud(),
        () => this.test_non768DimAccepted(),
        () => this.test_emptyEmbeddingResponseDegradesToNull(),
        () => this.test_hashTextIsPublicAndStable()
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

  async runAllTests() {
    await this.runAll();
    return {
      category: 'Embedding Service (015)',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration: 0,
      successRate: this.passed / Math.max(1, this.passed + this.failed),
      results: this.testResults
    };
  }
}

if (process.argv[1]?.endsWith('embedding-service.test.js')) {
  const suite = new EmbeddingServiceTestSuite();
  suite.runAll().then(ok => process.exit(ok ? 0 : 1));
}

export { EmbeddingServiceTestSuite };
