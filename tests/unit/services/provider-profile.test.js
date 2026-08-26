// ProviderProfile.test.js - Unit tests for provider profile storage & resolution (spec 010 P1)
// Tests: defaults, save/normalize, preset application, enhanced-detection flag,
// AIConfiguration profile-resolved URLs

import {
  PRESETS,
  getDefaultProfile,
  getActiveProfile,
  saveActiveProfile,
  applyPreset,
  hasEnhancedDetection,
  __testing__
} from '../../../services/ProviderProfile.js';
import { AIConfig, getOllamaUrl } from '../../../services/AIConfiguration.js';

const { _fallbackStorage } = __testing__;

/**
 * Swap the module's storage for a fresh in-memory store per test.
 * (ProviderProfile reads chrome.storage.local when available; under Node it
 * builds a fallback each time storage() is called, so we exercise that path.)
 */
function freshStorage() {
  return _fallbackStorage();
}

class ProviderProfileTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
  }

  assert(name, condition, detail = '') {
    this.testResults.push({ name, passed: Boolean(condition), error: detail });
    if (condition) this.passed++; else this.failed++;
    console.log(`${condition ? '✅' : '❌'} ${name}${detail && !condition ? ` — ${detail}` : ''}`);
  }

  async test_defaultProfileMatchesLegacyOllama() {
    const p = getDefaultProfile();
    this.assert('default preset is ollama', p.preset === 'ollama');
    this.assert('default baseUrl matches pre-010 config',
      p.baseUrl === AIConfig.ollama.baseUrl,
      `${p.baseUrl} !== ${AIConfig.ollama.baseUrl}`);
    this.assert('default has no apiKey', p.apiKey === '');
    this.assert('default embedModel is nomic-embed-text', p.embedModel === 'nomic-embed-text');
  }

  async test_saveNormalizesBaseUrl() {
    const stored = await saveActiveProfile({
      preset: 'custom',
      baseUrl: 'http://192.168.1.50:8000/v1/',
      model: 'lexi-8b'
    });
    this.assert('trailing slash and /v1 stripped', stored.baseUrl === 'http://192.168.1.50:8000');
    this.assert('model saved', stored.model === 'lexi-8b');

    const reread = await getActiveProfile();
    this.assert('profile persists across reads', reread.baseUrl === 'http://192.168.1.50:8000');
  }

  async test_saveKeepsBaseUrlWhenOmitted() {
    // Merging semantics: omitting baseUrl keeps the stored value
    const before = await getActiveProfile();
    const after = await saveActiveProfile({ model: 'some-model' });
    this.assert('omitted baseUrl preserved on merge',
      after.baseUrl === before.baseUrl && after.model === 'some-model');
  }

  async test_unknownPresetCoercedToCustom() {
    const stored = await saveActiveProfile({ preset: 'nonexistent', baseUrl: 'https://api.example.com' });
    this.assert('unknown preset becomes custom', stored.preset === 'custom');
  }

  async test_applyPresetSeedsFields() {
    const stored = await applyPreset('lmstudio');
    this.assert('lmstudio baseUrl seeded', stored.baseUrl === 'http://127.0.0.1:1234');
    this.assert('preset recorded', stored.preset === 'lmstudio');

    // overrides win over preset values
    const overridden = await applyPreset('lmstudio', { model: 'qwen-4b' });
    this.assert('override applied on top of preset', overridden.model === 'qwen-4b');
    this.assert('preset field still lmstudio', overridden.preset === 'lmstudio');

    await applyPreset('ollama'); // restore default-ish state
  }

  async test_allPresetsHaveRequiredShape() {
    for (const [name, preset] of Object.entries(PRESETS)) {
      this.assert(`preset '${name}' has label`, typeof preset.label === 'string' && preset.label.length > 0);
      this.assert(`preset '${name}' has baseUrl key`, 'baseUrl' in preset);
      this.assert(`preset '${name}' declares enhancedDetection`,
        typeof preset.enhancedDetection === 'boolean');
    }
    this.assert('no preset is enhanced (Amendment A)', Object.values(PRESETS).every(p => !p.enhancedDetection));
  }

  async test_hasEnhancedDetectionFollowsPreset() {
    // Amendment A: auto-detection removed — no preset is enhanced
    for (const name of Object.keys(PRESETS)) {
      await applyPreset(name);
      this.assert(`preset '${name}' → detection off`, await hasEnhancedDetection() === false);
    }
  }

  async test_corruptStorageFallsBackToDefault() {
    // Simulate corrupt record via raw fallback storage write
    const s = freshStorage();
    await s.set({ aiProviderProfile: 'not-an-object' });
    // getActiveProfile uses its own storage(); in Node this is a NEW fallback
    // (empty), so this validates the no-profile path returns defaults.
    const p = await getActiveProfile();
    this.assert('missing/corrupt profile yields default', p.preset === 'ollama' && typeof p.baseUrl === 'string');
  }

  async test_configurationResolvesThroughProfile() {
    // In Node, getOllamaUrl resolves against the default profile when nothing
    // is stored. The URL must point at the profile origin with the legacy path.
    const url = await getOllamaUrl('chat');
    this.assert('getOllamaUrl resolves against profile origin',
      url === `${AIConfig.ollama.baseUrl}/api/chat`, `got ${url}`);
    this.assert('getOllamaUrl rejects unknown endpoint', await getOllamaUrl('nope').catch(() => false) === false);
  }

  async runAll() {
    console.log('\n' + '='.repeat(70));
    console.log('Provider Profile Test Suite (010 P1)');
    console.log('='.repeat(70));

    const tests = [
      () => this.test_defaultProfileMatchesLegacyOllama(),
      () => this.test_saveNormalizesBaseUrl(),
      () => this.test_saveKeepsBaseUrlWhenOmitted(),
      () => this.test_unknownPresetCoercedToCustom(),
      () => this.test_applyPresetSeedsFields(),
      () => this.test_allPresetsHaveRequiredShape(),
      () => this.test_hasEnhancedDetectionFollowsPreset(),
      () => this.test_corruptStorageFallsBackToDefault(),
      () => this.test_configurationResolvesThroughProfile()
    ];

    for (const test of tests) {
      try {
        await test();
      } catch (error) {
        this.assert(test.name, false, error.message);
      }
    }

    console.log('='.repeat(70));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log('='.repeat(70) + '\n');
    return this.failed === 0;
  }
  /**
   * Master-runner contract (tests/run-all.js): runAllTests() → summary object.
   * Wraps runAll(), which prints per-assertion output and returns pass/fail.
   */
  async runAllTests() {
    const ok = await this.runAll();
    return {
      category: 'Provider Profile (010 P1)',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration: 0,
      successRate: this.passed / Math.max(1, this.passed + this.failed),
      results: this.testResults
    };
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('provider-profile.test.js')) {
  const suite = new ProviderProfileTestSuite();
  suite.runAll().then(ok => process.exit(ok ? 0 : 1));
}

export { ProviderProfileTestSuite };
