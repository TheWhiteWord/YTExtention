import {
  PRESETS,
  listSavedEndpoints,
  saveCustomEndpoint,
  deleteCustomEndpoint,
  validateEndpointSecurity,
} from '../services/ProviderProfile.js';

const UPDATER_URL = 'http://127.0.0.1:8765';

export class SettingsTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.preferences = {};
  }

  init() {
    this.setupEventListeners();
    this.setupConnectionUI();
    this.registerUpdaterTarget();
  }

  registerUpdaterTarget() {
    fetch(`${UPDATER_URL}/status`, { cache: 'no-store' }).catch(() => {});
  }

  setupEventListeners() {
    // Settings inputs
    const inputs = [
      'defaultDirection',
      'insightDepth',
      'defaultCollection',
      'connectionSensitivity',
    ];

    inputs.forEach((id) => {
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

    const aiDiscoveryToggle = document.getElementById('aiDiscoveryToggle');
    if (aiDiscoveryToggle) {
      aiDiscoveryToggle.addEventListener('change', () => this.savePreferences());
    }

    const refreshBtn = document.getElementById('refreshConnectionsBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => this.handleRefreshConnections());
    }

    const updatePluginBtn = document.getElementById('updatePluginBtn');
    if (updatePluginBtn) {
      updatePluginBtn.addEventListener('click', () => this.handleUpdatePlugin());
    }

    // Performance section (spec 017 Task 0)
    const perfInputs = [
      'aiIsLocal',
      'aiMaxConcurrentLLM',
      'aiMaxConcurrentEmbed',
      'aiHealthCheckTimeout',
    ];
    perfInputs.forEach((id) => {
      const element = document.getElementById(id);
      if (element) {
        element.addEventListener('change', () => this.savePreferences());
      }
    });
  }

  // ─── AI Connection UI (spec 010 P4) ───────────────────────────────

  setupConnectionUI() {
    const presetSelect = document.getElementById('aiProviderPreset');
    const refreshBtn = document.getElementById('aiRefreshModelsBtn');
    const connectBtn = document.getElementById('aiConnectBtn');
    const deleteBtn = document.getElementById('aiDeleteEndpointBtn');
    const addBtn = document.getElementById('aiAddCustomBtn');
    const baseUrlInput = document.getElementById('aiBaseUrl');

    presetSelect?.addEventListener('change', () => this.onPresetSelected(presetSelect.value));
    refreshBtn?.addEventListener('click', () => this.refreshModelList());
    connectBtn?.addEventListener('click', () => this.testAndSaveConnection());
    deleteBtn?.addEventListener('click', () => this.deleteSelectedSavedEndpoint());
    addBtn?.addEventListener('click', () => {
      presetSelect.value = '';
      this.enterCreateMode();
    });
    baseUrlInput?.addEventListener('input', () => this.onBaseUrlChanged(baseUrlInput.value));

    this.loadConnectionSettings();
  }

  /** Auto-detect "Is local" from base URL (localhost/127.0.0.1/::1). */
  onBaseUrlChanged(url) {
    const isLocalEl = document.getElementById('aiIsLocal');
    if (!isLocalEl) return;
    try {
      const hostname = new URL(url).hostname;
      const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
      isLocalEl.checked = isLocal;
    } catch (_) {
      // Invalid URL — leave checkbox as-is
    }
  }

  /** Populate the preset dropdown: shipped presets + saved custom endpoints. */
  async populatePresetDropdown(selectedValue) {
    const select = document.getElementById('aiProviderPreset');
    if (!select) return;
    const saved = await listSavedEndpoints();

    select.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '— select endpoint —';
    select.appendChild(placeholder);
    for (const [value, preset] of Object.entries(PRESETS)) {
      if (value === 'custom') continue; // created via ➕ Add, never a dropdown selection
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = preset.label;
      select.appendChild(opt);
    }
    for (const entry of saved) {
      const opt = document.createElement('option');
      opt.value = `saved:${entry.id}`;
      opt.textContent = `${entry.name} (custom)`;
      select.appendChild(opt);
    }
    if (selectedValue !== undefined) select.value = selectedValue;
    this.updateDeleteVisibility();
  }

  /** Is the currently selected dropdown entry a saved (deletable) endpoint? */
  currentSelectionIsSaved() {
    return document.getElementById('aiProviderPreset')?.value.startsWith('saved:') || false;
  }

  updateDeleteVisibility() {
    const btn = document.getElementById('aiDeleteEndpointBtn');
    if (btn) btn.style.display = this.currentSelectionIsSaved() ? '' : 'none';
  }

  /**
   * Clear every editable field in the endpoint form, including the manual
   * chat-model override. Centralised so endpoint switches never leave stale
   * input behind (e.g. a previous endpoint's typed model id).
   */
  resetFormFields() {
    document.getElementById('aiBaseUrl').value = '';
    document.getElementById('aiApiKey').value = '';
    document.getElementById('aiEmbedModel').value = '';
    document.getElementById('aiSavedName').value = '';
    document.getElementById('aiSaveNameRow').style.display = 'none';
    const model = document.getElementById('aiChatModel');
    if (model) model.value = '';
    const manual = document.getElementById('aiChatModelManual');
    if (manual) manual.value = '';
  }

  /**
   * Enter "create custom endpoint" mode: clear fields, show the name row, and
   * leave the dropdown on the placeholder. The Custom template is never an
   * activatable selection — it only feeds the form until Test & Save creates a
   * named saved endpoint (which then appears in the dropdown).
   */
  enterCreateMode() {
    this._createMode = true;
    this.resetFormFields();
    document.getElementById('aiSaveNameRow').style.display = '';
    this.setStatus('Enter endpoint details and give it a name, then Test & Save', null);
    this.updateDeleteVisibility();
  }

  async onPresetSelected(value) {
    this._createMode = false;
    if (!value) {
      // Placeholder selected — open create mode for a fresh custom endpoint.
      this.enterCreateMode();
      return;
    }
    if (value.startsWith('saved:')) {
      const id = value.slice(6);
      const saved = (await listSavedEndpoints()).find((e) => e.id === id);
      if (!saved) {
        this.updateDeleteVisibility();
        return;
      }
      // Clear first so no stale manual value from a prior endpoint lingers.
      this.resetFormFields();
      document.getElementById('aiBaseUrl').value = saved.baseUrl;
      document.getElementById('aiApiKey').value = saved.apiKey || '';
      document.getElementById('aiEmbedModel').value = saved.embedModel || '';
      document.getElementById('aiSavedName').value = saved.name || '';
      document.getElementById('aiSaveNameRow').style.display = '';
      if (saved.model) {
        const select = document.getElementById('aiChatModel');
        let opt = select.querySelector(`option[value="${CSS.escape(saved.model)}"]`);
        if (!opt) {
          opt = document.createElement('option');
          opt.value = saved.model;
          opt.textContent = saved.model;
          select.appendChild(opt);
        }
        select.value = saved.model;
      }
      // The manual override stays blank — a loaded model lives in the dropdown.
      this.setStatus(`Loaded saved endpoint “${saved.name}” — Test & Save to activate`, null);
    } else {
      this.applyPresetToFields(value);
    }
    this.updateDeleteVisibility();
  }

  /**
   * Delete the selected saved custom endpoint. Shipped presets are never
   * deletable; deleting the active saved entry reverts fields to plain Custom.
   */
  async deleteSelectedSavedEndpoint() {
    const value = document.getElementById('aiProviderPreset')?.value;
    if (!value?.startsWith('saved:')) return;
    const id = value.slice(6);

    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'delete-saved-endpoint',
        payload: { id },
        source: 'sidepanel',
      });
      if (!response?.success) throw new Error(response?.error || 'Delete failed');

      // Revert form to the placeholder/create view
      await this.populatePresetDropdown('');
      this.enterCreateMode();
      this.setStatus('Saved endpoint deleted', true);
    } catch (error) {
      this.setStatus(`Delete failed: ${error.message}`, false);
    }
  }

  async loadConnectionSettings() {
    try {
      // Profile lives in chrome.storage; read it via the background worker
      const response = await this.sidePanel.sendMessage({
        kind: 'get-provider-profile',
        source: 'sidepanel',
      });
      const profile = response?.profile;
      if (!profile) {
        await this.populatePresetDropdown('custom');
        return;
      }

      // Resolution: use the stored activeEndpointId when a named endpoint is
      // active; otherwise the shipped preset key. 'Custom' is only a template.
      let dropdownValue = profile.preset || '';
      if (profile.activeEndpointId) dropdownValue = `saved:${profile.activeEndpointId}`;
      await this.populatePresetDropdown(dropdownValue);

      document.getElementById('aiBaseUrl').value = profile.baseUrl || '';
      document.getElementById('aiApiKey').value = profile.apiKey || '';
      document.getElementById('aiEmbedModel').value = profile.embedModel || '';
      // Rehydrate the saved endpoint's name so it doesn't regress to placeholder
      if (profile.activeEndpointId) {
        const saved = (await listSavedEndpoints()).find((e) => e.id === profile.activeEndpointId);
        document.getElementById('aiSavedName').value = saved?.name || '';
        document.getElementById('aiSaveNameRow').style.display = '';
      } else {
        document.getElementById('aiSavedName').value = '';
      }
      if (profile.model) {
        const select = document.getElementById('aiChatModel');
        const opt = document.createElement('option');
        opt.value = profile.model;
        opt.textContent = profile.model;
        select.appendChild(opt);
        select.value = profile.model;
      }
    } catch (error) {
      console.log('[SettingsTab] No stored provider profile yet:', error.message);
      await this.populatePresetDropdown('custom');
    }
  }

  applyPresetToFields(presetName) {
    const preset = PRESETS[presetName];
    if (!preset) return;
    document.getElementById('aiBaseUrl').value = preset.baseUrl;
    document.getElementById('aiApiKey').value = preset.apiKey || '';
    document.getElementById('aiEmbedModel').value = preset.embedModel || '';
    // Shipped presets are not named saved endpoints — hide the name row.
    document.getElementById('aiSaveNameRow').style.display = 'none';
    document.getElementById('aiSavedName').value = '';
    this.setStatus(`${preset.label} — review fields and Test & Save`, null);
  }

  async refreshModelList() {
    const status = document.getElementById('aiSettingsFeedback');
    const select = document.getElementById('aiChatModel');
    const baseUrl = document.getElementById('aiBaseUrl').value.trim();
    if (!baseUrl) {
      this.setStatus('Enter a base URL first', false);
      return;
    }

    try {
      status.textContent = 'Fetching models…';
      const response = await this.sidePanel.sendMessage({
        kind: 'list-provider-models',
        payload: { baseUrl, apiKey: document.getElementById('aiApiKey').value.trim() },
        source: 'sidepanel',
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
    const presetRaw = document.getElementById('aiProviderPreset').value;
    const baseUrl = document.getElementById('aiBaseUrl').value.trim();
    const manual = document.getElementById('aiChatModelManual').value.trim();
    const model = manual || document.getElementById('aiChatModel').value;

    if (!baseUrl) {
      this.setStatus('Base URL is required', false);
      return;
    }

    // Embeddings Model is required (spec 015): naming it keeps the embedding
    // dimension known up front so a model swap never silently breaks search.
    // The background throws the same message at embed time, but catching it
    // here gives instant feedback before the connection is saved.
    const embedModel = document.getElementById('aiEmbedModel').value.trim();
    if (!embedModel) {
      this.setStatus('Embeddings Model is required', false);
      return;
    }

    // Early guard: refuse to send an API key over plaintext http:// to a remote
    // host (the background enforces the same rule, but feedback here is instant).
    const apiKey = document.getElementById('aiApiKey').value.trim();
    const sec = validateEndpointSecurity(baseUrl, apiKey);
    if (!sec.ok) {
      this.setStatus(sec.reason, false);
      return;
    }

    // Creating a new custom endpoint (placeholder selected or explicit create mode)
    // requires a name (Amendment A5).
    const creatingNew = !presetRaw || this._createMode;
    const nameInput = document.getElementById('aiSavedName')?.value.trim();
    if (creatingNew && !nameInput) {
      this.setStatus('Give this endpoint a name to save it', false);
      return;
    }

    // Saved custom entry selected? Update it in place under its existing name.
    if (presetRaw.startsWith('saved:')) {
      const id = presetRaw.slice(6);
      const saved = (await listSavedEndpoints()).find((e) => e.id === id);
      try {
        this.setStatus('Testing connection…');
        await saveCustomEndpoint({
          id,
          name: saved?.name || nameInput || 'Custom',
          baseUrl,
          apiKey: document.getElementById('aiApiKey').value.trim(),
          model,
          embedModel,
        });
        await this.activateProfile({
          preset: 'custom',
          baseUrl,
          apiKey: document.getElementById('aiApiKey').value.trim(),
          model,
          embedModel,
          activeEndpointId: id,
        });
        return;
      } catch (error) {
        this.setStatus(`Save failed: ${error.message}`, false);
        return;
      }
    }

    if (creatingNew) {
      try {
        this.setStatus('Testing connection…');
        const savedEntry = await saveCustomEndpoint({
          name: nameInput,
          baseUrl,
          apiKey: document.getElementById('aiApiKey').value.trim(),
          model,
          embedModel,
        });
        await this.activateProfile({
          preset: 'custom',
          baseUrl,
          apiKey: document.getElementById('aiApiKey').value.trim(),
          model,
          embedModel,
          activeEndpointId: savedEntry.id,
        });
      } catch (error) {
        this.setStatus(`Save failed: ${error.message}`, false);
      }
      return;
    }

    // Shipped preset (lmstudio) — activate directly, no saved endpoint.
    const profile = {
      preset: presetRaw,
      baseUrl,
      apiKey: document.getElementById('aiApiKey').value.trim(),
      model,
      embedModel,
    };
    try {
      this.setStatus('Testing connection…');
      await this.activateProfile(profile);
    } catch (error) {
      this.setStatus(`Save failed: ${error.message}`, false);
    }
  }

  /** Push the profile to the background worker and report reachability. */
  async activateProfile(profile, savedEntryId = null) {
    const payload = {
      ...profile,
      activeEndpointId: savedEntryId || profile.activeEndpointId || null,
    };
    const response = await this.sidePanel.sendMessage({
      kind: 'save-provider-profile',
      payload,
      source: 'sidepanel',
    });
    if (!response?.success) throw new Error(response?.error || 'Save failed');

    const reachable = response.reachable ? '✓ endpoint reachable' : '⚠ saved but unreachable';
    // Successful custom save becomes the active selection (Amendment A5)
    if (payload.activeEndpointId) {
      await this.populatePresetDropdown(`saved:${payload.activeEndpointId}`);
    }
    this.setStatus(`Saved. ${reachable}`, Boolean(response.reachable));
  }

  setStatus(text, ok) {
    const el = document.getElementById('aiSettingsFeedback');
    if (el) el.textContent = text;
  }

  async loadSettings() {
    try {
      this.sidePanel.showProcessing('settingsProcessing'); // Assuming there might be a spinner, though not in HTML

      // Load preferences
      const response = await this.sidePanel.sendMessage({
        kind: 'get-preferences',
        source: 'sidepanel',
      });

      if (response && response.success) {
        this.preferences = response.preferences || {};
        this.populateSettingsForm(this.preferences);
      }

      // Load stats
      await this.loadStats();
      await this.loadConnectionsStatus();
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
      'connectionSensitivity',
    ];

    inputs.forEach((id) => {
      const element = document.getElementById(id);
      if (element && preferences[id]) {
        element.value = preferences[id];
      }
    });

    // AI Discovery toggle
    const aiDiscoveryToggle = document.getElementById('aiDiscoveryToggle');
    if (aiDiscoveryToggle) {
      aiDiscoveryToggle.checked = preferences.aiDiscovery !== false; // default true
    }

    // Performance section (spec 017 Task 0)
    const isLocalEl = document.getElementById('aiIsLocal');
    if (isLocalEl) isLocalEl.checked = preferences.isLocal !== false;

    const maxLLM = document.getElementById('aiMaxConcurrentLLM');
    if (maxLLM) maxLLM.value = preferences.maxConcurrentLLM ?? 1;

    const maxEmbed = document.getElementById('aiMaxConcurrentEmbed');
    if (maxEmbed) maxEmbed.value = preferences.maxConcurrentEmbed ?? (preferences.isLocal ? 4 : 0);

    const healthTimeout = document.getElementById('aiHealthCheckTimeout');
    if (healthTimeout) healthTimeout.value = preferences.healthCheckTimeout ?? 5000;
  }

  async savePreferences() {
    try {
      const newPreferences = {
        defaultDirection: document.getElementById('defaultDirection')?.value,
        insightDepth: document.getElementById('insightDepth')?.value,
        defaultCollection: document.getElementById('defaultCollection')?.value,
        connectionSensitivity: document.getElementById('connectionSensitivity')?.value,
        aiDiscovery: document.getElementById('aiDiscoveryToggle')?.checked ?? true,
        // Performance section (spec 017 Task 0)
        isLocal: document.getElementById('aiIsLocal')?.checked ?? true,
        maxConcurrentLLM: parseInt(document.getElementById('aiMaxConcurrentLLM')?.value, 10) || 1,
        maxConcurrentEmbed:
          parseInt(document.getElementById('aiMaxConcurrentEmbed')?.value, 10) || 0,
        healthCheckTimeout:
          parseInt(document.getElementById('aiHealthCheckTimeout')?.value, 10) || 5000,
      };

      const response = await this.sidePanel.sendMessage({
        kind: 'save-preferences',
        payload: newPreferences,
        source: 'sidepanel',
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

  async handleRefreshConnections() {
    const btn = document.getElementById('refreshConnectionsBtn');
    const status = document.getElementById('connectionsStatus');

    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Refreshing...';
    }
    if (status) status.textContent = 'Processing...';

    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'refresh-connections',
        source: 'sidepanel',
      });

      if (response && response.success) {
        if (status) {
          status.textContent = `✅ ${response.totalConnections} connections across ${response.videosProcessed} videos`;
        }
        this.sidePanel.showSuccess('Connections refreshed');
        // Reload stats to update the count
        await this.loadStats();
      } else {
        throw new Error(response?.error || 'Failed to refresh');
      }
    } catch (error) {
      console.error('Refresh connections failed:', error);
      if (status) status.textContent = `❌ ${error.message}`;
      this.sidePanel.showError('Failed to refresh connections');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '↻ Refresh All Connections';
      }
    }
  }

  async loadConnectionsStatus() {
    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'get-connections-status',
        source: 'sidepanel',
      });

      if (response && response.success) {
        const status = document.getElementById('connectionsStatus');
        if (status) {
          status.textContent = `${response.totalConnections} connections across ${response.connectedVideos} videos`;
        }
      }
    } catch (error) {
      console.error('Failed to load connections status:', error);
    }
  }

  async loadStats() {
    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'get-stats',
        source: 'sidepanel',
      });

      if (response && response.success && response.data) {
        const stats = response.data;

        const setStat = (id, value) => {
          const el = document.getElementById(id);
          if (el) el.textContent = value;
        };

        setStat('settingsTotalVideos', stats.videos || 0);
        setStat('settingsTotalCollections', stats.collections || 0);
        setStat('settingsAiInsights', stats.insights || 0);
        setStat('settingsConnections', stats.connections || 0);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  }

  async handleExportData() {
    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'export-data',
        source: 'sidepanel',
      });

      if (response && response.success && response.data) {
        const blob = new Blob([JSON.stringify(response.data, null, 2)], {
          type: 'application/json',
        });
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
              source: 'sidepanel',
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
    if (
      !confirm('Are you sure you want to clear the cache? This will not delete your saved videos.')
    ) {
      return;
    }

    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'clear-cache',
        source: 'sidepanel',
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

  async handleUpdatePlugin() {
    const btn = document.getElementById('updatePluginBtn');
    const status = document.getElementById('updatePluginStatus');
    if (!btn || !status) return;

    const originalLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Updating…';
    status.textContent = 'Contacting updater…';

    try {
      const response = await fetch(`${UPDATER_URL}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
        cache: 'no-store',
      });

      let result;
      try {
        result = await response.json();
      } catch (_) {
        throw new Error(`Updater returned HTTP ${response.status} with a non-JSON response`);
      }

      if (!result.ok) {
        throw new Error(result.error || `Updater failed (HTTP ${response.status})`);
      }

      if (!result.updated) {
        status.textContent = `Already up to date (${result.newCommit.slice(0, 7)}).`;
        btn.textContent = originalLabel;
        btn.disabled = false;
        return;
      }

      status.textContent = `Updated to ${result.newCommit.slice(0, 7)}. Reloading…`;

      if (result.contentChanged) {
        status.textContent = 'Updated. Reloading YouTube tabs…';
        const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
        for (const tab of tabs) {
          try {
            await chrome.tabs.reload(tab.id);
          } catch (_) {
            // Tab may have closed; ignore.
          }
        }
      }

      // Give the UI a moment to show the message before the reload.
      setTimeout(() => chrome.runtime.reload(), 600);
    } catch (error) {
      const message =
        error instanceof TypeError
          ? 'Updater not running. Start it in a terminal: ~/.local/bin/yt-update-helper'
          : error.message;
      status.textContent = `Update failed: ${message}`;
      btn.textContent = originalLabel;
      btn.disabled = false;
    }
  }
}
