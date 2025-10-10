/**
 * Task 7: Frontend React Foundation - Settings Page
 * Extension configuration and user preferences
 */
import React, { useState, useEffect } from 'react';
import { useExtensionMessaging } from '../lib/messaging';
import { Button } from '../components/shared/Button';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';

interface Settings {
  defaultCollection: string;
  aiInsightDepth: 'basic' | 'detailed' | 'comprehensive';
  notifications: {
    enabled: boolean;
    captureSuccess: boolean;
    syncComplete: boolean;
    aiProcessing: boolean;
  };
  sync: {
    enabled: boolean;
    provider: 'google-drive' | 'dropbox' | null;
    schedule: 'manual' | 'daily' | 'weekly';
  };
  privacy: {
    shareAnalytics: boolean;
    localProcessingOnly: boolean;
  };
}

const defaultSettings: Settings = {
  defaultCollection: 'default',
  aiInsightDepth: 'detailed',
  notifications: {
    enabled: true,
    captureSuccess: true,
    syncComplete: true,
    aiProcessing: false
  },
  sync: {
    enabled: false,
    provider: null,
    schedule: 'manual'
  },
  privacy: {
    shareAnalytics: false,
    localProcessingOnly: true
  }
};

const Settings: React.FC = () => {
  const { sendToBackground } = useExtensionMessaging();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  
  useEffect(() => {
    const loadSettings = async () => {
      setLoading(true);
      try {
        // This would be implemented when the backend is ready
        // const response = await sendToBackground({ 
        //   kind: 'popup.settings.fetch',
        //   payload: {} 
        // });
        // setSettings(response.settings || defaultSettings);
        
        // For now, use defaults
        setSettings(defaultSettings);
      } catch (error) {
        console.error('Failed to load settings:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadSettings();
  }, [sendToBackground]);
  
  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    
    try {
      // This would be implemented when the backend is ready
      // await sendToBackground({
      //   kind: 'popup.settings.update',
      //   payload: { settings }
      // });
      
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      console.error('Failed to save settings:', error);
      alert('Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  
  const updateSetting = (path: string, value: any) => {
    setSettings(prev => {
      const keys = path.split('.');
      const updated = { ...prev };
      let current: any = updated;
      
      for (let i = 0; i < keys.length - 1; i++) {
        current[keys[i]] = { ...current[keys[i]] };
        current = current[keys[i]];
      }
      
      current[keys[keys.length - 1]] = value;
      return updated;
    });
  };
  
  if (loading) {
    return (
      <div className="text-center py-8">
        <LoadingSpinner className="mx-auto mb-4" />
        <p className="text-sm text-gray-600">Loading settings...</p>
      </div>
    );
  }
  
  return (
    <div className="space-y-4">
      {/* General Settings */}
      <div className="card">
        <div className="card-header">
          General
        </div>
        
        <div className="space-y-4">
          <div>
            <label className="form-label">
              Default Collection
            </label>
            <select 
              className="form-input"
              value={settings.defaultCollection}
              onChange={(e) => updateSetting('defaultCollection', e.target.value)}
            >
              <option value="default">Default Collection</option>
              <option value="learning">Learning</option>
              <option value="entertainment">Entertainment</option>
              <option value="tutorials">Tutorials</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              New videos will be added to this collection by default
            </p>
          </div>
          
          <div>
            <label className="form-label">
              AI Insight Depth
            </label>
            <select 
              className="form-input"
              value={settings.aiInsightDepth}
              onChange={(e) => updateSetting('aiInsightDepth', e.target.value)}
            >
              <option value="basic">Basic (faster processing)</option>
              <option value="detailed">Detailed (balanced)</option>
              <option value="comprehensive">Comprehensive (slower, thorough)</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              Controls how much AI analysis is performed on videos
            </p>
          </div>
        </div>
      </div>
      
      {/* Notifications */}
      <div className="card">
        <div className="card-header">
          Notifications
        </div>
        
        <div className="space-y-3">
          <label className="flex items-center">
            <input 
              type="checkbox"
              className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
              checked={settings.notifications.enabled}
              onChange={(e) => updateSetting('notifications.enabled', e.target.checked)}
            />
            <span className="ml-2 text-sm text-gray-700">
              Enable notifications
            </span>
          </label>
          
          {settings.notifications.enabled && (
            <div className="ml-6 space-y-2">
              <label className="flex items-center">
                <input 
                  type="checkbox"
                  className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
                  checked={settings.notifications.captureSuccess}
                  onChange={(e) => updateSetting('notifications.captureSuccess', e.target.checked)}
                />
                <span className="ml-2 text-sm text-gray-600">
                  Video capture success
                </span>
              </label>
              
              <label className="flex items-center">
                <input 
                  type="checkbox"
                  className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
                  checked={settings.notifications.syncComplete}
                  onChange={(e) => updateSetting('notifications.syncComplete', e.target.checked)}
                />
                <span className="ml-2 text-sm text-gray-600">
                  Sync complete
                </span>
              </label>
              
              <label className="flex items-center">
                <input 
                  type="checkbox"
                  className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
                  checked={settings.notifications.aiProcessing}
                  onChange={(e) => updateSetting('notifications.aiProcessing', e.target.checked)}
                />
                <span className="ml-2 text-sm text-gray-600">
                  AI processing complete
                </span>
              </label>
            </div>
          )}
        </div>
      </div>
      
      {/* Cloud Sync */}
      <div className="card">
        <div className="card-header">
          Cloud Sync
        </div>
        
        <div className="space-y-4">
          <label className="flex items-center">
            <input 
              type="checkbox"
              className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
              checked={settings.sync.enabled}
              onChange={(e) => updateSetting('sync.enabled', e.target.checked)}
            />
            <span className="ml-2 text-sm text-gray-700">
              Enable cloud sync
            </span>
          </label>
          
          {settings.sync.enabled && (
            <div className="space-y-3">
              <div>
                <label className="form-label">
                  Sync Provider
                </label>
                <select 
                  className="form-input"
                  value={settings.sync.provider || ''}
                  onChange={(e) => updateSetting('sync.provider', e.target.value || null)}
                >
                  <option value="">Select a provider</option>
                  <option value="google-drive">Google Drive</option>
                  <option value="dropbox">Dropbox</option>
                </select>
              </div>
              
              <div>
                <label className="form-label">
                  Sync Schedule
                </label>
                <select 
                  className="form-input"
                  value={settings.sync.schedule}
                  onChange={(e) => updateSetting('sync.schedule', e.target.value)}
                >
                  <option value="manual">Manual only</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              
              <Button variant="ghost" className="text-sm">
                Connect Account
              </Button>
            </div>
          )}
        </div>
      </div>
      
      {/* Privacy */}
      <div className="card">
        <div className="card-header">
          Privacy & Data
        </div>
        
        <div className="space-y-3">
          <label className="flex items-center">
            <input 
              type="checkbox"
              className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
              checked={settings.privacy.localProcessingOnly}
              onChange={(e) => updateSetting('privacy.localProcessingOnly', e.target.checked)}
            />
            <span className="ml-2 text-sm text-gray-700">
              Local processing only (recommended)
            </span>
          </label>
          <p className="text-xs text-gray-500 ml-6">
            All AI processing happens on your computer using Ollama
          </p>
          
          <label className="flex items-center">
            <input 
              type="checkbox"
              className="rounded border-gray-300 text-youtube-red focus:ring-youtube-red"
              checked={settings.privacy.shareAnalytics}
              onChange={(e) => updateSetting('privacy.shareAnalytics', e.target.checked)}
            />
            <span className="ml-2 text-sm text-gray-700">
              Share anonymous usage analytics
            </span>
          </label>
          <p className="text-xs text-gray-500 ml-6">
            Helps improve the extension (no personal data is shared)
          </p>
        </div>
      </div>
      
      {/* Actions */}
      <div className="space-y-3">
        <Button 
          variant="primary" 
          onClick={handleSave}
          disabled={saving}
          className="w-full"
        >
          {saving ? (
            <>
              <LoadingSpinner className="mr-2" />
              Saving...
            </>
          ) : saved ? (
            <>✓ Saved</>
          ) : (
            'Save Settings'
          )}
        </Button>
        
        <div className="text-center">
          <button className="text-sm text-gray-500 hover:text-gray-700">
            Reset to defaults
          </button>
        </div>
      </div>
      
      {/* Extension Info */}
      <div className="card bg-gray-50">
        <div className="text-sm text-gray-600 space-y-1">
          <div className="flex justify-between">
            <span>Extension Version:</span>
            <span>1.0.0</span>
          </div>
          <div className="flex justify-between">
            <span>Ollama Status:</span>
            <span className="text-green-600">Connected</span>
          </div>
          <div className="flex justify-between">
            <span>Storage Used:</span>
            <span>2.3 MB</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;