
import assert from 'assert';

// Mock DOM Environment
class MockClassList {
  constructor() {
    this.set = new Set();
  }
  add(className) { this.set.add(className); }
  remove(className) { this.set.delete(className); }
  contains(className) { return this.set.has(className); }
  has(className) { return this.set.has(className); } // Alias for Set compatibility in tests
}

class MockElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.classList = new MockClassList();
    this.children = [];
    this.attributes = new Map();
    this.eventListeners = new Map();
    this.style = {};
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
  }

  getAttribute(name) {
    return this.attributes.get(name);
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  addEventListener(event, handler) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event).push(handler);
  }

  removeEventListener(event, handler) {
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event);
      const index = listeners.indexOf(handler);
      if (index !== -1) {
        listeners.splice(index, 1);
      }
    }
  }

  dispatchEvent(event) {
    const listeners = this.eventListeners.get(event.type) || [];
    listeners.forEach(handler => handler(event));
  }

  appendChild(child) {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index !== -1) {
      this.children.splice(index, 1);
      child.parentNode = null;
    }
    return child;
  }

  querySelector(selector) {
    // Simple selector support for testing
    if (selector.startsWith('.')) {
      const className = selector.substring(1);
      return this.children.find(c => c.classList.has(className));
    }
    return null;
  }
}

// Mock document
const document = {
  elements: new Map(),
  
  getElementById(id) {
    return this.elements.get(id) || null;
  },
  
  createElement(tagName) {
    return new MockElement(tagName);
  },

  body: new MockElement('BODY'),

  // Helper to reset state
  reset() {
    this.elements.clear();
  }
};

// Mock localStorage
const localStorage = {
  store: new Map(),
  getItem(key) { return this.store.get(key) || null; },
  setItem(key, value) { this.store.set(key, value); },
  clear() { this.store.clear(); }
};

// Mock marked
const marked = {
  parse: (text) => `<p>${text}</p>`
};

// Mock ProgressTree
class MockProgressTree {
  constructor(container) {
    this.container = container;
    this.stages = [];
    this.status = 'idle';
  }
  
  render(stages) {
    this.stages = stages;
  }
  
  updateStage(id, status, details) {
    const stage = this.stages.find(s => s.id === id);
    if (stage) {
      stage.status = status;
      stage.details = details;
    }
  }
  
  setComplete() {
    this.status = 'complete';
  }
  
  setFailed(error) {
    this.status = 'error';
    this.error = error;
  }
}

// TestAgentUI Class (Logic from sidepanel.js)
class TestAgentUI {
  constructor() {
    this.progressTree = null;
    this.messagesSent = [];
  }

  // Mock sendMessage
  async sendMessage(message) {
    this.messagesSent.push(message);
    if (message.kind === 'execute-agent-command') {
      return { success: true, result: null }; // Async result via progress
    }
    if (message.kind === 'save-study') {
      return { success: true };
    }
    return { success: false };
  }

  // Mock UI helpers
  showError(msg) { console.log('Error:', msg); this.lastError = msg; }
  showSuccess(msg) { console.log('Success:', msg); this.lastSuccess = msg; }
  escapeHtml(text) { return text; }

  // --- Copied Logic Start ---

  initAgentUI() {
    // Initialize ProgressTree
    const treeContainer = document.getElementById('agent-progress-tree');
    if (treeContainer) {
      this.progressTree = new MockProgressTree(treeContainer);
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
      this.showError('Command must start with / (e.g., /analyze)');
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
      const response = await this.sendMessage({
        kind: 'execute-agent-command',
        payload: { command },
        source: 'sidepanel'
      });

      if (response.success) {
        // Progress updates will come via messages
        // Wait for completion message or handle final result if returned immediately
        if (response.result) {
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
      // setTimeout(() => { // Skip timeout for test
        this.displayAgentResult(payload.result);
      // }, 1000);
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
      this.showSuccess('No command history');
      return;
    }
    
    // For now, just populate the last command
    const last = history[0];
    const input = document.getElementById('agent-input');
    if (input && last) {
      input.value = last.command;
      this.showSuccess('Restored last command');
    }
  }

  showAgentHelp() {
    // Mock alert
    this.lastAlert = 'Help Text';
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
      <div class="result-header">
        <h3>${this.escapeHtml(result.title || 'Analysis Result')}</h3>
      </div>
      <div class="result-content">
        ${marked.parse(result.content || '')}
      </div>
      <div class="result-actions">
        <button id="save-agent-result-btn">Save as Study</button>
      </div>
    `;
    
    const saveBtn = document.getElementById('save-agent-result-btn'); // Mock getElementById should find this if appended
    // Note: MockElement.innerHTML setter doesn't parse HTML into children in this simple mock.
    // So we can't find saveBtn via getElementById unless we manually create it.
    // For testing display logic, checking innerHTML is enough.
    
    // Manually simulate button for testing save
    if (result.simulateSaveClick) {
        this.saveAgentResultAsStudy(result);
    }
  }

  async saveAgentResultAsStudy(result) {
    try {
      const response = await this.sendMessage({
        kind: 'save-study',
        payload: {
          title: result.title,
          content: result.content,
          type: 'agent_result',
          metadata: result.metadata
        }
      });
      
      if (response.success) {
        this.showSuccess('Study saved successfully!');
      } else {
        this.showError('Failed to save study');
      }
    } catch (error) {
      this.showError('Failed to save study: ' + error.message);
    }
  }
  // --- Copied Logic End ---
}

// Test Suite
async function runTests() {
  console.log('🧪 Starting Agent Mode UI Integration Tests...');
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✅ ${name}`);
      passed++;
    } catch (error) {
      console.error(`❌ ${name}`);
      console.error(error);
      failed++;
    }
  }

  // Setup
  document.reset();
  localStorage.clear();

  // Create UI elements
  const input = document.createElement('input');
  input.id = 'agent-input';
  document.elements.set('agent-input', input);

  const executeBtn = document.createElement('button');
  executeBtn.id = 'agent-execute-btn';
  document.elements.set('agent-execute-btn', executeBtn);

  const historyBtn = document.createElement('button');
  historyBtn.id = 'agent-history-btn';
  document.elements.set('agent-history-btn', historyBtn);

  const treeContainer = document.createElement('div');
  treeContainer.id = 'agent-progress-tree';
  document.elements.set('agent-progress-tree', treeContainer);

  const resultViewer = document.createElement('div');
  resultViewer.id = 'agent-result-viewer';
  document.elements.set('agent-result-viewer', resultViewer);

  const ui = new TestAgentUI();
  ui.initAgentUI();

  // Test 1: Command Validation
  await test('Command Validation', async () => {
    input.value = 'invalid command';
    await ui.handleAgentExecute();
    assert.strictEqual(ui.lastError, 'Command must start with / (e.g., /analyze)');
    assert.strictEqual(ui.messagesSent.length, 0);
  });

  // Test 2: Successful Execution & History
  await test('Successful Execution & History', async () => {
    input.value = '/analyze test';
    await ui.handleAgentExecute();
    
    // Check message sent
    assert.strictEqual(ui.messagesSent.length, 1);
    assert.strictEqual(ui.messagesSent[0].kind, 'execute-agent-command');
    assert.strictEqual(ui.messagesSent[0].payload.command, '/analyze test');
    
    // Check history
    const history = JSON.parse(localStorage.getItem('agent-command-history'));
    assert.strictEqual(history.length, 1);
    assert.strictEqual(history[0].command, '/analyze test');
    
    // Check UI state
    assert.ok(treeContainer.classList.has('hidden') === false); // Tree visible
    assert.ok(resultViewer.classList.has('hidden') === true); // Viewer hidden
  });

  // Test 3: Progress Updates
  await test('Progress Updates', () => {
    ui.handleAgentProgress({
      stages: [{ id: 'step1', label: 'Step 1' }]
    });
    assert.strictEqual(ui.progressTree.stages.length, 1);
    
    ui.handleAgentProgress({
      stage: 'step1',
      status: 'processing'
    });
    assert.strictEqual(ui.progressTree.stages[0].status, 'processing');
  });

  // Test 4: Result Display
  await test('Result Display', () => {
    const result = {
      title: 'Analysis Result',
      content: '# Header\nContent',
      metadata: {}
    };
    
    ui.handleAgentProgress({
      status: 'complete',
      result: result
    });
    
    // Check UI switch
    assert.ok(treeContainer.classList.has('hidden') === true); // Tree hidden
    assert.ok(resultViewer.classList.has('hidden') === false); // Viewer visible
    
    // Check content rendering
    assert.ok(resultViewer.innerHTML.includes('Analysis Result'));
    assert.ok(resultViewer.innerHTML.includes('<p># Header\nContent</p>'));
  });

  // Test 5: History Restoration
  await test('History Restoration', () => {
    input.value = '';
    ui.showAgentHistory();
    assert.strictEqual(input.value, '/analyze test');
    assert.strictEqual(ui.lastSuccess, 'Restored last command');
  });

  console.log(`\nTest Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests();
