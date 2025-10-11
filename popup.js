// popup.js - Vanilla JavaScript for Chrome Extension Popup
// No frameworks, no build tools, just pure JavaScript!

class YouTubeCollectionsPopup {
  constructor() {
    this.videoData = null;
    this.collections = [];
    this.init();
  }

  async init() {
    // Load collections and check if we're on YouTube
    await this.loadCollections();
    await this.checkCurrentTab();
    this.setupEventListeners();
  }

  async loadCollections() {
    try {
      // Get collections from storage (mock for now)
      this.collections = [
        { id: 'watch-later', name: '📺 Watch Later' },
        { id: 'tutorials', name: '🎓 Tutorials' },
        { id: 'entertainment', name: '🎬 Entertainment' }
      ];
      
      this.populateCollectionSelect();
    } catch (error) {
      this.showStatus('Error loading collections', 'error');
    }
  }

  async checkCurrentTab() {
    try {
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (tab.url && tab.url.includes('youtube.com/watch')) {
        await this.extractVideoData(tab);
        this.showVideoForm();
      } else {
        this.showLibraryView();
      }
    } catch (error) {
      this.showStatus('Error checking current tab', 'error');
      this.showLibraryView();
    }
  }

  async extractVideoData(tab) {
    try {
      // Extract video ID from URL
      const url = new URL(tab.url);
      const videoId = url.searchParams.get('v');
      
      if (!videoId) {
        throw new Error('No video ID found');
      }

      // Get video data from tab (injected content script would provide this)
      const videoData = await this.getVideoDataFromTab(tab.id);
      
      this.videoData = {
        id: videoId,
        url: tab.url,
        title: videoData?.title || tab.title,
        channel: videoData?.channel || 'Unknown Channel',
        description: videoData?.description || '',
        thumbnail: videoData?.thumbnail || ''
      };

      this.displayVideoInfo();
    } catch (error) {
      console.error('Error extracting video data:', error);
      this.videoData = {
        id: 'unknown',
        url: tab.url,
        title: tab.title,
        channel: 'YouTube',
        description: '',
        thumbnail: ''
      };
      this.displayVideoInfo();
    }
  }

  async getVideoDataFromTab(tabId) {
    try {
      // Inject content script to extract video data
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        function: () => {
          // This runs in the YouTube page context
          const titleElement = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
          const channelElement = document.querySelector('#owner #channel-name a');
          const descElement = document.querySelector('#description-text');
          
          return {
            title: titleElement?.textContent?.trim() || document.title,
            channel: channelElement?.textContent?.trim() || 'Unknown Channel',
            description: descElement?.textContent?.trim() || '',
            thumbnail: document.querySelector('video')?.poster || ''
          };
        }
      });

      return results[0]?.result;
    } catch (error) {
      console.error('Error getting video data from tab:', error);
      return null;
    }
  }

  populateCollectionSelect() {
    const select = document.getElementById('collection');
    select.innerHTML = '';
    
    this.collections.forEach(collection => {
      const option = document.createElement('option');
      option.value = collection.id;
      option.textContent = collection.name;
      select.appendChild(option);
    });

    // Add "Create New" option
    const newOption = document.createElement('option');
    newOption.value = 'new';
    newOption.textContent = '➕ Create New Collection...';
    select.appendChild(newOption);
  }

  displayVideoInfo() {
    if (!this.videoData) return;

    document.getElementById('video-title').textContent = this.videoData.title;
    document.getElementById('video-channel').textContent = this.videoData.channel;
  }

  showVideoForm() {
    document.getElementById('video-form').classList.remove('hidden');
    document.getElementById('library-view').classList.add('hidden');
  }

  showLibraryView() {
    document.getElementById('video-form').classList.add('hidden');
    document.getElementById('library-view').classList.remove('hidden');
  }

  showStatus(message, type = 'success') {
    const statusEl = document.getElementById('status');
    statusEl.textContent = message;
    statusEl.className = `status ${type}`;
    statusEl.classList.remove('hidden');

    // Auto-hide after 3 seconds
    setTimeout(() => {
      statusEl.classList.add('hidden');
    }, 3000);
  }

  setupEventListeners() {
    // Save button
    document.getElementById('save-btn').addEventListener('click', () => {
      this.saveVideo();
    });

    // Cancel button
    document.getElementById('cancel-btn').addEventListener('click', () => {
      window.close();
    });

    // Collection select change
    document.getElementById('collection').addEventListener('change', (e) => {
      if (e.target.value === 'new') {
        this.createNewCollection();
      }
    });

    // View Library button (replaces inline onclick)
    const viewLibraryBtn = document.getElementById('view-library-btn');
    if (viewLibraryBtn) {
      viewLibraryBtn.addEventListener('click', () => {
        chrome.tabs.create({url: 'options.html'});
      });
    }
  }

  async saveVideo() {
    if (!this.videoData) return;

    const saveBtn = document.getElementById('save-btn');
    const saveText = document.getElementById('save-text');
    const saveLoading = document.getElementById('save-loading');

    // Show loading state
    saveBtn.disabled = true;
    saveText.classList.add('hidden');
    saveLoading.classList.remove('hidden');

    console.log('🚀 Starting video save process...');

    try {
      const formData = {
        video: this.videoData,
        collection: document.getElementById('collection').value,
        tags: document.getElementById('tags').value.split(',').map(t => t.trim()).filter(t => t),
        notes: document.getElementById('notes').value,
        savedAt: new Date().toISOString()
      };

      console.log('🚀 Saving video using converted TypeScript backend services...');

      // Send to background script (now uses converted VideoEntryRepository!)
      const response = await chrome.runtime.sendMessage({
        kind: 'save-video',
        payload: formData
      });

      if (response.error) {
        throw new Error(response.error);
      }

      this.showStatus('✅ Video saved with AI insights!', 'success');
      
      // Show additional info about the conversion
      setTimeout(() => {
        this.showStatus('🎯 Powered by converted TypeScript services!', 'success');
      }, 1000);
      
      // Close popup after delay
      setTimeout(() => window.close(), 2500);

    } catch (error) {
      console.error('❌ Error saving video:', error);
      this.showStatus('Error saving video. Please try again.', 'error');
    } finally {
      // Reset button state
      saveBtn.disabled = false;
      saveText.classList.remove('hidden');
      saveLoading.classList.add('hidden');
    }
  }

  async createNewCollection() {
    const name = prompt('Enter collection name:');
    if (!name) {
      // Reset select to previous value
      document.getElementById('collection').value = this.collections[0]?.id || 'watch-later';
      return;
    }

    const newCollection = {
      id: name.toLowerCase().replace(/\s+/g, '-'),
      name: `📁 ${name}`
    };

    this.collections.push(newCollection);
    this.populateCollectionSelect();
    document.getElementById('collection').value = newCollection.id;

    // Save to storage
    try {
      await chrome.runtime.sendMessage({
        kind: 'create-collection',
        payload: newCollection
      });
    } catch (error) {
      console.error('Error creating collection:', error);
    }
  }
}

// Initialize popup when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new YouTubeCollectionsPopup();
});