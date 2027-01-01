// Unit test for the studies.update background handler (design/018).
//
// Drives the REAL background.js message router (case 'studies.update') against a
// REAL StudyRepository on the mock IndexedDB (tests/mocks/idb-mock.js), through a
// bare Object.create(YouTubeCollectionsBackground.prototype) instance with studyRepo
// wired — the proven pattern from tests/integration/sidepanel-save-roundtrip.test.js.
//
// Locks in the versioning rule decided for the study edit dialog: only CONTENT
// changes bump version and append change history; metadata-only updates
// (title/category/tags) apply and refresh lastModified but leave version and
// changeHistory untouched, keeping version === changeHistory.length intact.

import { YouTubeCollectionsBackground } from '../../../background.js';
import { StudyRepository } from '../../../models/StudyRepository.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';
import { setupMockIDB } from '../../mocks/idb-mock.js';
import assert from 'node:assert';

class StudiesUpdateTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'Studies Update Handler';

    // Mock IndexedDB (Node has no native IDB) before constructing the repo.
    setupMockIDB();

    // Bare instance off the prototype — skips the constructor (AIStatusManager
    // timers, chrome wiring). Only the deps the studies.update case touches.
    const bg = Object.create(YouTubeCollectionsBackground.prototype);
    bg.studyRepo = new StudyRepository();
    // toStudySummary enriches sources via videoRepo; a null-returning stub keeps
    // the studies.get response shape without seeding video entries.
    bg.videoRepo = { findByYoutubeId: async () => null };
    this.bg = bg;
    this.repo = bg.studyRepo;

    // Drive the REAL message router, same shape as chrome.runtime.sendMessage.
    this.send = (kind, payload) =>
      new Promise((resolve) => {
        bg.handleMessage({ kind, payload }, {}, resolve);
      });

    // Deterministic offline embedding stub: the real generateEmbedding needs a
    // configured endpoint. A null embedding is a supported state (create/update
    // both handle it), so content updates stay offline and fast.
    this._originalGenerateEmbedding = EmbeddingService.generateEmbedding;
    EmbeddingService.generateEmbedding = async () => null;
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

  async createStudy(overrides = {}) {
    return this.repo.create({
      title: 'Original title',
      content: '# Original content',
      sourceVideoIds: ['dQw4w9WgXcQ'],
      category: 'old-category',
      tags: ['old-tag'],
      ...overrides,
    });
  }

  // The mock store returns records by reference, so snapshot before mutating.
  async snapshot(studyId) {
    return structuredClone(await this.repo.get(studyId));
  }

  // (a) Metadata-only update: fields apply, version/history untouched.
  async testMetadataOnlyUpdateDoesNotBumpVersion() {
    const studyId = await this.createStudy();
    const before = await this.snapshot(studyId);
    assert.strictEqual(before.version, 1, 'fresh study starts at version 1');
    assert.strictEqual(before.changeHistory.length, 1, 'fresh study has one history entry');

    const res = await this.send('studies.update', {
      studyId,
      updates: { title: 'Renamed title', category: 'new-category', tags: ['new-tag'] },
    });
    assert.strictEqual(res.success, true, `metadata update failed: ${res.error}`);

    const after = await this.snapshot(studyId);
    assert.strictEqual(after.title, 'Renamed title', 'title applied');
    assert.strictEqual(after.category, 'new-category', 'category applied');
    assert.deepStrictEqual(after.tags, ['new-tag'], 'tags applied');
    // Locked rule: metadata-only updates do NOT bump version or append history.
    assert.strictEqual(after.version, before.version, 'version must not bump');
    assert.strictEqual(
      after.changeHistory.length,
      before.changeHistory.length,
      'changeHistory must not grow',
    );
    assert.strictEqual(
      after.version,
      after.changeHistory.length,
      'invariant version === changeHistory.length holds',
    );
    assert.ok(after.lastModified >= before.lastModified, 'lastModified still refreshes');
  }

  // (b) Content update: version +1 and exactly one 'update' history entry.
  async testContentUpdateBumpsVersionAndAppendsHistory() {
    const studyId = await this.createStudy();

    const res = await this.send('studies.update', {
      studyId,
      updates: { content: '# Revised content' },
    });
    assert.strictEqual(res.success, true, `content update failed: ${res.error}`);

    const after = await this.snapshot(studyId);
    assert.strictEqual(after.content, '# Revised content', 'content applied');
    assert.strictEqual(after.version, 2, 'content update bumps version by exactly 1');
    assert.strictEqual(after.changeHistory.length, 2, 'exactly one history entry appended');
    const last = after.changeHistory[after.changeHistory.length - 1];
    assert.strictEqual(last.operation, 'update', 'appended entry is an update operation');
    assert.strictEqual(
      after.version,
      after.changeHistory.length,
      'invariant version === changeHistory.length holds',
    );
  }

  // (c) Missing studyId -> honest failure envelope.
  async testMissingStudyIdFails() {
    const res = await this.send('studies.update', { updates: { title: 'X' } });
    assert.strictEqual(res.success, false, 'missing studyId must not succeed');
    assert.match(res.error, /Missing studyId for studies\.update/);
  }

  // (d) Unknown studyId -> honest failure envelope.
  async testUnknownStudyIdFails() {
    const res = await this.send('studies.update', {
      studyId: '00000000-0000-4000-8000-000000000000',
      updates: { title: 'X' },
    });
    assert.strictEqual(res.success, false, 'unknown studyId must not succeed');
    assert.match(res.error, /Study not found/);
  }

  // (e) Success envelope: { success: true, data.study } shaped like studies.get.
  async testSuccessEnvelopeCarriesUpdatedStudy() {
    const studyId = await this.createStudy();

    const res = await this.send('studies.update', {
      studyId,
      updates: { title: 'Envelope title' },
    });
    assert.strictEqual(res.success, true, `update failed: ${res.error}`);
    assert.ok(res.data && res.data.study, 'response wraps the study in data.study');
    assert.strictEqual(res.data.study.studyId, studyId, 'data.study is the updated study');
    assert.strictEqual(res.data.study.title, 'Envelope title', 'data.study carries the new title');
    assert.ok('sources' in res.data.study, 'data.study is enriched with sources like studies.get');
    assert.strictEqual(
      typeof res.data.study.sourceCount,
      'number',
      'data.study carries sourceCount like studies.get',
    );
  }

  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    try {
      await this.runTest(
        'metadata-only update applies fields without bumping version/history',
        this.testMetadataOnlyUpdateDoesNotBumpVersion,
      );
      await this.runTest(
        'content update bumps version by 1 and appends one update entry',
        this.testContentUpdateBumpsVersionAndAppendsHistory,
      );
      await this.runTest('missing studyId responds success:false', this.testMissingStudyIdFails);
      await this.runTest('unknown studyId responds success:false', this.testUnknownStudyIdFails);
      await this.runTest(
        'success envelope is { success:true, data.study } with the updated title',
        this.testSuccessEnvelopeCarriesUpdatedStudy,
      );
    } finally {
      EmbeddingService.generateEmbedding = this._originalGenerateEmbedding;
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
  new StudiesUpdateTestSuite()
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

export { StudiesUpdateTestSuite };
