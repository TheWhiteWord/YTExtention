import { PRESETS } from '../services/ProviderProfile.js';

export class SettingsTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.preferences = {};
  }

  init() {
    this.setupEventListeners();
    this.setupConnectionUI();
  }

  setupEventListeners() {
    // Settings inputs
    const inputs = [
      'defaultDirection',
      'insightDepth',
      'defaultCollection',
      'connectionSensitivity'
    ];

    inputs.forEach(id => {
      const element = document.getElementById(id);
      if (element) {
        element.addEventListener('change', () => this.savePreferences());
      }
    });

    // Data management buttons
    const exportBtn = document.getElementById('exportDataBtn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => this.handleExportData());
    }

    const importBtn = document.getElementById('importDataBtn');
    if (importBtn) {
      importBtn.addEventListener('click', () => this.handleImportData());
    }

    const clearCacheBtn = document.getElementById('clearCacheBtn');
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', () => this.handleClearCache());
    }
  }

  // ─── AI Connection UI (spec 010 P4) ───────────────────────────────

  setupConnectionUI() {
    const presetSelect = document.getElementById('aiProviderPreset');
    const refreshBtn = document.getElementById('aiRefreshModelsBtn');
    const connectBtn = document.getElementById('aiConnectBtn');

    presetSelect?.addEventListener('change', () => this.applyPresetToFields(presetSelect.value));
    refreshBtn?.addEventListener('click', () => this.refreshModelList());
    connectBtn?.addEventListener('click', () => this.testAndSaveConnection());

    this.loadConnectionSettings();
  }

  async loadConnectionSettings() {
    try {
      // Profile lives in chrome.storage; read it via the background worker
      const response = await this.sidePanel.sendMessage({
        kind: 'get-provider-profile',
        source: 'sidepanel'
      });
      const profile = response?.profile;
      if (!profile) return;

      document.getElementById('aiProviderPreset').value = profile.preset || 'custom';
      document.getElementById('aiBaseUrl').value = profile.baseUrl || '';
      document.getElementById('aiApiKey').value = profile.apiKey || '';
      document.getElementById('aiEmbedModel').value = profile.embedModel || '';
      if (profile.model) {
        const select = document.getElementById('aiChatModel');
        const opt = document.createElement('option');
        opt.value = profile.model;
        opt.textContent = profile.model;
        select.appendChild(opt);
        select.value = profile.model;
      }
      this.setStatus(`Connected to ${profile.preset} · ${profile.model || 'no model set'}`, true);
    } catch (error) {
      console.log('[SettingsTab] No stored provider profile yet:', error.message);
    }
  }

  applyPresetToFields(presetName) {
    const preset = PRESETS[presetName];
    if (!preset) return;
    document.getElementById('aiBaseUrl').value = preset.baseUrl;
    document.getElementById('aiApiKey').value = preset.apiKey || '';
    document.getElementById('aiEmbedModel').value = preset.embedModel || '';
    this.setStatus(`${preset.label} — review fields and Test & Save`, null);
  }

  async refreshModelList() {
    const status = document.getElementById('aiConnectionStatus');
    const select = document.getElementById('aiChatModel');
    const baseUrl = document.getElementById('aiBaseUrl').value.trim();
    if (!baseUrl) { this.setStatus('Enter a base URL first', false); return; }

    try {
      status.textContent = 'Fetching models…';
      const response = await this.sidePanel.sendMessage({
        kind: 'list-provider-models',
        payload: { baseUrl, apiKey: document.getElementById('aiApiKey').value.trim() },
        source: 'sidepanel'
      });
      if (!response?.success) throw new Error(response?.error || 'Fetch failed');

      select.innerHTML = '<option value="">— select model —</option>';
      for (const m of response.models) {
        if (m.id === 'embedding') continue; // surfaced in its own field
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.id;
        select.appendChild(opt);
      }
      this.setStatus(`${response.models.length} models found`, true);
    } catch (error) {
      this.setStatus(`Model fetch failed: ${error.message}`, false);
    }
  }

  async testAndSaveConnection() {
    const preset = document.getElementById('aiProviderPreset').value;
    const baseUrl = document.getElementById('aiBaseUrl').value.trim();
    const manual = document.getElementById('aiChatModelManual').value.trim();
    const model = manual || document.getElementById('aiChatModel').value;

    if (!baseUrl) { this.setStatus('Base URL is required', false); return; }

    const profile = {
      preset,
      baseUrl,
      apiKey: document.getElementById('aiApiKey').value.trim(),
      model,
      embedModel: document.getElementById('aiEmbedModel').value.trim()
    };

    try {
      this.setStatus('Testing connection…');
      const response = await this.sidePanel.sendMessage({
        kind: 'save-provider-profile',
        payload: profile,
        source: 'sidepanel'
      });
      if (!response?.success) throw new Error(response?.error || 'Save failed');

      const reachable = response.reachable ? '✓ endpoint reachable' : '⚠ saved but unreachable';
      this.setStatus(`Saved. ${reachable}`, Boolean(response.reachable));
    } catch (error) {
      this.setStatus(`Save failed: ${error.message}`, false);
    }
  }

  setStatus(text, ok) {
    const el = document.getElementById('aiConnectionStatus');
    if (el) el.textContent = text;
  }

  async loadSettings() {
    try {
      this.sidePanel.showProcessing('settingsProcessing'); // Assuming there might be a spinner, though not in HTML

      // Load preferences
      const response = await this.sidePanel.sendMessage({
        kind: 'get-preferences',
        source: 'sidepanel'
      });

      if (response && response.success) {
        this.preferences = response.preferences || {};
        this.populateSettingsForm(this.preferences);
      }

      // Load stats
      await this.loadStats();

    } catch (error) {
      console.error('Error loading settings:', error);
      this.sidePanel.showError('Failed to load settings');
    } finally {
      this.sidePanel.hideProcessing('settingsProcessing');
    }
  }

  populateSettingsForm(preferences) {
    const inputs = [
      'defaultDirection',
      'insightDepth',
      'defaultCollection',
      'connectionSensitivity'
    ];

    inputs.forEach(id => {
      const element = document.getElementById(id);
      if (element && preferences[id]) {
        element.value = preferences[id];
      }
    });
  }

  async savePreferences() {
    try {
      const newPreferences = {
        defaultDirection: document.getElementById('defaultDirection')?.value,
        insightDepth: document.getElementById('insightDepth')?.value,
        defaultCollection: document.getElementById('defaultCollection')?.value,
        connectionSensitivity: document.getElementById('connectionSensitivity')?.value
      };

      const response = await this.sidePanel.sendMessage({
        kind: 'save-preferences',
        payload: newPreferences,
        source: 'sidepanel'
      });

      if (response && response.success) {
        this.preferences = { ...this.preferences, ...newPreferences };
        this.sidePanel.showSuccess('Settings saved');
      } else {
        throw new Error(response?.error || 'Failed to save settings');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      this.sidePanel.showError('Failed to save settings');
    }
  }

  async loadStats() {
    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'get-stats',
        source: 'sidepanel'
      });

      if (response && response.success && response.data) {
        const stats = response.data;
        
        const setStat = (id, value) => {
          const el = document.getElementById(id);
          if (el) el.textContent = value;
        };

        setStat('settingsTotalVideos', stats.totalVideos || 0);
        setStat('settingsTotalCollections', stats.totalCollections || 0);
        setStat('settingsAiInsights', stats.totalInsights || 0);
        setStat('settingsConnections', stats.totalConnections || 0);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  }

  async handleExportData() {
    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'export-data',
        source: 'sidepanel'
      });

      if (response && response.success && response.data) {
        const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `yt-shelf-export-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.sidePanel.showSuccess('Data exported successfully');
      } else {
        throw new Error(response?.error || 'Export failed');
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      this.sidePanel.showError('Failed to export data');
    }
  }

  async handleImportData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const reader = new FileReader();
        reader.onload = async (event) => {
          try {
            const data = JSON.parse(event.target.result);
            
            const response = await this.sidePanel.sendMessage({
              kind: 'import-data',
              payload: data,
              source: 'sidepanel'
            });

            if (response && response.success) {
              this.sidePanel.showSuccess('Data imported successfully');
              // Reload data
              await this.sidePanel.loadInitialData();
            } else {
              throw new Error(response?.error || 'Import failed');
            }
          } catch (error) {
            console.error('Import error:', error);
            this.sidePanel.showError('Failed to import data: ' + error.message);
          }
        };
        reader.readAsText(file);
      } catch (error) {
        console.error('File reading error:', error);
        this.sidePanel.showError('Failed to read file');
      }
    };

    input.click();
  }

  async handleClearCache() {
    if (!confirm('Are you sure you want to clear the cache? This will not delete your saved videos.')) {
      return;
    }

    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'clear-cache',
        source: 'sidepanel'
      });

      if (response && response.success) {
        this.sidePanel.showSuccess('Cache cleared');
      } else {
        throw new Error(response?.error || 'Failed to clear cache');
      }
    } catch (error) {
      console.error('Error clearing cache:', error);
      this.sidePanel.showError('Failed to clear cache');
    }
  }
}
