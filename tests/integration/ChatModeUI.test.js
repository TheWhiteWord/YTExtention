// ChatModeUI.test.js - Integration tests for Chat Mode UI enhancements
// Tests: Command Palette, Context Bar, Save Study Command

import { ChatUI } from '../../lib/ChatUI.js';

// Mock DOM
class MockElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.classes = new Set();
    this.style = { display: '' };
    this.children = [];
    this.dataset = {};
    this._innerHTML = '';
    this._textContent = '';
    this.eventListeners = {};
    this.value = '';
  }

  get classList() {
    return {
      add: (cls) => this.classes.add(cls),
      remove: (cls) => this.classes.delete(cls),
      contains: (cls) => this.classes.has(cls),
      toggle: (cls, force) => {
        if (force === undefined) {
          if (this.classes.has(cls)) this.classes.delete(cls);
          else this.classes.add(cls);
        } else if (force) this.classes.add(cls);
        else this.classes.delete(cls);
      }
    };
  }

  set className(val) {
    this.classes = new Set(val.split(' ').filter(c => c));
  }
  get className() {
    return Array.from(this.classes).join(' ');
  }

  get parentNode() { return this.parentElement; }

  get innerHTML() { return this._innerHTML; }
  set innerHTML(val) { this._innerHTML = val; }
  
  get textContent() { return this._textContent; }
  set textContent(val) { this._textContent = val; }

  appendChild(child) { 
    this.children.push(child); 
    if (child instanceof MockElement) child.parentElement = this;
  }
  
  insertBefore(newNode, referenceNode) {
    const idx = this.children.indexOf(referenceNode);
    if (idx > -1) {
      this.children.splice(idx, 0, newNode);
    } else {
      this.children.push(newNode);
    }
    if (newNode instanceof MockElement) newNode.parentElement = this;
  }
  
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx > -1) this.children.splice(idx, 1);
  }
  
  querySelector(selector) {
    if (selector.startsWith('.')) {
      const className = selector.substring(1);
      for (const child of this.children) {
        if (child.classes && child.classes.has(className)) return child;
      }
    }
    return new MockElement('div');
  }

  addEventListener(event, handler) {
    if (!this.eventListeners[event]) this.eventListeners[event] = [];
    this.eventListeners[event].push(handler);
  }
  
  dispatchEvent(event) {
    const handlers = this.eventListeners[event.type];
    if (handlers) handlers.forEach(h => h(event));
  }
  
  click() {
    this.dispatchEvent({ type: 'click', stopPropagation: () => {} });
  }
}

global.document = {
  createElement: (tag) => new MockElement(tag),
  getElementById: (id) => new MockElement('div'),
  body: {
    appendChild: () => {}
  }
};

global.getComputedStyle = () => ({ position: 'static' });

class ChatModeUITestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
  }

  async runAll() {
    console.log('\n🧪 ChatModeUI Integration Tests');
    console.log('=' .repeat(70));

    await this.testContextBar();
    await this.testCommandPalette();
    await this.testSaveStudyCommand();

    this.printSummary();
  }

  async testContextBar() {
    console.log('\n📝 Test: Context Bar Updates');
    try {
      const container = new MockElement('div');
      const chatUI = new ChatUI({ messagesContainer: container });
      
      const contextContainer = new MockElement('div');
      
      // 1. Empty context
      chatUI.renderContextChips(contextContainer, [], () => {});
      if (contextContainer.style.display !== 'none') {
        throw new Error('Context bar should be hidden when empty');
      }
      
      // 2. Add items
      const items = [
        { id: 'v1', title: 'Video 1', type: 'video' },
        { id: 's1', title: 'Study 1', type: 'study' }
      ];
      
      chatUI.renderContextChips(contextContainer, items, () => {});
      
      if (contextContainer.style.display === 'none') {
        throw new Error('Context bar should be visible with items');
      }
      
      if (contextContainer.children.length !== 2) {
        throw new Error(`Expected 2 chips, got ${contextContainer.children.length}`);
      }
      
      console.log('   ✓ Context bar updates correctly');
      this.pass('Context Bar Updates');
    } catch (e) {
      this.fail('Context Bar Updates', e);
    }
  }

  async testCommandPalette() {
    console.log('\n📝 Test: Command Palette (T065)');
    try {
      const container = new MockElement('div');
      const parent = new MockElement('div');
      const input = new MockElement('input');
      parent.appendChild(input);
      
      let commandCalled = null;
      const chatUI = new ChatUI({ 
        messagesContainer: container,
        inputElement: input,
        onCommand: (cmd) => { commandCalled = cmd; }
      });
      
      // 1. Simulate typing '/'
      input.value = '/';
      input.dispatchEvent({ type: 'input', target: input });
      
      const palette = parent.children.find(c => c.classes && c.classes.has('command-palette'));
      if (!palette) {
        throw new Error('Command palette not created');
      }
      
      if (!palette.classes.has('active')) {
        throw new Error('Command palette should be active after typing "/"');
      }
      
      // 2. Check commands rendered
      if (palette.children.length === 0) {
        throw new Error('Command items not rendered');
      }
      
      // 3. Simulate selection (click first item)
      const firstItem = palette.children[0];
      firstItem.click();
      
      // Check if palette hidden
      if (palette.classes.has('active')) {
        throw new Error('Command palette should hide after selection');
      }
      
      // Check if input updated or command called
      // The first command is usually /context which triggers onCommand immediately
      if (commandCalled !== '/context') {
        // If it wasn't /context, check input value
        // But in my implementation /context is first
        throw new Error(`Expected /context command to be called, got ${commandCalled}`);
      }
      
      console.log('   ✓ Command palette appears and handles selection');
      this.pass('Command Palette');
    } catch (e) {
      this.fail('Command Palette', e);
    }
  }

  async testSaveStudyCommand() {
    console.log('\n📝 Test: /save-study Command (T068)');
    try {
      // We can test that the command exists in the palette
      const container = new MockElement('div');
      const parent = new MockElement('div');
      const input = new MockElement('input');
      parent.appendChild(input);
      
      const chatUI = new ChatUI({ 
        messagesContainer: container,
        inputElement: input
      });
      
      // Trigger palette
      input.value = '/save';
      input.dispatchEvent({ type: 'input', target: input });
      
      const palette = parent.children.find(c => c.classes && c.classes.has('command-palette'));
      
      // Check if /save-study is in the list
      const saveItem = palette.children.find(c => c.innerHTML.includes('/save-study'));
      if (!saveItem) {
        throw new Error('/save-study command not found in palette');
      }
      
      console.log('   ✓ /save-study command available in palette');
      this.pass('Save Study Command');
    } catch (e) {
      this.fail('Save Study Command', e);
    }
  }

  pass(testName) {
    this.testResults.push({ name: testName, passed: true });
    this.passed++;
  }

  fail(testName, error) {
    console.log(`❌ FAILED: ${error}`);
    this.testResults.push({ name: testName, passed: false, error });
    this.failed++;
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 ChatModeUI Test Summary');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${this.passed + this.failed}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log('='.repeat(70) + '\n');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new ChatModeUITestSuite();
  suite.runAll().then(() => {
    process.exit(suite.failed > 0 ? 1 : 0);
  });
}
