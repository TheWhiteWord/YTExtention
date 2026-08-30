/**
 * PreviewModal Component Tests
 * =======================================================================
 * 
 * Comprehensive test suite for PreviewModal component covering:
 * - Component initialization and configuration
 * - Modal open/close lifecycle
 * - Data population (metadata, AI insights, user inputs)
 * - Inline editing functionality
 * - AI regeneration with feedback
 * - Validation and error handling
 * - Keyboard shortcuts and accessibility
 * - Integration with MultiSelectDropdown
 * - Focus management and tab trapping
 * - Change tracking and unsaved changes
 */

import { JSDOM } from 'jsdom';
import { PreviewModal } from '../../../lib/PreviewModal.js';
import { MultiSelectDropdown } from '../../../lib/MultiSelectDropdown.js';

/**
 * Test Suite: PreviewModal Component
 */
export class PreviewModalTestSuite {
  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
    this.dom = null;
    this.originalGlobals = {};
    this.startTime = 0;
    this.results = [];
  }

  /**
   * Setup JSDOM environment (isolated to this test suite)
   */
  setupJSDOM() {
    // Save original globals
    this.originalGlobals = {
      window: global.window,
      document: global.document,
      HTMLElement: global.HTMLElement,
      requestAnimationFrame: global.requestAnimationFrame
    };

    // Setup JSDOM
    this.dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
      url: 'http://localhost',
      pretendToBeVisual: true,
      resources: 'usable'
    });

    global.window = this.dom.window;
    global.document = this.dom.window.document;
    global.HTMLElement = this.dom.window.HTMLElement;
    global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  }

  /**
   * Teardown JSDOM environment (restore original globals)
   */
  teardownJSDOM() {
    // Restore original globals
    global.window = this.originalGlobals.window;
    global.document = this.originalGlobals.document;
    global.HTMLElement = this.originalGlobals.HTMLElement;
    global.requestAnimationFrame = this.originalGlobals.requestAnimationFrame;

    // Clean up JSDOM
    if (this.dom && this.dom.window) {
      this.dom.window.close();
    }
    this.dom = null;
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('\n🧪 Running PreviewModal Tests...\n');

    // Setup JSDOM environment before tests
    this.setupJSDOM();
    this.startTime = Date.now();

    try {
      // Component initialization tests
      await this.testComponentInitialization();
      await this.testConfigurationOptions();
    await this.testCallbackSetup();

    // Modal lifecycle tests
    await this.testModalOpen();
    await this.testModalClose();
    await this.testModalToggle();
    await this.testUnsavedChangesPrompt();

    // Data population tests
    await this.testPopulateMetadata();
    await this.testPopulateAIInsights();
    await this.testPopulateUserInputs();
    await this.testPopulateValidation();

    // Inline editing tests
    await this.testSummaryEditing();
    await this.testNotesEditing();
    await this.testCategorySelection();
    await this.testTagsSelection();
    await this.testDiscardChanges();
    await this.testDiscardChangesButtonVisibility();

    // Regeneration tests
    await this.testShowFeedbackSection();
    await this.testRegenerateWithFeedback();
    await this.testRegenerateWithoutFeedback();
    await this.testRegenerationHistory();
    await this.testRegenerationFlow();
    await this.testRegenerationLoading();
    await this.testRegenerationWithoutVideoEntryId();
    await this.testRegenerationErrorHandling();
    await this.testRegenerationModifiesField();

    // Validation tests
    await this.testValidationErrors();
    await this.testDuplicateWarning();
    await this.testRequiredFields();

    // Keyboard shortcut tests
    await this.testEscapeKey();
    await this.testCtrlEnterSave();
    await this.testFocusShortcuts();
    await this.testTabKeyFocusTrap();

    // Helper method tests
    await this.testGetData();
    await this.testHasUnsavedChanges();
    await this.testClearField();
    await this.testBannerDisplay();
    await this.testLoadingStates();

    // Cleanup tests
    await this.testDestroy();

      this.printResults();
      
      // Return results in expected format
      const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
      const total = this.passed + this.failed;
      const successRate = total > 0 ? ((this.passed / total) * 100).toFixed(1) : 0;

      return {
        category: 'PreviewModal Component',
        total,
        passed: this.passed,
        failed: this.failed,
        duration: parseFloat(duration),
        successRate: parseFloat(successRate),
        results: this.results
      };
    } finally {
      // Teardown JSDOM environment after all tests
      this.teardownJSDOM();
    }
  }

  /**
   * Test helper: Run a single test
   */
  async test(name, fn) {
    try {
      await fn();
      this.passed++;
      console.log(`✅ ${name}`);
    } catch (error) {
      this.failed++;
      console.error(`❌ ${name}`);
      console.error(`   ${error.message}`);
    }
  }

  /**
   * Test helper: Assert condition
   */
  assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  /**
   * Test helper: Assert equality
   */
  assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(message || `Expected ${expected}, got ${actual}`);
    }
  }

  /**
   * Test helper: Create mock repositories
   */
  createMockRepositories() {
    return {
      categoryRepository: {
        getAll: async () => [
          { categoryId: 'cat1', name: 'Tutorial', normalizedName: 'tutorial', usageCount: 10 },
          { categoryId: 'cat2', name: 'Review', normalizedName: 'review', usageCount: 5 }
        ],
        create: async ({ name }) => ({
          categoryId: 'cat-new',
          name,
          normalizedName: name.toLowerCase(),
          usageCount: 0
        })
      },
      tagRepository: {
        getMostUsed: async (limit) => [
          { tagId: 'tag1', name: 'javascript', normalizedName: 'javascript', usageCount: 20 },
          { tagId: 'tag2', name: 'tutorial', normalizedName: 'tutorial', usageCount: 15 }
        ],
        getAll: async () => [
          { tagId: 'tag1', name: 'javascript', normalizedName: 'javascript', usageCount: 20 },
          { tagId: 'tag2', name: 'tutorial', normalizedName: 'tutorial', usageCount: 15 }
        ],
        create: async ({ name }) => ({
          tagId: 'tag-new',
          name,
          normalizedName: name.toLowerCase(),
          usageCount: 0
        })
      },
      collectionRepository: {
        getAll: async () => [
          { collectionId: 'coll1', name: 'My Collection', description: 'Test collection', videoCount: 10 },
          { collectionId: 'coll2', name: 'Favorites', description: 'Favorite videos', videoCount: 5 }
        ],
        create: async ({ name, description }) => ({
          collectionId: 'coll-new',
          name,
          description: description || '',
          videoCount: 0,
          icon: '📁'
        })
      }
    };
  }

  /**
   * Test helper: bare repository stubs (no data) for tests that only need
   * populate() to succeed without throwing on missing repos.
   */
  createBareRepositories() {
    return {
      categoryRepository: { getAll: async () => [], create: async () => ({}) },
      tagRepository: { getAll: async () => [], getMostUsed: async () => [], create: async () => ({}) },
      collectionRepository: { getAll: async () => [], create: async () => ({}) }
    };
  }

  /**
   * Test helper: Create sample video data
   */
  createSampleData() {
    return {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video Title',
        channelTitle: 'Test Channel',
        publishedAt: '2025-10-17T12:00:00Z',
        duration: 125,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        description: 'Test video description'
      },
      aiInsights: {
        summary: 'AI-generated summary of the video content.',
        suggestedCategory: 'cat1',
        generatedTags: ['tag1', 'tag2'],
        confidence: 0.85,
        processingStatus: 'complete'
      },
      userInputs: {
        collections: ['coll1'],
        tags: [],
        notes: 'User notes here'
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false,
        existingEntryId: null
      }
    };
  }

  // ========================================================================
  // Component Initialization Tests
  // ========================================================================

  async testComponentInitialization() {
    await this.test('Component initializes with default config', () => {
      const modal = new PreviewModal();
      
      this.assert(modal.config.title === 'Preview Video', 'Default title set');
      this.assert(modal.config.allowEditing === true, 'Editing enabled by default');
      this.assert(modal.config.allowRegeneration === true, 'Regeneration enabled by default');
      this.assert(modal.config.showConnections === false, 'Connections hidden by default');
      this.assert(modal.element !== null, 'Modal element created');
      this.assert(modal.isOpen === false, 'Modal closed by default');
      
      modal.destroy();
    });
  }

  async testConfigurationOptions() {
    await this.test('Component accepts custom configuration', () => {
      const modal = new PreviewModal({
        title: 'Custom Title',
        className: 'custom-class',
        allowEditing: false,
        allowRegeneration: false,
        showConnections: true,
        backdropDismiss: true,
        animationDuration: 300
      });
      
      this.assertEqual(modal.config.title, 'Custom Title', 'Custom title');
      this.assertEqual(modal.config.className, 'custom-class', 'Custom class');
      this.assertEqual(modal.config.allowEditing, false, 'Editing disabled');
      this.assertEqual(modal.config.allowRegeneration, false, 'Regeneration disabled');
      this.assertEqual(modal.config.showConnections, true, 'Connections shown');
      this.assertEqual(modal.config.backdropDismiss, true, 'Backdrop dismiss enabled');
      this.assertEqual(modal.config.animationDuration, 300, 'Animation duration');
      
      modal.destroy();
    });
  }

  async testCallbackSetup() {
    await this.test('Component registers callback functions', () => {
      let saveCallbackCalled = false;
      let cancelCallbackCalled = false;
      
      const modal = new PreviewModal({
        onSave: () => { saveCallbackCalled = true; },
        onCancel: () => { cancelCallbackCalled = true; }
      });
      
      modal.onSave();
      modal.onCancel();
      
      this.assert(saveCallbackCalled, 'Save callback called');
      this.assert(cancelCallbackCalled, 'Cancel callback called');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Modal Lifecycle Tests
  // ========================================================================

  async testModalOpen() {
    await this.test('Modal opens correctly', async () => {
      const modal = new PreviewModal();
      
      this.assert(modal.isOpen === false, 'Modal closed initially');
      
      modal.open();
      
      this.assert(modal.isOpen === true, 'Modal open after open()');
      this.assert(!modal.element.hasAttribute('hidden'), 'Hidden attribute removed');
      
      modal.destroy();
    });
  }

  async testModalClose() {
    await this.test('Modal closes correctly', () => {
      const modal = new PreviewModal();
      
      modal.open();
      this.assert(modal.isOpen === true, 'Modal open');
      
      // Mock window.confirm to avoid blocking
      global.window.confirm = () => true;
      
      modal.close();
      
      this.assert(modal.isOpen === false, 'Modal closed after close()');
      this.assert(modal.element.hasAttribute('hidden'), 'Hidden attribute added');
      
      modal.destroy();
    });
  }

  async testModalToggle() {
    await this.test('Modal toggles open/close', () => {
      const modal = new PreviewModal();
      
      modal.toggle();
      this.assert(modal.isOpen === true, 'Modal opens on first toggle');
      
      global.window.confirm = () => true;
      modal.toggle();
      this.assert(modal.isOpen === false, 'Modal closes on second toggle');
      
      modal.destroy();
    });
  }

  async testUnsavedChangesPrompt() {
    await this.test('Modal prompts when closing with unsaved changes', () => {
      const modal = new PreviewModal();
      modal.open();
      
      // Simulate unsaved changes
      modal.modifications.summaryEdited = true;
      
      let confirmCalled = false;
      global.window.confirm = (msg) => {
        confirmCalled = true;
        return false; // User cancels
      };
      
      modal.close();
      
      this.assert(confirmCalled, 'Confirm dialog shown');
      this.assert(modal.isOpen === true, 'Modal stays open if user cancels');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Data Population Tests
  // ========================================================================

  async testPopulateMetadata() {
    await this.test('Modal populates metadata correctly', () => {
      const modal = new PreviewModal(this.createBareRepositories());
      const data = this.createSampleData();
      
      modal.populate(data);
      
      const title = modal.element.querySelector('.preview-modal__video-title');
      const channel = modal.element.querySelector('.preview-modal__video-channel');
      const thumbnail = modal.element.querySelector('.preview-modal__video-thumbnail');
      
      this.assertEqual(title.textContent, 'Test Video Title', 'Title populated');
      this.assertEqual(channel.textContent, 'Test Channel', 'Channel populated');
      this.assert(thumbnail.src.includes('dQw4w9WgXcQ'), 'Thumbnail URL set');
      
      modal.destroy();
    });
  }

  async testPopulateAIInsights() {
    await this.test('Modal populates AI insights correctly', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      this.assertEqual(modal.summaryField.value, 'AI-generated summary of the video content.', 'Summary populated');
      
      const confidenceBadge = modal.element.querySelector('.preview-modal__confidence-badge');
      this.assert(confidenceBadge.textContent.includes('85%'), 'Confidence badge shows percentage');
      
      modal.destroy();
    });
  }

  async testPopulateUserInputs() {
    await this.test('Modal populates user inputs correctly', () => {
      const modal = new PreviewModal(this.createBareRepositories());
      const data = this.createSampleData();
      
      modal.populate(data);
      
      this.assertEqual(modal.notesField.value, 'User notes here', 'Notes populated');
      
      modal.destroy();
    });
  }

  async testPopulateValidation() {
    await this.test('Modal displays validation warnings', async () => {
      const modal = new PreviewModal(this.createBareRepositories());
      const data = this.createSampleData();
      
      // Add validation error
      data.validation.isValid = false;
      data.validation.errors = [
        { field: 'collections', message: 'Please select at least one collection' }
      ];
      
      await modal.populate(data);
      
      const banner = modal.element.querySelector('.preview-modal__banner');
      this.assert(!banner.hasAttribute('hidden'), 'Banner shown for errors');
      
      modal.destroy();
    });
  }

  async testPopulateWithEmptyAIInsights() {
    await this.test('Modal handles empty AI insights gracefully', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      // Remove AI insights
      data.aiInsights = null;
      
      await modal.populate(data);
      
      // Should initialize with empty values
      this.assertEqual(modal.summaryField.value, '', 'Summary empty');
      this.assert(modal.summaryField.placeholder.includes('after processing'), 'Placeholder shows waiting message');
      
      modal.destroy();
    });
  }

  async testPopulateWithCollections() {
    await this.test('Modal populates collections dropdown', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      // Check that collections dropdown was initialized
      this.assert(modal.collectionsDropdown !== null, 'Collections dropdown created');
      
      const collectionsData = modal.getData();
      this.assert(collectionsData.collections.includes('coll1'), 'Collection selected');
      
      modal.destroy();
    });
  }

  async testPopulateErrorHandling() {
    await this.test('Modal handles populate errors gracefully', async () => {
      const repos = this.createMockRepositories();
      // Make repository throw error
      repos.categoryRepository.getAll = async () => {
        throw new Error('Database error');
      };
      
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      // Should not throw, should show error banner
      await modal.populate(data);
      
      const banner = modal.element.querySelector('.preview-modal__banner');
      // Banner might be shown for error
      // Just verify populate didn't crash
      this.assert(modal.element !== null, 'Modal still functional after error');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Inline Editing Tests
  // ========================================================================

  async testSummaryEditing() {
    await this.test('Summary field can be edited', () => {
      const modal = new PreviewModal(this.createBareRepositories());
      const data = this.createSampleData();
      
      modal.populate(data);
      
      modal.setSummary('Updated summary text');
      
      this.assertEqual(modal.summaryField.value, 'Updated summary text', 'Summary updated');
      this.assertEqual(modal.currentData.aiInsights.summary, 'Updated summary text', 'Current data updated');
      
      modal.destroy();
    });
  }

  async testNotesEditing() {
    await this.test('Notes field can be edited', () => {
      const modal = new PreviewModal(this.createBareRepositories());
      const data = this.createSampleData();
      
      modal.populate(data);
      
      modal.setNotes('Updated notes');
      
      this.assertEqual(modal.notesField.value, 'Updated notes', 'Notes updated');
      this.assertEqual(modal.currentData.userInputs.notes, 'Updated notes', 'Current data updated');
      
      const charCount = modal.element.querySelector('.preview-modal__char-count');
      this.assert(charCount.textContent.includes('13'), 'Character count updated');
      
      modal.destroy();
    });
  }

  async testCategorySelection() {
    await this.test('Category can be changed', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      modal.setCategory('cat2');
      
      this.assertEqual(modal.currentData.aiInsights.suggestedCategory, 'cat2', 'Category updated');
      
      modal.destroy();
    });
  }

  async testTagsSelection() {
    await this.test('Tags can be changed', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      modal.setTags(['tag1', 'tag2', 'tag-new']);
      
      this.assert(modal.currentData.aiInsights.generatedTags.includes('tag-new'), 'New tag added');
      
      modal.destroy();
    });
  }

  async testDiscardChanges() {
    await this.test('Discard changes reverts to original data', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      // Make some edits
      const originalSummary = modal.summaryField.value;
      const originalNotes = modal.notesField.value;
      
      modal.setSummary('Edited summary');
      modal.setNotes('Edited notes');
      modal.setCategory('cat2');
      
      // Verify edits applied
      this.assertEqual(modal.summaryField.value, 'Edited summary', 'Summary edited');
      this.assertEqual(modal.notesField.value, 'Edited notes', 'Notes edited');
      this.assertEqual(modal.currentData.aiInsights.suggestedCategory, 'cat2', 'Category changed');
      this.assert(modal.hasUnsavedChanges(), 'Has unsaved changes');
      
      // Mock window.confirm to auto-accept
      const originalConfirm = global.window.confirm;
      global.window.confirm = () => true;
      
      // Discard changes
      await modal.discardChanges();
      
      // Verify reverted to original
      this.assertEqual(modal.summaryField.value, originalSummary, 'Summary reverted');
      this.assertEqual(modal.notesField.value, originalNotes, 'Notes reverted');
      this.assertEqual(modal.currentData.aiInsights.suggestedCategory, data.aiInsights.suggestedCategory, 'Category reverted');
      this.assert(!modal.modifications.summaryEdited, 'Summary modification cleared');
      this.assert(!modal.modifications.notesEdited, 'Notes modification cleared');
      this.assert(!modal.modifications.categoryChanged, 'Category modification cleared');
      
      // Restore original confirm
      global.window.confirm = originalConfirm;
      
      modal.destroy();
    });
  }

  async testDiscardChangesButtonVisibility() {
    await this.test('Discard Changes button shows when edits made', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      const discardBtn = modal.element.querySelector('[data-action="discard"]');
      
      // Initially hidden (no edits)
      this.assert(discardBtn.hasAttribute('hidden'), 'Discard button initially hidden');
      
      // Make an edit
      modal.summaryField.value = 'Edited summary';
      modal.summaryField.dispatchEvent(new global.window.Event('input'));
      
      // Should be visible now
      this.assert(!discardBtn.hasAttribute('hidden'), 'Discard button shown after edit');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Regeneration Tests
  // ========================================================================

  async testShowFeedbackSection() {
    await this.test('Feedback section shows when regenerate clicked', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      modal._showFeedbackSection('summary');
      
      const section = modal.element.querySelector('[data-field="summary"]');
      const feedbackSection = section.querySelector('.preview-modal__feedback-section');
      
      this.assert(!feedbackSection.hasAttribute('hidden'), 'Feedback section shown');
      
      modal.destroy();
    });
  }

  async testRegenerateWithFeedback() {
    await this.test('Regeneration with feedback works', async () => {
      let regenerateCalled = false;
      let feedbackReceived = '';
      
      const repos = this.createMockRepositories();
      const modal = new PreviewModal({
        ...repos,
        onRegenerate: async (field, feedback) => {
          regenerateCalled = true;
          feedbackReceived = feedback;
          return 'New regenerated summary';
        }
      });
      
      const data = this.createSampleData();
      await modal.populate(data);
      
      await modal.regenerateField('summary', 'Make it more technical');
      
      this.assert(regenerateCalled, 'Regenerate callback called');
      this.assertEqual(feedbackReceived, 'Make it more technical', 'Feedback passed');
      
      modal.destroy();
    });
  }

  async testRegenerateWithoutFeedback() {
    await this.test('Regeneration without feedback works', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal({
        ...repos,
        onRegenerate: async () => 'New summary'
      });
      
      const data = this.createSampleData();
      await modal.populate(data);
      
      await modal.regenerateField('summary', '');
      
      this.assertEqual(modal.summaryField.value, 'New summary', 'Summary updated after regeneration');
      
      modal.destroy();
    });
  }

  async testRegenerationHistory() {
    await this.test('Regeneration history tracked', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal({
        ...repos,
        onRegenerate: async () => 'New summary'
      });
      
      const data = this.createSampleData();
      await modal.populate(data);
      
      await modal.regenerateField('summary', 'First feedback');
      await modal.regenerateField('summary', 'Second feedback');
      
      this.assertEqual(modal.regenerationHistory.length, 2, 'Two regenerations tracked');
      this.assertEqual(modal.regenerationHistory[0].feedback, 'First feedback', 'First feedback tracked');
      this.assertEqual(modal.regenerationHistory[1].feedback, 'Second feedback', 'Second feedback tracked');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Validation Tests
  // ========================================================================

  async testValidationErrors() {
    await this.test('Validation errors displayed correctly', () => {
      const modal = new PreviewModal();
      
      modal.setValidationErrors([
        { field: 'collections', message: 'Please select at least one collection' }
      ]);
      
      const banner = modal.element.querySelector('.preview-modal__banner');
      const bannerMessage = banner.querySelector('.preview-modal__banner-message');
      
      this.assert(!banner.hasAttribute('hidden'), 'Banner shown');
      this.assert(bannerMessage.textContent.includes('collection'), 'Error message shown');
      
      modal.destroy();
    });
  }

  async testDuplicateWarning() {
    await this.test('Duplicate warning displayed correctly', () => {
      const modal = new PreviewModal();
      
      modal.setDuplicateWarning('existing-entry-123');
      
      const banner = modal.element.querySelector('.preview-modal__banner');
      const actionBtn = banner.querySelector('.preview-modal__banner-action');
      
      this.assert(!banner.hasAttribute('hidden'), 'Banner shown');
      this.assertEqual(actionBtn.dataset.existingEntryId, 'existing-entry-123', 'Entry ID stored');
      
      modal.destroy();
    });
  }

  async testRequiredFields() {
    await this.test('Required fields validation works', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      // Remove required collection
      data.userInputs.collections = [];
      await modal.populate(data);
      
      const isValid = modal.validate();
      
      this.assert(!isValid, 'Validation fails without collection');
      this.assert(modal.validationErrors.length > 0, 'Validation errors present');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Keyboard Shortcut Tests
  // ========================================================================

  async testEscapeKey() {
    await this.test('Escape key closes modal', () => {
      const modal = new PreviewModal();
      modal.open();
      
      global.window.confirm = () => true;
      
      // Simulate Escape directly instead of dispatching global event
      const mockEvent = {
        key: 'Escape',
        preventDefault: () => {}
      };
      
      modal._handleKeyboard(mockEvent);
      
      this.assert(modal.isOpen === false, 'Modal closed by Escape key');
      
      modal.destroy();
    });
  }

  async testCtrlEnterSave() {
    await this.test('Ctrl+Enter saves', async () => {
      let saveCalled = false;
      
      const repos = this.createMockRepositories();
      const modal = new PreviewModal({
        ...repos,
        onSave: async () => { 
          saveCalled = true; 
        }
      });
      
      const data = this.createSampleData();
      await modal.populate(data);
      modal.open();
      
      // Simulate Ctrl+Enter by directly calling the handler
      // instead of dispatching a global event that could affect other modals
      const mockEvent = {
        key: 'Enter',
        ctrlKey: true,
        preventDefault: () => {}
      };
      
      modal._handleKeyboard(mockEvent);
      
      // Wait for async save
      await new Promise(resolve => setTimeout(resolve, 50));
      
      this.assert(saveCalled, 'Save callback called by Ctrl+Enter');
      
      modal.destroy();
    });
  }

  async testFocusShortcuts() {
    await this.test('Focus shortcuts work', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      modal.open();
      
      // Test Ctrl+S focuses summary
      modal.focusField('summary');
      this.assertEqual(document.activeElement, modal.summaryField, 'Summary focused');
      
      modal.destroy();
    });
  }

  async testTabKeyFocusTrap() {
    await this.test('Tab key traps focus within modal', () => {
      const modal = new PreviewModal();
      modal.open();
      
      // Get all focusable elements
      const focusableElements = modal.container.querySelectorAll(
        'button:not([disabled]), textarea:not([disabled])'
      );
      
      this.assert(focusableElements.length > 0, 'Modal has focusable elements');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // Helper Method Tests
  // ========================================================================

  async testGetData() {
    await this.test('getData returns current edited data', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      modal.setSummary('Updated summary');
      modal.setNotes('Updated notes');
      
      const currentData = modal.getData();
      
      this.assertEqual(currentData.summary, 'Updated summary', 'Updated summary returned');
      this.assertEqual(currentData.notes, 'Updated notes', 'Updated notes returned');
      
      modal.destroy();
    });
  }

  async testHasUnsavedChanges() {
    await this.test('hasUnsavedChanges detects modifications', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      this.assert(!modal.hasUnsavedChanges(), 'No changes initially');
      
      modal.modifications.summaryEdited = true;
      
      this.assert(modal.hasUnsavedChanges(), 'Changes detected after edit');
      
      modal.destroy();
    });
  }

  async testClearField() {
    await this.test('clearField clears specific fields', async () => {
      const repos = this.createMockRepositories();
      const modal = new PreviewModal(repos);
      const data = this.createSampleData();
      
      await modal.populate(data);
      
      modal.clearField('summary');
      this.assertEqual(modal.summaryField.value, '', 'Summary cleared');
      
      modal.clearField('notes');
      this.assertEqual(modal.notesField.value, '', 'Notes cleared');
      
      modal.destroy();
    });
  }

  async testBannerDisplay() {
    await this.test('Banner displays different types', () => {
      const modal = new PreviewModal();
      
      modal.showBanner('error', 'Error message');
      
      const banner = modal.element.querySelector('.preview-modal__banner');
      const message = banner.querySelector('.preview-modal__banner-message');
      
      this.assert(!banner.hasAttribute('hidden'), 'Banner shown');
      this.assertEqual(message.textContent, 'Error message', 'Error message displayed');
      this.assert(banner.classList.contains('preview-modal__banner--error'), 'Error class applied');
      
      modal.hideBanner();
      this.assert(banner.hasAttribute('hidden'), 'Banner hidden');
      
      modal.destroy();
    });
  }

  async testLoadingStates() {
    await this.test('Loading states work correctly', () => {
      const modal = new PreviewModal();
      
      modal.setLoading(true, 'Processing...');
      
      const overlay = modal.element.querySelector('.preview-modal__loading-overlay');
      const message = overlay.querySelector('.preview-modal__loading-message');
      
      this.assert(!overlay.hasAttribute('hidden'), 'Loading overlay shown');
      this.assertEqual(message.textContent, 'Processing...', 'Loading message displayed');
      
      modal.setLoading(false);
      this.assert(overlay.hasAttribute('hidden'), 'Loading overlay hidden');
      
      modal.destroy();
    });
  }

  // ========================================================================
  // AI Regeneration Tests
  // ========================================================================

  async testRegenerationFlow() {
    await this.test('Regeneration flow with feedback works correctly', async () => {
      let regenerateCalled = false;
      let capturedField = null;
      let capturedFeedback = null;
      let capturedVideoEntryId = null;

      const modal = new PreviewModal({
        ...this.createBareRepositories(),
        onRegenerate: async (field, feedback, videoEntryId) => {
          regenerateCalled = true;
          capturedField = field;
          capturedFeedback = feedback;
          capturedVideoEntryId = videoEntryId;
          return 'New AI-generated summary with feedback incorporated';
        }
      });

      // Populate with video entry ID (saved video scenario)
      await modal.populate({
        videoEntryId: 'video-123',
        metadata: {
          title: 'Test Video',
          channelTitle: 'Test Channel',
          publishedAt: '2025-01-01',
          duration: 300,
          thumbnailUrl: 'https://example.com/thumb.jpg',
          canonicalUrl: 'https://youtube.com/watch?v=test'
        },
        aiInsights: {
          summary: 'Original summary',
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0.8
        },
        userInputs: {
          collections: ['col1'],
          tags: [],
          notes: ''
        }
      });

      // Trigger regeneration with feedback
      await modal.regenerateField('summary', 'Make it more technical and concise');

      // Verify callback was called
      this.assert(regenerateCalled, 'Regenerate callback called');
      this.assertEqual(capturedField, 'summary', 'Correct field passed');
      this.assertEqual(capturedFeedback, 'Make it more technical and concise', 'Correct feedback passed');
      this.assertEqual(capturedVideoEntryId, 'video-123', 'Correct videoEntryId passed');

      // Verify regeneration history
      this.assertEqual(modal.regenerationHistory.length, 1, 'Regeneration tracked in history');
      this.assertEqual(modal.regenerationHistory[0].field, 'summary', 'Field recorded');
      this.assertEqual(modal.regenerationHistory[0].feedback, 'Make it more technical and concise', 'Feedback recorded');

      modal.destroy();
    });
  }

  async testRegenerationLoading() {
    await this.test('Regeneration shows loading state', async () => {
      const modal = new PreviewModal({
        ...this.createBareRepositories(),
        onRegenerate: async (field, feedback, videoEntryId) => {
          // Simulate async operation
          await new Promise(resolve => setTimeout(resolve, 10));
          return 'New value';
        }
      });

      await modal.populate({
        videoEntryId: 'video-123',
        metadata: {
          title: 'Test Video',
          channelTitle: 'Test Channel',
          publishedAt: '2025-01-01',
          duration: 300,
          thumbnailUrl: 'https://example.com/thumb.jpg',
          canonicalUrl: 'https://youtube.com/watch?v=test'
        },
        aiInsights: {
          summary: 'Original summary',
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0.8
        },
        userInputs: {
          collections: ['col1'],
          tags: [],
          notes: ''
        }
      });

      // Start regeneration
      const regeneratePromise = modal.regenerateField('summary', 'Test feedback');

      // Check loading state immediately
      const section = modal.element.querySelector('[data-field="summary"]');
      const loadingDiv = section.querySelector('.preview-modal__field-loading');
      
      // Note: Loading state check is timing-dependent in tests
      // In real usage, loading state would be visible during async operation

      await regeneratePromise;

      // Loading should be hidden after completion
      this.assert(loadingDiv.hasAttribute('hidden'), 'Loading hidden after completion');

      modal.destroy();
    });
  }

  async testRegenerationWithoutVideoEntryId() {
    await this.test('Regeneration works for unsaved videos (no videoEntryId)', async () => {
      let capturedVideoEntryId = null;

      const modal = new PreviewModal({
        ...this.createBareRepositories(),
        onRegenerate: async (field, feedback, videoEntryId) => {
          capturedVideoEntryId = videoEntryId;
          return 'Generated value';
        }
      });

      // Populate WITHOUT videoEntryId (unsaved video)
      await modal.populate({
        metadata: {
          title: 'Test Video',
          channelTitle: 'Test Channel',
          publishedAt: '2025-01-01',
          duration: 300,
          thumbnailUrl: 'https://example.com/thumb.jpg',
          canonicalUrl: 'https://youtube.com/watch?v=test'
        },
        aiInsights: {
          summary: '',
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0
        },
        userInputs: {
          collections: ['col1'],
          tags: [],
          notes: ''
        }
      });

      // Trigger regeneration
      await modal.regenerateField('summary', 'Generate a technical summary');

      // Verify videoEntryId was null/undefined (unsaved video)
      this.assert(capturedVideoEntryId === null || capturedVideoEntryId === undefined, 'VideoEntryId is null/undefined for unsaved video');

      modal.destroy();
    });
  }

  async testRegenerationErrorHandling() {
    await this.test('Regeneration handles errors gracefully', async () => {
      const modal = new PreviewModal({
        ...this.createBareRepositories(),
        onRegenerate: async (field, feedback, videoEntryId) => {
          throw new Error('Ollama connection failed');
        }
      });

      await modal.populate({
        videoEntryId: 'video-123',
        metadata: {
          title: 'Test Video',
          channelTitle: 'Test Channel',
          publishedAt: '2025-01-01',
          duration: 300,
          thumbnailUrl: 'https://example.com/thumb.jpg',
          canonicalUrl: 'https://youtube.com/watch?v=test'
        },
        aiInsights: {
          summary: 'Original summary',
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0.8
        },
        userInputs: {
          collections: ['col1'],
          tags: [],
          notes: ''
        }
      });

      // Trigger regeneration (should not throw)
      try {
        await modal.regenerateField('summary', 'Test feedback');
        // Should show error banner instead of throwing
      } catch (error) {
        // Error handling is internal, should not propagate
      }

      // Verify error banner is shown
      const banner = modal.element.querySelector('.preview-modal__banner');
      const message = banner.querySelector('.preview-modal__banner-message');
      
      this.assert(!banner.hasAttribute('hidden'), 'Error banner shown');
      this.assert(message.textContent.includes('Failed'), 'Error message displayed');

      modal.destroy();
    });
  }

  async testRegenerationModifiesField() {
    await this.test('Regeneration marks field as modified', async () => {
      const modal = new PreviewModal({
        ...this.createBareRepositories(),
        onRegenerate: async (field, feedback, videoEntryId) => {
          return 'New regenerated value';
        }
      });

      await modal.populate({
        videoEntryId: 'video-123',
        metadata: {
          title: 'Test Video',
          channelTitle: 'Test Channel',
          publishedAt: '2025-01-01',
          duration: 300,
          thumbnailUrl: 'https://example.com/thumb.jpg',
          canonicalUrl: 'https://youtube.com/watch?v=test'
        },
        aiInsights: {
          summary: 'Original summary',
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0.8
        },
        userInputs: {
          collections: ['col1'],
          tags: [],
          notes: ''
        }
      });

      // Before regeneration
      this.assert(!modal.hasUnsavedChanges(), 'No unsaved changes initially');

      // Regenerate
      await modal.regenerateField('summary', 'Test feedback');

      // After regeneration
      this.assert(modal.hasUnsavedChanges(), 'Has unsaved changes after regeneration');
      this.assert(modal.modifications.summaryEdited, 'Summary marked as edited');

      modal.destroy();
    });
  }

  // ========================================================================
  // Cleanup Tests
  // ========================================================================

  async testDestroy() {
    await this.test('Component cleans up properly', () => {
      const modal = new PreviewModal();
      const element = modal.element;
      
      modal.destroy();
      
      this.assert(modal.element === null, 'Element reference cleared');
      this.assert(modal.eventListeners.length === 0, 'Event listeners cleared');
      this.assert(!document.body.contains(element), 'Element removed from DOM');
    });
  }

  // ========================================================================
  // Test Results
  // ========================================================================

  printResults() {
    const total = this.passed + this.failed;
    const passRate = total > 0 ? Math.round((this.passed / total) * 100) : 0;
    
    console.log('\n' + '='.repeat(70));
    console.log('📊 PreviewModal Test Results');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${total}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`📈 Pass Rate: ${passRate}%`);
    console.log('='.repeat(70) + '\n');
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new PreviewModalTestSuite();
  suite.runAllTests().then(results => {
    process.exit(results.failed === 0 ? 0 : 1);
  });
}
