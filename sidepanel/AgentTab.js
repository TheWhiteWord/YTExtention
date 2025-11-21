import { ProgressTree } from '../lib/ProgressTree.js';

export class AgentTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.progressTree = null;
    this.init();
  }

  init() {
    // Initialize ProgressTree
    const treeContainer = document.getElementById('agent-progress-tree');
    if (treeContainer) {
      this.progressTree = new ProgressTree(treeContainer);
    }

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
    const input = document.getElementById('agent-input');
    const command = input.value.trim();
    
    if (!command) return;
    
    // Validate command syntax
    if (!command.startsWith('/')) {
      this.sidePanel.showError('Command must start with / (e.g., /analyze)');
      return;
    }

    // Hide result, show progress
    const viewer = document.getElementById('agent-result-viewer');
    const tree = document.getElementById('agent-progress-tree');
    if (viewer) viewer.classList.add('hidden');
    if (tree) tree.classList.remove('hidden');
    
    // Initialize progress tree with generic starting state
    if (this.progressTree) {
      this.progressTree.render([
        { id: 'init', label: 'Initializing...' }
      ]);
      this.progressTree.updateStage('init', 'processing');
    }
    
    // Save to history
    this.saveAgentCommand(command);

    try {
      // Execute via PipelineOrchestrator (via background)
      const response = await this.sidePanel.sendMessage({
        kind: 'execute-agent-command',
        payload: { command },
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
        throw new Error(response.error?.message || 'Execution failed');
      }
    } catch (error) {
      console.error('Agent execution error:', error);
      if (this.progressTree) {
        this.progressTree.setFailed(error.message);
      }
    }
  }

  handleAgentProgress(payload) {
    if (!this.progressTree) return;
    
    const { stage, status, details, progress, stages } = payload;
    
    // If stages definition provided, re-render tree
    if (stages) {
      this.progressTree.render(stages);
    }
    
    // Update specific stage
    if (stage) {
      this.progressTree.updateStage(stage, status, details);
    }
    
    // Handle completion
    if (status === 'complete' && payload.result) {
      this.progressTree.setComplete();
      setTimeout(() => {
        this.displayAgentResult(payload.result);
      }, 1000);
    }
    
    // Handle failure
    if (status === 'error') {
      this.progressTree.setFailed(details || 'Unknown error');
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
      /analyze "topic" [depth] - Analyze a topic across videos
      /compare video1,video2 "topic" - Compare videos
      /timeline "topic" - Generate a learning path
      /gaps "domain" - Find missing knowledge
      
      Depths: --quick, --standard, --deep
    `;
    alert(helpText);
  }

  displayAgentResult(result) {
    const viewer = document.getElementById('agent-result-viewer');
    const tree = document.getElementById('agent-progress-tree');
    
    if (!viewer) return;
    
    // Hide tree, show viewer
    if (tree) tree.classList.add('hidden');
    viewer.classList.remove('hidden');
    viewer.style.display = 'block';
    
    // Render result
    viewer.innerHTML = `
      <div class="result-header" style="margin-bottom: var(--yt-shelf-space-3);">
        <h3 style="margin: 0;">${this.sidePanel.escapeHtml(result.title || 'Analysis Result')}</h3>
        <div class="result-meta" style="font-size: var(--yt-shelf-font-size-xs); color: var(--yt-shelf-gray-600);">
          <span>${result.stats?.sources || 0} sources</span> • 
          <span>${result.stats?.duration || 0}s</span>
        </div>
      </div>
      <div class="result-content markdown-body" style="font-size: var(--yt-shelf-font-size-sm); line-height: 1.6;">
        ${marked.parse(result.content || '')}
      </div>
      <div class="result-actions" style="margin-top: var(--yt-shelf-space-4); padding-top: var(--yt-shelf-space-3); border-top: 1px solid var(--yt-shelf-gray-100);">
        <button class="yt-shelf-btn yt-shelf-btn--primary" id="save-agent-result-btn">
          Save as Study
        </button>
        <button class="yt-shelf-btn yt-shelf-btn--secondary" onclick="document.getElementById('agent-result-viewer').classList.add('hidden'); document.getElementById('agent-progress-tree').classList.remove('hidden');">
          Back
        </button>
      </div>
    `;
    
    const saveBtn = document.getElementById('save-agent-result-btn');
    if (saveBtn) {
      saveBtn.onclick = () => this.saveAgentResultAsStudy(result);
    }
  }

  async saveAgentResultAsStudy(result) {
    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'save-study',
        payload: {
          title: result.title,
          content: result.content,
          type: 'agent_result',
          metadata: result.metadata
        }
      });
      
      if (response.success) {
        this.sidePanel.showSuccess('Study saved successfully!');
      } else {
        this.sidePanel.showError('Failed to save study');
      }
    } catch (error) {
      this.sidePanel.showError('Failed to save study: ' + error.message);
    }
  }
}
