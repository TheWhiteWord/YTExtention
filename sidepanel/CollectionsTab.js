import { escapeHtml } from './utils.js';

export class CollectionsTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Quick actions
    this.elements.createCollectionBtn.addEventListener('click', 
      () => this.sidePanel.createCollection()
    );
  }

  displayCollections(collections) {
    const container = this.elements.collectionsGrid;
    
    if (!collections || collections.length === 0) {
      container.innerHTML = `
        <div class="yt-shelf-text-center yt-shelf-text-gray-500">
          No collections yet. Create your first collection!
        </div>
      `;
      return;
    }

    container.innerHTML = collections.map(collection => `
      <div class="collection-card" data-collection-id="${collection.collectionId}">
        <div class="collection-name">${escapeHtml(collection.name)}</div>
        <div class="collection-count">${collection.videoCount} videos</div>
      </div>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.collection-card').forEach(card => {
      card.addEventListener('click', () => {
        const collectionId = card.dataset.collectionId;
        this.sidePanel.openCollection(collectionId);
      });
    });
  }
}
