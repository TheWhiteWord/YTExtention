// Unit test for the draft.write / draft.read background router cases.
//
// Unsaved drafts (studyDraft / videoDraft) are session-scoped. The service
// worker always has chrome.storage.session, so routing draft writes through
// here makes them visible to every extension context — including side-panel
// builds that lack direct session access and would otherwise write to a
// different storage area (the observed "preview opens empty" failure).

import { YouTubeCollectionsBackground } from '../../../background.js';
import assert from 'node:assert';

function fakeSessionArea() {
  const map = new Map();
  return {
    map,
    get: async (keys) => {
      if (keys === null) return Object.fromEntries(map);
      const list = Array.isArray(keys) ? keys : [keys];
      const out = {};
      for (const key of list) if (map.has(key)) out[key] = map.get(key);
      return out;
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) map.set(key, value);
    },
    remove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) map.delete(key);
    },
  };
}

class DraftStorageTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Draft Storage Bridge';

    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    this.session = fakeSessionArea();
    const prevChrome = globalThis.chrome;
    globalThis.chrome = { storage: { session: this.session } };
    this.restoreChrome = () => {
      if (prevChrome === undefined) delete globalThis.chrome;
      else globalThis.chrome = prevChrome;
    };
    this.bg = bg;
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.passed += 1;
      this.results.push({ testName, passed: true });
    } catch (error) {
      this.failed += 1;
      this.results.push({ testName, passed: false, message: error.message });
    }
  }

  async runAllTests() {
    await this.runTest('draft.write stores the value under scope:key in session', async () => {
      const res = await this.send('draft.write', {
        scope: 'studyDraft',
        key: 'k1',
        value: { key: 'k1', state: 'open' },
      });
      assert.strictEqual(res.success, true);
      assert.deepStrictEqual(this.session.map.get('studyDraft:k1'), { key: 'k1', state: 'open' });
    });

    await this.runTest('draft.read returns the stored value', async () => {
      await this.send('draft.write', { scope: 'videoDraft', key: 'k2', value: { key: 'k2' } });
      const res = await this.send('draft.read', { scope: 'videoDraft', key: 'k2' });
      assert.strictEqual(res.success, true);
      assert.deepStrictEqual(res.data.value, { key: 'k2' });
    });

    await this.runTest('draft.read returns null for an unknown key', async () => {
      const res = await this.send('draft.read', { scope: 'studyDraft', key: 'nope' });
      assert.strictEqual(res.success, true);
      assert.strictEqual(res.data.value, null);
    });

    await this.runTest('draft.write rejects a missing payload field', async () => {
      const res = await this.send('draft.write', { scope: 'studyDraft', key: 'k3' });
      assert.strictEqual(res.success, false);
      assert.ok(res.error.includes('draft.write'));
    });

    await this.runTest('draft.read rejects a missing scope/key', async () => {
      const res = await this.send('draft.read', {});
      assert.strictEqual(res.success, false);
      assert.ok(res.error.includes('draft.read'));
    });

    this.restoreChrome();
    return this.getSummary();
  }

  getSummary() {
    return {
      category: this.category,
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed || 1),
      results: this.results,
    };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  new DraftStorageTestSuite()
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

export { DraftStorageTestSuite };
