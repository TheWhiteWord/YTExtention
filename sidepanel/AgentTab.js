import { ProgressTree } from '../lib/ProgressTree.js';
import { escapeHtml } from './utils.js';

export class AgentTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.progressTree = null;
    this.selectedContextItems = [];
    this.init();
  }

  init() {
    // Initialize ProgressTree
    const treeContainer = document.getElementById('agent-progress-tree');
    if (treeContainer) {
      this.progressTree = new ProgressTree(treeContainer);
    }

    // Initial render of context chips
    this.renderContextChips();
    this.setupContextModalListeners();

    // Event Listeners
    const executeBtn = document.getElementById('agent-execute-btn');
    const input = document.getElementById('agent-input');
    const historyBtn = document.getElementById('agent-history-btn');
    const helpBtn = document.getElementById('agent-help-btn');

    if (executeBtn && input) {
      executeBtn.addEventListener('click', () => this.handleAgentExecute());
      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') this.handleAgentExecute();
      });
    }

    if (historyBtn) {
      historyBtn.addEventListener('click', () => this.showAgentHistory());
    }

    if (helpBtn) {
      helpBtn.addEventListener('click', () => this.showAgentHelp());
    }
  }

  async handleAgentExecute() {
    // Guard: prevent double-click / double-submit while a pipeline is running
    if (this.isRunning) {
      console.log('[AgentTab] handleAgentExecute() blocked — already running');
      return;
    }
    console.log('[AgentTab] handleAgentExecute() invoked');

    const input = document.getElementById('agent-input');
    let command = input.value.trim();
    
    if (!command) return;
    
    // Validate command syntax
    if (!command.startsWith('/')) {
      this.sidePanel.showError('Command must start with / (e.g., /analyze)');
      return;
    }

    // Append depth from selector if not present in command
    const depthSelector = document.getElementById('agent-depth-selector');
    if (depthSelector && !command.includes('--depth=')) {
      const depth = depthSelector.value;
      // Only append if it's not standard (default) to keep command clean,
      // or if we want to enforce the selection.
      // Let's append if it's non-standard so the backend knows.
      if (depth && depth !== 'standard') {
        command += ` --depth=${depth}`;
      }
    }

    // Hide result, show progress
    const viewer = document.getElementById('agent-result-viewer');
    const tree = document.getElementById('agent-progress-tree');
    if (viewer) {
      viewer.classList.add('hidden');
      viewer.style.display = 'none';
    }
    if (tree) {
      tree.classList.remove('hidden');
      tree.style.display = 'block';
    }
    
    // Initialize progress tree with generic starting state
    if (this.progressTree) {
      this.progressTree.render([
        { id: 'init', label: 'Initializing...' }
      ]);
      this.progressTree.updateStage('init', 'processing');
    }
    
    // Save to history
    this.saveAgentCommand(command);

    this.isRunning = true;
    try {
      // Execute via PipelineOrchestrator (via background)
      const response = await this.sidePanel.sendMessage({
        kind: 'execute-agent-command',
        payload: { 
          command,
          context: {
            items: this.selectedContextItems
          }
        },
        source: 'sidepanel'
      });

      if (response.success) {
        // Check for immediate error in result
        if (response.result && (response.result.status === 'failed' || response.result.error)) {
          const errorMsg = response.result.error?.message || 'Agent execution failed';
          throw new Error(errorMsg);
        }

        // Progress updates will come via messages
        // Wait for completion message or handle final result if returned immediately
        if (response.result && response.result.status === 'completed') {
          this.displayAgentResult(response.result);
        }
      } else {
        // Handle both object and string error formats
        const errorMsg = typeof response.error === 'object' ? response.error?.message : response.error;
        throw new Error(errorMsg || 'Execution failed');
      }
    } catch (error) {
      console.error('Agent execution error:', error);
      if (this.progressTree) {
        this.progressTree.setFailed(error.message);
      }
    } finally {
      this.isRunning = false;
    }
  }

  handleAgentProgress(payload) {
    if (!this.progressTree) return;
    
    // Handle payload from AnalysisPipeline (new format)
    const stages = payload.allStages || payload.stages;
    const currentStage = payload.currentStage;
    
    // Initial render or re-render if stages structure changes
    // We check if the tree is empty or if the number of stages is different
    // Ideally we should check IDs but length is a good proxy for now
    if (stages && stages.length > 0) {
      if (this.progressTree.stages.size === 0 || this.progressTree.stages.size !== stages.length) {
        this.progressTree.render(stages);
      }
    }
    
    // Update specific stage
    if (currentStage) {
      this.progressTree.updateStage(currentStage.id, currentStage.status, currentStage.details);
    } else if (payload.stage) {
      // Fallback for legacy payload format
      this.progressTree.updateStage(payload.stage, payload.status, payload.details);
    }
    
    // Handle completion (if sent via progress, though usually via result)
    if (payload.status === 'complete' && payload.result) {
      this.progressTree.setComplete();
      setTimeout(() => {
        this.displayAgentResult(payload.result);
      }, 1000);
    }
    
    // Handle failure
    if (payload.status === 'error') {
      this.progressTree.setFailed(payload.details || 'Unknown error');
    }
  }

  saveAgentCommand(command) {
    const history = JSON.parse(localStorage.getItem('agent-command-history') || '[]');
    // Add to top, remove duplicates, limit to 10
    const newHistory = [
      { command, timestamp: Date.now() },
      ...history.filter(h => h.command !== command)
    ].slice(0, 10);
    
    localStorage.setItem('agent-command-history', JSON.stringify(newHistory));
  }

  showAgentHistory() {
    const history = JSON.parse(localStorage.getItem('agent-command-history') || '[]');
    // Simple dropdown implementation
    // In a real app, this would be a proper UI component
    if (history.length === 0) {
      this.sidePanel.showSuccess('No command history');
      return;
    }
    
    // For now, just populate the last command
    const last = history[0];
    const input = document.getElementById('agent-input');
    if (input && last) {
      input.value = last.command;
      this.sidePanel.showSuccess('Restored last command');
    }
  }

  showAgentHelp() {
    const helpText = `
      Available Commands:
      /analyze "topic" - Analyze a topic across videos
      /compare video1,video2 "topic" - Compare videos
      /gaps "domain" - Find missing knowledge
      
      Use the dropdown selector to choose analysis depth:
      - Quick: Summary-level only (Fast)
      - Standard: Section-level analysis (Balanced)
      - Deep: Chunk-level deep dive (Comprehensive)
    `;
    alert(helpText);
  }

  displayAgentResult(result) {
    if (this.progressTree) {
      this.progressTree.setComplete();
    }

    const viewer = document.getElementById('agent-result-viewer');
    const tree = document.getElementById('agent-progress-tree');
    
    if (!viewer) return;
    
    // Hide tree, show viewer
    if (tree) tree.classList.add('hidden');
    viewer.classList.remove('hidden');
    viewer.style.display = 'block';
    
    // Handle nested result structure from AnalysisPipeline
    // Structure: { type, status, result: { title, content, sources, metadata } }
    const data = result.result || result;
    
    // Extract stats
    const sourceCount = data.stats?.sources || data.sources?.length || 0;
    const duration = (data.stats?.duration || (data.metadata?.executionTime / 1000))?.toFixed(1) || 0;
    
    // Render result
    viewer.innerHTML = `
      <div class="result-header" style="margin-bottom: var(--yt-shelf-space-3);">
        <h3 style="margin: 0;">${escapeHtml(data.title || 'Analysis Result')}</h3>
        <div class="result-meta" style="font-size: var(--yt-shelf-font-size-xs); color: var(--yt-shelf-gray-600);">
          <span>${sourceCount} sources</span> • 
          <span>${duration}s</span>
        </div>
      </div>
      <div class="result-content markdown-body" style="font-size: var(--yt-shelf-font-size-sm); line-height: 1.6;">
        ${marked.parse(data.content || '')}
      </div>
      <div class="result-actions" style="margin-top: var(--yt-shelf-space-4); padding-top: var(--yt-shelf-space-3); border-top: 1px solid var(--yt-shelf-gray-100);">
        <button class="yt-shelf-btn yt-shelf-btn--primary" id="save-agent-result-btn">
          Save as Study
        </button>
        <button class="yt-shelf-btn yt-shelf-btn--secondary" id="agent-result-clear-btn">
          Clear
        </button>
      </div>
    `;
    
    const saveBtn = document.getElementById('save-agent-result-btn');
    if (saveBtn) {
      saveBtn.onclick = () => this.saveAgentResultAsStudy(data);
    }

    const clearBtn = document.getElementById('agent-result-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        const viewer = document.getElementById('agent-result-viewer');
        const tree = document.getElementById('agent-progress-tree');
        const input = document.getElementById('agent-input');
        
        if (viewer) {
          viewer.classList.add('hidden');
          viewer.style.display = 'none';
          viewer.innerHTML = '';
        }
        if (tree) {
          tree.classList.add('hidden');
          tree.style.display = 'none';
        }
        if (input) {
          input.value = '';
        }
      });
    }
  }

  async saveAgentResultAsStudy(result) {
    console.log('[AgentTab] saveAgentResultAsStudy() called — title:', result?.title);
    const saveBtn = document.getElementById('agent-save-result-btn') || document.getElementById('save-agent-result-btn');
    if (saveBtn) {
      saveBtn.textContent = 'Saving...';
      saveBtn.disabled = true;
    }

    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'save-study',
        payload: {
          title: result.title,
          content: result.content,
          category: result.category || null,
          type: 'agent_result',
          metadata: result.metadata || null,
          sourceVideoIds: result.sources || [],
          tags: result.tags || []
        }
      });
      
      if (response.success) {
        this.sidePanel.showSuccess('Study saved successfully!');
        if (saveBtn) {
          saveBtn.textContent = 'Study Saved';
          saveBtn.style.backgroundColor = '#10b981'; // Success green
          saveBtn.style.borderColor = '#10b981';
          saveBtn.style.color = '#ffffff';
          // Keep disabled to prevent duplicate saves
        }
      } else {
        this.sidePanel.showError('Failed to save study');
        if (saveBtn) {
          saveBtn.textContent = 'Save as Study';
          saveBtn.disabled = false;
        }
      }
    } catch (error) {
      this.sidePanel.showError('Failed to save study: ' + error.message);
      if (saveBtn) {
        saveBtn.textContent = 'Save as Study';
        saveBtn.disabled = false;
      }
    }
  }

  setupContextModalListeners() {
    const addBtn = document.getElementById('contextAddBtn');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (this.sidePanel.currentTab === 'agent') {
          // Get items from ChatTab's temp state (since ChatTab manages the modal)
          if (this.sidePanel.chatTab && this.sidePanel.chatTab.tempSelectedItems) {
             this.sidePanel.chatTab.tempSelectedItems.forEach(id => {
                const item = this.sidePanel.chatTab.tempItemData[id];
                if (item) {
                    this.handleAddContext({
                        id: item.videoEntryId,
                        title: item.title,
                        type: item.type || 'video',
                        summary: item.type === 'file' ? item.content : (item.aiInsights?.summary || ''),
                        channelTitle: item.channelTitle
                    });
                }
             });
             
             // Clear temp items in ChatTab to reset state
             this.sidePanel.chatTab.tempSelectedItems.clear();
             this.sidePanel.chatTab.tempItemData = {};
          }
          
          // Close modal
          const modal = document.getElementById('contextSelectorModal');
          if (modal) modal.classList.remove('active');
        }
      });
    }
  }

  handleAddManualContext() {
    // Reuse ChatTab's modal logic
    if (this.sidePanel.chatTab) {
      this.sidePanel.chatTab.handleAddManualContext();
    }
  }

  handleAddContext(item) {
    // Check if already added
    if (this.selectedContextItems.some(i => i.id === item.id)) {
      return;
    }

    this.selectedContextItems.push(item);
    this.renderContextChips();
  }

  handleRemoveContext(itemId) {
    this.selectedContextItems = this.selectedContextItems.filter(i => i.id !== itemId);
    this.renderContextChips();
  }

  handleClearContext() {
    this.selectedContextItems = [];
    this.renderContextChips();
  }

  _truncateText(text, maxLength) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength).trim() + '...';
  }

  renderContextChips() {
    const container = document.getElementById('agent-context-chips');
    if (!container) return;
    
    container.innerHTML = '';
    container.style.display = 'flex';
    
    const items = this.selectedContextItems;
    const hasItems = items && items.length > 0;
    
    if (hasItems) {
      items.forEach((item, index) => {
        const chip = document.createElement('div');
        chip.className = 'context-chip';
        chip.title = item.title;
        
        const icon = item.type === 'video' ? '📹' : '📄';
        const sourceNum = index + 1;
        
        chip.innerHTML = `
          <span class="context-chip-number">#${sourceNum}</span>
          <span class="context-chip-icon">${icon}</span>
          <span class="context-chip-label">${this._truncateText(item.title, 20)}</span>
          <span class="context-chip-remove" title="Remove context">×</span>
        `;
        
        chip.querySelector('.context-chip-remove').addEventListener('click', (e) => {
          e.stopPropagation();
          this.handleRemoveContext(item.id);
        });
        
        container.appendChild(chip);
      });
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'context-placeholder';
      placeholder.textContent = 'No context attached';
      placeholder.style.color = 'var(--yt-shelf-gray-500)';
      placeholder.style.fontSize = 'var(--yt-shelf-font-size-xs)';
      placeholder.style.fontStyle = 'italic';
      placeholder.style.marginRight = '8px';
      container.appendChild(placeholder);
    }

    const addBtn = document.createElement('button');
    addBtn.className = 'context-add-btn';
    addBtn.title = 'Add context manually';
    addBtn.innerHTML = '+';
    addBtn.addEventListener('click', () => {
      this.handleAddManualContext();
    });
    container.appendChild(addBtn);

    if (hasItems) {
      const clearBtn = document.createElement('button');
      clearBtn.className = 'context-clear-btn';
      clearBtn.textContent = 'Clear All';
      clearBtn.addEventListener('click', () => this.handleClearContext());
      container.appendChild(clearBtn);
    }
  }
}
