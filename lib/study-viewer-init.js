/**
 * Study Viewer Initialization Script
 * Loads and renders a study document in study-viewer.html
 */

import { StudyViewer } from './StudyViewer.js';

(async function() {
  'use strict';

  console.log('[study-viewer-init] Initializing...');

  try {
    // Get study ID from URL query parameter
    const urlParams = new URLSearchParams(window.location.search);
    const studyId = urlParams.get('id');

    console.log('[study-viewer-init] Study ID from URL:', studyId);

    if (!studyId) {
      throw new Error('No study ID provided. Add ?id=<study-id> to the URL.');
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(studyId)) {
      throw new Error('Invalid study ID format. Expected UUID v4.');
    }

    // Get DOM elements
    const loadingState = document.getElementById('loading-state');
    const contentContainer = document.getElementById('study-content');

    // Initialize StudyViewer component
    console.log('[study-viewer-init] Creating StudyViewer instance...');
    const viewer = new StudyViewer({
      container: contentContainer,
      studyId: studyId,
      
      // Callback: Export completed
      onExport: (study) => {
        console.log('[study-viewer-init] Study exported:', study.title);
      },
      
      // Callback: Source link clicked
      onSourceClick: (videoId, event) => {
        console.log('[study-viewer-init] Source clicked:', videoId);
        // Default behavior: open YouTube link in new tab (handled by target="_blank")
      },
      
      // Callback: Error occurred
      onError: (error) => {
        console.error('[study-viewer-init] Error:', error);
        // Error is displayed by StudyViewer component
      }
    });

    // Render the study
    console.log('[study-viewer-init] Rendering study...');
    await viewer.render();

    // Hide loading, show content
    loadingState.style.display = 'none';
    contentContainer.style.display = 'block';

    // Update page title with study title
    if (viewer.study && viewer.study.title) {
      document.title = `${viewer.study.title} - Study Viewer`;
    }

    console.log('[study-viewer-init] ✅ Initialization complete!');

  } catch (error) {
    console.error('[study-viewer-init] ❌ Initialization failed:', error);

    // Display error state
    const loadingState = document.getElementById('loading-state');
    loadingState.innerHTML = `
      <div class="study-viewer__error">
        <div class="study-viewer__error-icon">⚠️</div>
        <h2 class="study-viewer__error-title">Failed to Load Study</h2>
        <p class="study-viewer__error-message">${error.message}</p>
        <button class="btn btn--primary study-viewer__error-retry" onclick="location.reload()">
          Reload Page
        </button>
      </div>
    `;
  }
})();
