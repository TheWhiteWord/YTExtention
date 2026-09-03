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
    const thumbnail = video.thumbnailUrl || '';
    const thumbnailHtml = thumbnail 
      ? `<img src="${thumbnail}" alt="${escapeHtml(video.title)}" class="detail-thumbnail">`
      : `<div class="detail-thumbnail" style="display: flex; align-items: center; justify-content: center; font-size: 64px;">📹</div>`;

    // Format duration
    const duration = formatDuration(video.durationSeconds);

    // Format dates
    const publishedDate = video.publishedAt
      ? new Date(video.publishedAt).toLocaleDateString()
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
        <div class="detail-channel">${escapeHtml(video.channelTitle || 'Unknown Channel')}</div>
      </div>

      <div class="detail-actions">
        <button class="yt-shelf-btn yt-shelf-btn--primary" onclick="window.open('${video.canonicalUrl}', '_blank')">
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
                <div class="detail-section-title">📂 Category</div>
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
                <div class="detail-section-title">🏷️ Tags</div>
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
          <div class="detail-section-title">🤖 AI Summary</div>
          <div class="detail-description" data-detail-value="summary">${escapeHtml(video.aiInsights.summary)}</div>
          ${this.renderRegenerateFeedbackRow('summary', video.videoEntryId || video.id)}
        </div>
      `;
    }

    // AI Insights (when available)
    if (video.aiInsights) {
      html += this.renderAIInsightsSection(video.aiInsights);
    }

    // Knowledge Connections (read from store)
    html += await this.renderConnectionsSection(video.videoEntryId || video.id);

    // UI Metadata (view count, bookmarks, etc.)
    if (video.uiMetadata) {
      html += this.renderUIMetadataSection(video.uiMetadata);
    }

    return html;
  }

  // Lightweight post-save regenerate trigger (reuses the background 'regenerate-ai-field' handler).
  // A collapsible-free one-line feedback row under each saved AI field.
  renderRegenerateFeedbackRow(field, videoEntryId) {
    if (!videoEntryId) return '';
    return `
      <div class="detail-regen-row" data-regen-row="${field}">
        <input class="detail-regen-input" data-regen-input="${field}" type="text" placeholder="Optional feedback (e.g. 'shorter', 'focus on X')" />
        <button class="detail-regen-go" data-regen-go="${field}" type="button">↻ Regenerate</button>
        <button class="detail-regen-cancel" data-regen-cancel="${field}" type="button">✕</button>
        <span class="detail-regen-status" data-regen-status="${field}"></span>
      </div>
    `;
  }

  // Wire the post-save regenerate feedback rows in the detail view. Calls the existing
  // 'regenerate-ai-field' background handler and updates the displayed value in place.
  _bindDetailRegenerate(video) {
    const root = this.elements?.detailViewContent;
    if (!root) return;

    root.querySelectorAll('.detail-regen-cancel').forEach(btn => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.regenCancel;
        const input = root.querySelector(`[data-regen-input="${field}"]`);
        if (input) input.value = '';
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
    const root = this.elements?.detailViewContent;
    if (!root) return;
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

  async renderConnectionsSection(videoId) {
    let html = `
      <div class="detail-section">
        <div class="detail-section-title">🔗 Knowledge Connections</div>
    `;

    const connections = await this.sidePanel.knowledgeConnectionRepo.getConnectionsForVideo(videoId);
    const allConnections = connections.all || [];

    if (allConnections.length === 0) {
      html += '<div class="detail-empty">No connections discovered yet.</div>';
    } else {
      // Separate concept bridges from regular connections
      const conceptBridges = allConnections.filter(c => c.connectionType === 'concept_bridge');
      const regularConnections = allConnections.filter(c => c.connectionType !== 'concept_bridge');

      // Group regular connections by target video
      const byTarget = new Map();
      
      for (const conn of regularConnections) {
        const targetId = conn.sourceVideoId === videoId ? conn.targetVideoId : conn.sourceVideoId;
        const targetVideo = await this.sidePanel.videoRepo.findById(targetId);
        const title = targetVideo ? targetVideo.title : targetId;
        
        if (!byTarget.has(targetId)) {
          byTarget.set(targetId, {
            targetId,
            title,
            targetVideo,
            connections: [],
            maxConfidence: 0
          });
        }
        
        const entry = byTarget.get(targetId);
        entry.connections.push(conn);
        const conf = conn.analysis?.confidence || conn.similarityScore || 0;
        if (conf > entry.maxConfidence) entry.maxConfidence = conf;
      }

      html += '<div class="detail-connections">';
      
      // Timestamp format helper
      const formatTimestamp = (seconds) => {
        const secs = Number(seconds) || 0;
        const mins = Math.floor(secs / 60);
        const s = Math.round(secs % 60);
        return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      };
      
      // Render regular connection cards
      for (const entry of byTarget.values()) {
        const confidence = Math.round(entry.maxConfidence * 100);
        const badgeClass = confidence >= 80 ? 'confidence-high' : confidence >= 60 ? 'confidence-medium' : 'confidence-low';
        
        const typeLabels = {
          'thematic-similarity': 'Similar Themes',
          'thematic-embedding': 'Content Match',
          'same-author': 'Same Creator',
          'follows-from': 'Sequel',
          'leads-to': 'Prequel',
          'complementary': 'Pairs Well'
        };

        const chips = entry.connections.map(conn => {
          const label = typeLabels[conn.connectionType] || conn.connectionType;
          return `<span class="connection-chip" data-strategy="${escapeHtml(conn.connectionType)}">${escapeHtml(label)}</span>`;
        }).join('');
        
        const evidence = JSON.stringify(
          entry.connections
            .filter(c => c.analysis?.reasoning)
            .map(c => c.analysis.reasoning)
        );

        // Check if any connection has section evidence
        const sectionEvidence = entry.connections
          .filter(c => c.sectionEvidence && c.sectionEvidence.length > 0)
          .flatMap(c => c.sectionEvidence)
          .slice(0, 3);

        const hasSectionEvidence = sectionEvidence.length > 0;

        // Render section evidence expandable
        let sectionEvidenceHtml = '';
        if (hasSectionEvidence) {
          const items = sectionEvidence.map(ev => {
            const targetUrl = `https://youtube.com/watch?v=${entry.targetVideo?.youtubeId || entry.targetId}&t=${ev.targetSegStart}s`;
            const sourceTime = formatTimestamp(ev.sourceSegStart);
            const targetTime = formatTimestamp(ev.targetSegStart);
            const shared = ev.sharedConcepts?.join(', ') || '';

            return `
              <div class="section-evidence-item">
                <div class="connection-detail-line">
                  "${escapeHtml(ev.sourceSectionTitle || '')}" (${sourceTime}) → "${escapeHtml(ev.targetSectionTitle || '')}" (${targetTime})
                </div>
                ${shared ? `<div class="connection-detail-evidence">Shared: ${escapeHtml(shared)}</div>` : ''}
                <a href="${escapeHtml(targetUrl)}" class="connection-deep-link" target="_blank">
                  ▶ Watch at ${targetTime}
                </a>
              </div>
            `;
          }).join('');

          sectionEvidenceHtml = `
            <div class="section-evidence-details" hidden>
              ${items}
            </div>
          `;
        }
        
        html += `
          <div class="detail-connection-item${hasSectionEvidence ? ' detail-connection-item--expandable' : ''}"
               data-video-id="${escapeHtml(entry.targetId)}"
               data-evidence="${escapeHtml(evidence)}"
               data-connection-ids="${escapeHtml(entry.connections.map(c => c.connectionId).join(','))}">
            <div class="detail-connection-item-header">
              <a href="javascript:void(0)" class="detail-connection-title-link" data-navigate="true">📹 ${escapeHtml(entry.title)}</a>
              <span class="detail-connection-actions">
                <span class="confidence-badge ${badgeClass}">${confidence}%</span>
                ${hasSectionEvidence ? '<span class="section-evidence-badge" title="Has section evidence">●</span>' : ''}
              </span>
            </div>
            <div class="connection-chips">${chips}</div>
            ${sectionEvidenceHtml}
          </div>
        `;
      }

      // Render concept bridge card (aggregated)
      if (conceptBridges.length > 0) {
        // Fetch all target videos for bridges first
        const bridgeTargetVideos = await Promise.all(
          conceptBridges.map(conn => this.sidePanel.videoRepo.findById(conn.targetVideoId).catch(() => null))
        );

        const bridgeItems = conceptBridges.map((conn, i) => {
          const targetVideo = bridgeTargetVideos[i];
          const youtubeId = targetVideo?.youtubeId || conn.targetVideoId;
          const targetUrl = `https://youtube.com/watch?v=${youtubeId}&t=${conn.targetSegStart}s`;
          const sourceTime = formatTimestamp(conn.sourceSegStart);
          const targetTime = formatTimestamp(conn.targetSegStart);
          const rationale = conn.analysis?.reasoning || conn.metadata?.sharedConcepts?.join(', ') || '';
          const targetTitle = targetVideo ? targetVideo.title : '';

          return `
            <div class="connection-detail-block">
              <div class="connection-detail-line">
                "${escapeHtml(conn.sourceSectionTitle || '')}" (${sourceTime}) → "${escapeHtml(conn.targetSectionTitle || '')}" (${targetTime})
              </div>
              <div class="connection-detail-target">in "${escapeHtml(targetTitle)}"</div>
              <div class="connection-detail-evidence">
                ${escapeHtml(rationale)}
              </div>
              <a href="${escapeHtml(targetUrl)}" class="connection-deep-link" target="_blank">
                ▶ Watch at ${targetTime}
              </a>
            </div>
          `;
        }).join('');

        html += `
          <div class="detail-connection-item detail-connection-item--concept-bridge">
            <div class="detail-connection-item-header">
              <span class="detail-connection-title">🔗 Concept Bridges</span>
              <span class="confidence-badge confidence-bridge">${conceptBridges.length} found</span>
            </div>
            <div class="connection-chips">
              <span class="connection-chip connection-chip--bridge">Concept Bridge</span>
            </div>
            <div class="concept-bridge-details" hidden>
              ${bridgeItems}
            </div>
          </div>
        `;
      }
      
      html += '</div>';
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
      // Card click — expand section evidence or concept bridge details
      item.addEventListener('click', (e) => {
        // Don't handle if user clicked the title link (it has its own handler)
        if (e.target.closest('.detail-connection-title-link')) return;
        
        // Concept bridge card — toggle concept bridge details
        if (item.classList.contains('detail-connection-item--concept-bridge')) {
          const details = item.querySelector('.concept-bridge-details');
          if (details) {
            const isHidden = details.hidden;
            details.hidden = !isHidden;
            item.classList.toggle('detail-connection-item--expanded', isHidden);
          }
        } else {
          // Regular connection card — toggle section evidence
          const sectionDetails = item.querySelector('.section-evidence-details');
          if (sectionDetails) {
            const isHidden = sectionDetails.hidden;
            sectionDetails.hidden = !isHidden;
            item.classList.toggle('detail-connection-item--expanded', isHidden);
          }
        }
      });

      // Title link click — navigate to the connected video
      const titleLink = item.querySelector('.detail-connection-title-link');
      if (titleLink) {
        titleLink.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const videoId = item.dataset.videoId;
          if (videoId) {
            this.openVideoDetailView(videoId);
          }
        });
      }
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
