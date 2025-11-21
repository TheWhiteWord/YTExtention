import { escapeHtml, formatDate } from './utils.js';

export class StudiesTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
  }

  init() {
    // No specific event listeners for now, but structure is ready
  }

  async loadStudies() {
    try {
      this.sidePanel.showProcessing('studiesProcessing');
      const grid = this.elements.studiesGrid;
      const emptyState = this.elements.studiesEmptyState;

      if (!grid || !emptyState) {
        console.error('Studies UI elements not found');
        return;
      }

      // Get all studies sorted by lastModified DESC
      const studies = await this.sidePanel.studyRepository.getAll();

      // Show/hide empty state
      if (studies.length === 0) {
        grid.style.display = 'none';
        emptyState.style.display = 'block';
        this.sidePanel.hideProcessing('studiesProcessing');
        return;
      }

      grid.style.display = 'grid';
      emptyState.style.display = 'none';

      // Render study cards
      grid.innerHTML = studies.map(study => this.createStudyCard(study)).join('');

      // Add click handlers
      this.addStudyCardHandlers(grid);

      this.sidePanel.hideProcessing('studiesProcessing');
    } catch (error) {
      console.error('❌ Error loading studies:', error);
      this.sidePanel.hideProcessing('studiesProcessing');
      this.sidePanel.showError('Failed to load studies: ' + error.message);
    }
  }

  createStudyCard(study) {
    const excerpt = this.extractExcerpt(study.content);
    const sourceCount = study.sourceVideoIds?.length || 0;
    const lastModified = formatDate(study.lastModified);

    return `
      <div class="study-card" data-study-id="${study.studyId}">
        <div class="study-card-header">
          <div class="study-card-title">${escapeHtml(study.title)}</div>
          <div class="study-card-version">v${study.version}</div>
        </div>
        <div class="study-card-excerpt">${escapeHtml(excerpt)}</div>
        <div class="study-card-meta">
          <div class="study-card-meta-item">
            <span>📹</span>
            <span>${sourceCount} source${sourceCount !== 1 ? 's' : ''}</span>
          </div>
          <div class="study-card-meta-item">
            <span>🕒</span>
            <span>${lastModified}</span>
          </div>
        </div>
      </div>
    `;
  }

  extractExcerpt(content) {
    if (!content) return 'No content available';

    // Remove markdown headers, links, etc.
    const plainText = content
      .replace(/^#+\s+/gm, '') // Remove headers
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove links
      .replace(/[*_~`]/g, '') // Remove formatting
      .replace(/\n+/g, ' ') // Replace newlines with spaces
      .trim();

    // Return first 100 chars
    return plainText.length > 100 
      ? plainText.substring(0, 100) + '...' 
      : plainText;
  }

  addStudyCardHandlers(container) {
    container.querySelectorAll('.study-card').forEach(card => {
      card.addEventListener('click', () => {
        const studyId = card.dataset.studyId;
        if (studyId) {
          this.openStudyInNewTab(studyId);
        }
      });
    });
  }

  openStudyInNewTab(studyId) {
    // Create URL for study viewer page
    const studyViewerUrl = chrome.runtime.getURL(`study-viewer.html?id=${studyId}`);
    
    // Open in new tab
    chrome.tabs.create({ url: studyViewerUrl });
    
    console.log('📖 Opened study in new tab:', studyId);
  }
}
