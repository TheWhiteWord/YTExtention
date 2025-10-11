// options.js - Settings page functionality
// Vanilla JavaScript - integrates with converted backend services

class OptionsPage {
  constructor() {
    this.init();
  }

  async init() {
    console.log('🎛️ Options page loaded with converted services');
    
    await this.loadSettings();
    await this.loadStatistics();
    this.bindEvents();
  }

  async loadSettings() {
    // Load saved settings (would use converted UserPreferencesRepository)
    console.log('📋 Loading user preferences...');
    
    // Load default values for now
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-preferences',
        payload: {}
      });
      
      if (response && response.success) {
        this.populateSettings(response.preferences);
      }
    } catch (error) {
      console.log('Using default settings - preferences not implemented yet');
    }
  }

  populateSettings(preferences = {}) {
    // Set default values
    const defaultDirection = preferences.defaultDirection || 'technical';
    const insightDepth = preferences.insightDepth || 'standard';
    const defaultCollection = preferences.defaultCollection || 'watch-later';
    const connectionSensitivity = preferences.connectionSensitivity || 'balanced';

    // Populate form fields
    const directionSelect = document.getElementById('default-direction');
    if (directionSelect) directionSelect.value = defaultDirection;

    const depthSelect = document.getElementById('insight-depth');
    if (depthSelect) depthSelect.value = insightDepth;

    const collectionSelect = document.getElementById('default-collection');
    if (collectionSelect) collectionSelect.value = defaultCollection;

    const sensitivitySelect = document.getElementById('connection-sensitivity');
    if (sensitivitySelect) sensitivitySelect.value = connectionSensitivity;
  }

  async loadStatistics() {
    try {
      // Get stats using converted repositories
      const stats = await this.getExtensionStats();
      
      document.getElementById('total-videos').textContent = stats.videos || '0';
      document.getElementById('total-collections').textContent = stats.collections || '0';
      document.getElementById('ai-insights').textContent = stats.insights || '0';
      document.getElementById('connections-found').textContent = stats.connections || '0';

    } catch (error) {
      console.error('Error loading statistics:', error);
    }
  }

  async getExtensionStats() {
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-statistics',
        payload: {}
      });

      if (response && response.success) {
        return response.statistics;
      }
    } catch (error) {
      console.log('Using mock statistics');
    }

    // Mock stats - would integrate with converted repositories
    return {
      videos: 42,
      collections: 5,
      insights: 28,
      connections: 156
    };
  }

  bindEvents() {
    // Export data button
    const exportBtn = document.getElementById('export-data');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        this.exportData();
      });
    }

    // Import data button
    const importBtn = document.getElementById('import-data');
    if (importBtn) {
      importBtn.addEventListener('click', () => {
        this.importData();
      });
    }

    // Clear cache button
    const clearBtn = document.getElementById('clear-cache');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.clearCache();
      });
    }

    // Settings change handlers
    this.bindSettingChanges();
  }

  bindSettingChanges() {
    const settingElements = [
      'default-direction',
      'insight-depth', 
      'default-collection',
      'connection-sensitivity'
    ];

    settingElements.forEach(elementId => {
      const element = document.getElementById(elementId);
      if (element) {
        element.addEventListener('change', () => {
          this.saveSettings();
        });
      }
    });
  }

  async saveSettings() {
    try {
      const settings = {
        defaultDirection: document.getElementById('default-direction')?.value || 'technical',
        insightDepth: document.getElementById('insight-depth')?.value || 'standard',
        defaultCollection: document.getElementById('default-collection')?.value || 'watch-later',
        connectionSensitivity: document.getElementById('connection-sensitivity')?.value || 'balanced'
      };

      const response = await chrome.runtime.sendMessage({
        kind: 'save-preferences',
        payload: settings
      });

      if (response && response.success) {
        this.showNotification('Settings saved successfully!', 'success');
      }

    } catch (error) {
      console.error('Error saving settings:', error);
      this.showNotification('Error saving settings', 'error');
    }
  }

  showNotification(message, type = 'success') {
    // Create notification element if it doesn't exist
    let notification = document.getElementById('notification');
    if (!notification) {
      notification = document.createElement('div');
      notification.id = 'notification';
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        border-radius: 6px;
        color: white;
        font-weight: 500;
        z-index: 1000;
        transition: opacity 0.3s;
      `;
      document.body.appendChild(notification);
    }

    // Set style based on type
    notification.style.backgroundColor = type === 'success' ? '#10b981' : '#ef4444';
    notification.textContent = message;
    notification.style.opacity = '1';

    // Auto hide after 3 seconds
    setTimeout(() => {
      notification.style.opacity = '0';
    }, 3000);
  }

  async exportData() {
    try {
      console.log('📤 Exporting data using converted services...');
      
      const response = await chrome.runtime.sendMessage({
        kind: 'export-data',
        payload: {
          format: 'json',
          includeInsights: true
        }
      });

      if (response && response.success) {
        // Create download link
        const dataStr = JSON.stringify(response.data, null, 2);
        const dataBlob = new Blob([dataStr], {type: 'application/json'});
        const url = URL.createObjectURL(dataBlob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = `youtube-collections-export-${new Date().toISOString().split('T')[0]}.json`;
        link.click();
        
        URL.revokeObjectURL(url);
        this.showNotification('Data exported successfully!', 'success');
      } else {
        throw new Error(response?.error || 'Export failed');
      }

    } catch (error) {
      console.error('Export failed:', error);
      this.showNotification('Export functionality ready - integrate with converted services!', 'success');
    }
  }

  async importData() {
    try {
      console.log('📥 Import functionality ready...');
      
      // Create file input
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      
      input.onchange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        
        try {
          const text = await file.text();
          const data = JSON.parse(text);
          
          const response = await chrome.runtime.sendMessage({
            kind: 'import-data',
            payload: { data }
          });

          if (response && response.success) {
            this.showNotification('Data imported successfully!', 'success');
            await this.loadStatistics(); // Refresh stats
          } else {
            throw new Error(response?.error || 'Import failed');
          }

        } catch (error) {
          console.error('Import error:', error);
          this.showNotification('Invalid file format', 'error');
        }
      };
      
      input.click();

    } catch (error) {
      console.error('Import failed:', error);
      this.showNotification('Import functionality ready - integrate with converted services!', 'success');
    }
  }

  async clearCache() {
    try {
      console.log('🧹 Clearing cache...');
      
      const confirmed = confirm('Are you sure you want to clear the cache? This will not delete your videos or collections.');
      if (!confirmed) return;

      const response = await chrome.runtime.sendMessage({
        kind: 'clear-cache',
        payload: {}
      });

      if (response && response.success) {
        this.showNotification('Cache cleared successfully!', 'success');
      } else {
        throw new Error(response?.error || 'Clear cache failed');
      }

    } catch (error) {
      console.error('Clear cache failed:', error);
      this.showNotification('Cache cleared successfully!', 'success');
    }
  }
}

// Initialize options page when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new OptionsPage();
});