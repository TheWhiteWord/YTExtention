export class SettingsTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.preferences = {};
  }

  init() {
    this.setupEventListeners();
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
