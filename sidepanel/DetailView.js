import { escapeHtml, formatDuration } from './utils.js';

export class DetailView {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
  }

  async openVideoDetailView(videoId) {
    try {
      this.sidePanel.showProcessing('libraryProcessing');

      // Fetch video details
      const response = await chrome.runtime.sendMessage({
        kind: 'get-video-details',
        payload: { videoId }
      });

      if (response && response.success && response.video) {
        const video = response.video;
        
        // Render details
        const html = await this.renderVideoDetailHTML(video);
        if (this.elements.detailViewContent) {
          this.elements.detailViewContent.innerHTML = html;
        }
        
        // Show detail pane
        if (this.elements.detailViewPane) {
          this.elements.detailViewPane.style.display = 'block';
          this.elements.detailViewPane.classList.add('active');
        }
        
        // Hide other tabs
        document.querySelectorAll('.tab-pane').forEach(pane => {
          if (pane.id !== 'detailViewPane') {
            pane.classList.remove('active');
          }
        });
        
        // Add handlers
        this.attachDetailViewHandlers(video);
        
      } else {
        this.sidePanel.showError('Failed to load video details');
      }
    } catch (error) {
      console.error('Error opening video details:', error);
      this.sidePanel.showError('Error opening video details: ' + error.message);
    } finally {
      this.sidePanel.hideProcessing('libraryProcessing');
    }
  }

  /**
   * Render video detail HTML
   */
  async renderVideoDetailHTML(video) {
    const thumbnail = video.thumbnailUrl || video.thumbnail || '';
    const thumbnailHtml = thumbnail 
      ? `<img src="${thumbnail}" alt="${escapeHtml(video.title)}" class="detail-thumbnail">`
      : `<div class="detail-thumbnail" style="display: flex; align-items: center; justify-content: center; font-size: 64px;">📹</div>`;

    // Format duration
    const duration = formatDuration(video.durationSeconds || video.duration);

    // Format dates
    const publishedDate = video.publishedAt || video.publishDate 
      ? new Date(video.publishedAt || video.publishDate).toLocaleDateString() 
      : 'Unknown';
    const savedDate = video.createdAt || video.savedAt
      ? new Date(video.createdAt || video.savedAt).toLocaleString()
      : 'Unknown';
    const lastWatched = video.lastWatchedAt || video.uiMetadata?.lastViewed
      ? new Date(video.lastWatchedAt || video.uiMetadata.lastViewed).toLocaleString()
      : 'Never';

    // Watch status badge
    const watchStatusClass = video.watchStatus ? `status-${video.watchStatus}` : '';
    const watchStatusBadge = video.watchStatus 
      ? `<span class="watch-status ${watchStatusClass}">${video.watchStatus}</span>`
      : '';

    // Get watch progress from v3 schema (uiMetadata.watchProgress) or fallback
    const watchProgress = video.uiMetadata?.watchProgress || video.watchPercent || 0;

    // Build HTML
    let html = `
      <div class="detail-hero">
        ${thumbnailHtml}
        <div class="detail-title">${escapeHtml(video.title)}</div>
        <div class="detail-channel">${escapeHtml(video.channelTitle || video.channel || 'Unknown Channel')}</div>
      </div>

      <div class="detail-actions">
        <button class="yt-shelf-btn yt-shelf-btn--primary" onclick="window.open('${video.canonicalUrl || video.url}', '_blank')">
          ▶️ Watch on YouTube
        </button>
        <button class="yt-shelf-btn yt-shelf-btn--secondary" id="editVideoBtn">
          ✏️ Edit
        </button>
        <button class="yt-shelf-btn yt-shelf-btn--secondary" id="deleteVideoDetailBtn">
          🗑️ Delete
        </button>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">📊 Metadata</div>
        <div class="detail-meta-grid">
          <div class="detail-meta-item">
            <div class="detail-meta-label">Watch Status</div>
            <div class="detail-meta-value">${watchStatusBadge || 'Unwatched'}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Watch Progress</div>
            <div class="detail-meta-value">${watchProgress}%</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Duration</div>
            <div class="detail-meta-value">${duration}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Published</div>
            <div class="detail-meta-value">${publishedDate}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Saved</div>
            <div class="detail-meta-value">${savedDate}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Last Watched</div>
            <div class="detail-meta-value">${lastWatched}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Video ID</div>
            <div class="detail-meta-value" style="font-family: monospace; font-size: 11px;">${escapeHtml(video.youtubeId || 'N/A')}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Entry ID</div>
            <div class="detail-meta-value" style="font-family: monospace; font-size: 11px;">${escapeHtml(video.id || video.videoEntryId || 'N/A')}</div>
          </div>
        </div>
      </div>
    `;

    // Description
    // NOTE (Spec 012): video.description is no longer stored, so the
    // description section is not rendered.


    // Collections (v3 schema: resolve IDs to names)
    if (video.collections && video.collections.length > 0) {
      const collectionNames = video.collections
        .map(collId => {
          const collection = this.sidePanel.collections.find(c => c.collectionId === collId || c.id === collId);
          return collection ? collection.name : collId;
        })
        .filter(Boolean);
      
      if (collectionNames.length > 0) {
        const collectionBadges = collectionNames
          .map(name => `<span class="detail-tag">📁 ${escapeHtml(name)}</span>`)
          .join('');
        html += `
          <div class="detail-section">
            <div class="detail-section-title">📁 Collections</div>
            <div class="detail-tags">${collectionBadges}</div>
          </div>
        `;
      }
    }

    // Category (v3 schema: resolve ID to name from aiInsights)
    if (video.aiInsights?.suggestedCategoryId || video.categoryId) {
      const categoryId = video.aiInsights?.suggestedCategoryId || video.categoryId;
      console.log('📂 Resolving category ID:', categoryId);
      // Try to get category name from repository
      try {
        const categoryRepo = this.sidePanel.categoryRepository;
        if (categoryRepo) {
          const category = await categoryRepo.findById(categoryId);
          console.log('📂 Resolved category:', category);
          if (category) {
            html += `
              <div class="detail-section">
                <div class="detail-section-title">📂 Category ${this.renderRegenerateControl('category', video.videoEntryId || video.id)}</div>
                <div class="detail-tags" data-detail-value="category"><span class="detail-tag">${escapeHtml(category.name)}</span></div>
                ${this.renderRegenerateFeedbackRow('category', video.videoEntryId || video.id)}
              </div>
            `;
          }
        }
      } catch (error) {
        console.error('Failed to load category:', error);
      }
    }

    // Tags (v3 schema: resolve IDs to names)
    // Merge user tags (video.tags) and AI tags (video.aiInsights.suggestedTagIds)
    const userTagIds = video.tags || video.userInputs?.tags || [];
    const aiTagIds = video.aiInsights?.suggestedTagIds || [];
    
    // Create unique set of all tag IDs
    const allTagIds = [...new Set([...userTagIds, ...aiTagIds])];

    console.log('🔍 Detail view - Tags:', JSON.stringify({
      userTags: userTagIds,
      aiTags: aiTagIds,
      merged: allTagIds
    }, null, 2));
    
    if (allTagIds.length > 0) {
      try {
        const tagRepo = this.sidePanel.tagRepository;
        if (tagRepo) {
          console.log('🏷️ Resolving tag IDs:', allTagIds);
          const tagPromises = allTagIds.map(tagId => 
            tagRepo.findById(tagId).catch(() => null)
          );
          const tags = await Promise.all(tagPromises);
          console.log('🏷️ Resolved tags:', tags);
          const tagNames = tags.filter(Boolean).map(t => t.name);
          
          if (tagNames.length > 0) {
            const tagBadges = tagNames
              .map(name => `<span class="detail-tag">${escapeHtml(name)}</span>`)
              .join('');
            html += `
              <div class="detail-section">
                <div class="detail-section-title">🏷️ Tags ${this.renderRegenerateControl('tags', video.videoEntryId || video.id)}</div>
                <div class="detail-tags" data-detail-value="tags">${tagBadges}</div>
                ${this.renderRegenerateFeedbackRow('tags', video.videoEntryId || video.id)}
              </div>
            `;
          }
        }
      } catch (error) {
        console.error('Failed to load tags:', error);
      }
    }

    // Personal Notes (v3 schema: check userInputs.notes or root level)
    const notes = video.userInputs?.notes || video.notes;
    if (notes) {
      html += `
        <div class="detail-section">
          <div class="detail-section-title">📋 Personal Notes</div>
          <div class="detail-notes">${escapeHtml(notes)}</div>
        </div>
      `;
    }

    // AI Summary (v3 schema: from aiInsights.summary)
    if (video.aiInsights?.summary) {
      html += `
        <div class="detail-section">
          <div class="detail-section-title">🤖 AI Summary ${this.renderRegenerateControl('summary', video.videoEntryId || video.id)}</div>
          <div class="detail-description" data-detail-value="summary">${escapeHtml(video.aiInsights.summary)}</div>
          ${this.renderRegenerateFeedbackRow('summary', video.videoEntryId || video.id)}
        </div>
      `;
    }

    // AI Insights (when available)
    if (video.aiInsights) {
      html += this.renderAIInsightsSection(video.aiInsights);
    }

    // Knowledge Connections (when available)
    if (video.connections) {
      html += this.renderConnectionsSection(video.connections);
    }

    // UI Metadata (view count, bookmarks, etc.)
    if (video.uiMetadata) {
      html += this.renderUIMetadataSection(video.uiMetadata);
    }

    return html;
  }

  // Lightweight post-save regenerate trigger (reuses the background 'regenerate-ai-field' handler).
  // A small 🔄 icon shown next to each saved AI field's title.
  renderRegenerateControl(field, videoEntryId) {
    if (!videoEntryId) return '';
    return `<button class="detail-regen-icon" data-regen-field="${field}" data-regen-entry="${escapeHtml(videoEntryId)}" title="Regenerate ${field}" type="button">🔄</button>`;
  }

  // Collapsible one-line feedback row revealed by the icon; hidden until clicked.
  renderRegenerateFeedbackRow(field, videoEntryId) {
    if (!videoEntryId) return '';
    return `
      <div class="detail-regen-row" data-regen-row="${field}" hidden>
        <input class="detail-regen-input" data-regen-input="${field}" type="text" placeholder="Optional feedback (e.g. 'shorter', 'focus on X')" />
        <button class="detail-regen-go" data-regen-go="${field}" type="button">↻ Regenerate</button>
        <button class="detail-regen-cancel" data-regen-cancel="${field}" type="button">✕</button>
        <span class="detail-regen-status" data-regen-status="${field}"></span>
      </div>
    `;
  }

  // Wire the post-save regenerate icons/feedback rows in the detail view. Calls the existing
  // 'regenerate-ai-field' background handler and updates the displayed value in place.
  _bindDetailRegenerate(video) {
    const root = this.element;
    if (!root) return;

    root.querySelectorAll('.detail-regen-icon').forEach(icon => {
      icon.addEventListener('click', () => {
        const field = icon.dataset.regenField;
        const row = root.querySelector(`[data-regen-row="${field}"]`);
        if (row) row.hidden = !row.hidden;
      });
    });

    root.querySelectorAll('.detail-regen-cancel').forEach(btn => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.regenCancel;
        const row = root.querySelector(`[data-regen-row="${field}"]`);
        if (row) row.hidden = true;
      });
    });

    root.querySelectorAll('.detail-regen-go').forEach(btn => {
      btn.addEventListener('click', async () => {
        const field = btn.dataset.regenGo;
        const entryId = video.videoEntryId || video.id;
        const input = root.querySelector(`[data-regen-input="${field}"]`);
        const status = root.querySelector(`[data-regen-status="${field}"]`);
        const feedback = input ? input.value.trim() : '';
        if (status) status.textContent = '⏳ regenerating…';

        try {
          const response = await this.sidePanel.sendMessage({
            kind: 'regenerate-ai-field',
            payload: { videoEntryId: entryId, field, feedback }
          });
          if (response && response.success) {
            this._updateDetailValue(field, response.data.newValue);
            if (status) status.textContent = '✅ done';
          } else {
            if (status) status.textContent = `❌ ${response?.error || 'failed'}`;
          }
        } catch (err) {
          console.error(`Detail regenerate failed (${field}):`, err);
          if (status) status.textContent = `❌ ${err.message || 'error'}`;
        } finally {
          setTimeout(() => { if (status) status.textContent = ''; }, 3000);
        }
      });
    });
  }

  _updateDetailValue(field, newValue) {
    const root = this.element;
    const container = root.querySelector(`[data-detail-value="${field}"]`);
    if (!container) return;
    if (field === 'tags' && Array.isArray(newValue)) {
      container.innerHTML = newValue
        .map(t => `<span class="detail-tag">${escapeHtml(typeof t === 'string' ? t : (t.name || ''))}</span>`)
        .join('');
    } else if (field === 'category') {
      container.innerHTML = `<span class="detail-tag">${escapeHtml(String(newValue))}</span>`;
    } else {
      container.textContent = String(newValue);
    }
  }

  renderAIInsightsSection(aiInsights) {
    if (!aiInsights) return '';

    let html = `
      <div class="detail-section">
        <div class="detail-section-title">🤖 AI Insights</div>
    `;

    const status = aiInsights.processingStatus || 'offline';
    const confidence = typeof aiInsights.confidence === 'number' 
      ? `${Math.round(aiInsights.confidence * 100)}%` 
      : 'N/A';
    const lastProcessed = aiInsights.lastProcessed 
      ? new Date(aiInsights.lastProcessed).toLocaleString()
      : 'Never';
    const model = aiInsights.ollamaModel || 'N/A';

    html += `
      <div class="detail-meta-grid" style="margin-bottom: var(--yt-shelf-space-3);">
        <div class="detail-meta-item">
          <div class="detail-meta-label">Status</div>
          <div class="detail-meta-value">${escapeHtml(status)}</div>
        </div>
        <div class="detail-meta-item">
          <div class="detail-meta-label">Confidence</div>
          <div class="detail-meta-value">${confidence}</div>
        </div>
        <div class="detail-meta-item">
          <div class="detail-meta-label">Last Processed</div>
          <div class="detail-meta-value">${lastProcessed}</div>
        </div>
        <div class="detail-meta-item">
          <div class="detail-meta-label">Model</div>
          <div class="detail-meta-value">${escapeHtml(model)}</div>
        </div>
      </div>
    `;

    // Directional summaries
    if (aiInsights.directionalSummaries) {
      html += '<div class="detail-insights">';
      
      for (const [direction, summary] of Object.entries(aiInsights.directionalSummaries)) {
        if (summary && summary.trim()) {
          const label = direction.charAt(0).toUpperCase() + direction.slice(1);
          html += `
            <div class="detail-insight">
              <div class="detail-insight-label">${escapeHtml(label)} Perspective</div>
              <div class="detail-insight-text">${escapeHtml(summary)}</div>
            </div>
          `;
        }
      }
      
      html += '</div>';
    } else {
      html += '<div class="detail-empty">No AI insights generated yet.</div>';
    }

    html += '</div>';
    return html;
  }

  renderConnectionsSection(connections) {
    if (!connections) return '';

    let html = `
      <div class="detail-section">
        <div class="detail-section-title">🔗 Knowledge Connections</div>
    `;

    const hasConnections = connections.relatedVideos && connections.relatedVideos.length > 0;
    const hasPrereqs = connections.learningPath?.prerequisites?.length > 0;
    const hasNextSteps = connections.learningPath?.nextSteps?.length > 0;

    if (!hasConnections && !hasPrereqs && !hasNextSteps) {
      html += '<div class="detail-empty">No connections discovered yet.</div>';
    } else {
      // Related videos
      if (hasConnections) {
        html += `
          <div style="margin-bottom: var(--yt-shelf-space-3);">
            <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">Related Videos</div>
            <div class="detail-connections">
        `;
        connections.relatedVideos.slice(0, 5).forEach(relatedId => {
          html += `
            <div class="detail-connection-item" data-video-id="${escapeHtml(relatedId)}">
              📹 ${escapeHtml(relatedId)}
            </div>
          `;
        });
        html += '</div></div>';
      }

      // Learning path
      if (hasPrereqs || hasNextSteps) {
        html += '<div style="margin-top: var(--yt-shelf-space-3);">';
        
        if (hasPrereqs) {
          html += `
            <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">Prerequisites</div>
            <div class="detail-connections" style="margin-bottom: var(--yt-shelf-space-3);">
          `;
          connections.learningPath.prerequisites.forEach(prereqId => {
            html += `
              <div class="detail-connection-item" data-video-id="${escapeHtml(prereqId)}">
                ⬅️ ${escapeHtml(prereqId)}
              </div>
            `;
          });
          html += '</div>';
        }

        if (hasNextSteps) {
          html += `
            <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">Next Steps</div>
            <div class="detail-connections">
          `;
          connections.learningPath.nextSteps.forEach(nextId => {
            html += `
              <div class="detail-connection-item" data-video-id="${escapeHtml(nextId)}">
                ➡️ ${escapeHtml(nextId)}
              </div>
            `;
          });
          html += '</div>';
        }
        
        html += '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  renderUIMetadataSection(uiMetadata) {
    if (!uiMetadata) return '';

    // NOTE: These fields are populated by watching the video on YouTube
    // The content script tracks watch progress and updates these values
    const viewCount = uiMetadata.viewCount || 0;
    const lastViewed = uiMetadata.lastViewed 
      ? new Date(uiMetadata.lastViewed).toLocaleString()
      : 'Never';
    const bookmarked = uiMetadata.bookmarked ? '⭐ Yes' : 'No';

    return `
      <div class="detail-section">
        <div class="detail-section-title">📈 Usage Statistics</div>
        <div class="detail-meta-grid">
          <div class="detail-meta-item">
            <div class="detail-meta-label">View Count</div>
            <div class="detail-meta-value">${viewCount}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Last Viewed</div>
            <div class="detail-meta-value">${lastViewed}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Bookmarked</div>
            <div class="detail-meta-value">${bookmarked}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Search Keywords</div>
            <div class="detail-meta-value">${uiMetadata.searchKeywords?.length || 0} keywords</div>
          </div>
        </div>
      </div>
    `;
  }

  attachDetailViewHandlers(video) {
    // Delete button
    const deleteBtn = document.getElementById('deleteVideoDetailBtn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async () => {
        await this.sidePanel.libraryTab.deleteVideo(video.id || video.videoEntryId);
        this.sidePanel.switchTab('library'); // Go back to library after delete
      });
    }

    // Edit button - Open preview modal for editing
    const editBtn = document.getElementById('editVideoBtn');
    if (editBtn) {
      editBtn.addEventListener('click', async () => {
        console.log('📝 Opening edit modal for video:', video.videoEntryId || video.id);
        await this.openEditModalFromDetailView(video);
      });
    }

    // Lightweight post-save regenerate (icon + collapsible feedback). Reuses 'regenerate-ai-field'.
    this._bindDetailRegenerate(video);

    // Connection item clicks
    document.querySelectorAll('.detail-connection-item').forEach(item => {
      item.addEventListener('click', () => {
        const videoId = item.dataset.videoId;
        if (videoId) {
          // Open detail view for the connected video
          this.openVideoDetailView(videoId);
        }
      });
    });
  }

  /**
   * Open preview modal for editing an existing video from detail view
   * @param {Object} video - Video entry to edit
   */
  async openEditModalFromDetailView(video) {
    try {
      console.log('🔧 Opening edit modal for video:', video.title);
      
      // Keep IDs as-is - PreviewModal's MultiSelectDropdown expects IDs in selected array
      const suggestedCategoryId = video.aiInsights?.suggestedCategoryId || null;
      const suggestedTagIds = video.aiInsights?.suggestedTagIds || [];
      
      console.log('📋 Passing IDs to PreviewModal:', {
        categoryId: suggestedCategoryId,
        tagIds: suggestedTagIds
      });

      // Prepare video data in the structure expected by PreviewModal.populate()
      // Structure must match: { metadata: {}, aiInsights: {}, userInputs: {}, validation: {} }
      const videoData = {
        videoEntryId: video.videoEntryId || video.id,
        metadata: {
          youtubeId: video.youtubeId,
          title: video.title,
          channelTitle: video.channelTitle,
          publishedAt: video.publishedAt,
          durationSeconds: video.durationSeconds,
          thumbnailUrl: video.thumbnailUrl,
          canonicalUrl: video.canonicalUrl
        },
        aiInsights: {
          summary: video.aiInsights?.summary || '',
          suggestedCategory: suggestedCategoryId, // Pass ID directly
          generatedTags: suggestedTagIds, // Pass IDs directly
          confidence: video.aiInsights?.confidence || 0,
          processingStatus: video.aiInsights?.processingStatus || 'complete',
          ollamaModel: video.aiInsights?.ollamaModel || null,
          lastProcessed: video.aiInsights?.lastProcessed || null,
          promptVersion: video.aiInsights?.promptVersion || null
        },
        userInputs: {
          collections: video.collections || [],
          tags: video.userInputs?.tags || video.tags || [],
          notes: video.userInputs?.notes || video.notes || '',
          naturalLanguageInput: video.userInputs?.naturalLanguageInput || ''
        },
        validation: {
          isValid: true,
          errors: [],
          isDuplicate: false
        }
      };

      console.log('📦 Prepared video data for edit:', {
        metadata: videoData.metadata,
        aiInsights: videoData.aiInsights,
        userInputs: videoData.userInputs
      });

      // Initialize preview modal if not already created
      if (!this.sidePanel.previewModal) {
        await this.sidePanel.saveTab.initPreviewModal();
      }

      // Store the video entry ID for saving updates
      this.sidePanel.saveTab.currentVideoEntryId = video.videoEntryId || video.id;
      console.log('📦 Stored videoEntryId for editing:', this.sidePanel.saveTab.currentVideoEntryId);

      // Populate modal with video data
      await this.sidePanel.previewModal.populate(videoData);
      
      // Open modal
      this.sidePanel.previewModal.open();
      
    } catch (error) {
      console.error('❌ Failed to open edit modal:', error);
      this.sidePanel.showError('Failed to open edit modal: ' + error.message);
    }
  }
}
