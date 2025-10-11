// tests/database/repositories.test.js
// Database repository tests converted to vanilla JavaScript

/**
 * Database Repository Tests
 * Tests VideoEntryRepository and CollectionRepository with IndexedDB
 */

class DatabaseRepositoryTests {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
  }

  log(testName, status, message = '') {
    const result = { testName, status, message, timestamp: new Date().toISOString() };
    this.testResults.push(result);
    
    const symbol = status ? '✅' : '❌';
    console.log(`${symbol} ${testName}${message ? ': ' + message : ''}`);
    
    if (status) this.passed++;
    else this.failed++;
  }

  async testVideoEntryRepository() {
    try {
      const { VideoEntryRepository } = await import('../../models/VideoEntryRepository.js');
      
      const repo = new VideoEntryRepository();
      
      // Test class instantiation
      this.log('VideoEntryRepository instantiation', repo instanceof VideoEntryRepository);
      
      // Test CRUD methods exist
      this.log('create method exists', typeof repo.create === 'function');
      this.log('search method exists', typeof repo.search === 'function');
      this.log('updateWatchProgress method exists', typeof repo.updateWatchProgress === 'function');
      this.log('delete method exists', typeof repo.delete === 'function');
      this.log('getAll method exists', typeof repo.getAll === 'function');
      
      // Test database connection method
      this.log('getDatabase method exists', typeof repo.getDatabase === 'function');
      
      return true;
    } catch (error) {
      this.log('VideoEntryRepository test', false, error.message);
      return false;
    }
  }

  async testCollectionRepository() {
    try {
      const { CollectionRepository } = await import('../../models/CollectionRepository.js');
      
      const repo = new CollectionRepository();
      
      // Test class instantiation
      this.log('CollectionRepository instantiation', repo instanceof CollectionRepository);
      
      // Test CRUD methods exist
      this.log('create method exists', typeof repo.create === 'function');
      this.log('update method exists', typeof repo.update === 'function');
      this.log('delete method exists', typeof repo.delete === 'function');
      this.log('findById method exists', typeof repo.findById === 'function');
      this.log('findByName method exists', typeof repo.findByName === 'function');
      this.log('getAll method exists', typeof repo.getAll === 'function');
      
      // Test collection-specific methods
      this.log('search method exists', typeof repo.search === 'function');
      this.log('getStats method exists', typeof repo.getStats === 'function');
      
      return true;
    } catch (error) {
      this.log('CollectionRepository test', false, error.message);
      return false;
    }
  }

  async testIndexedDBConnection() {
    try {
      // Test IndexedDB availability
      this.log('IndexedDB available', typeof indexedDB !== 'undefined');
      
      // Test database creation
      const dbName = 'TestYouTubeCollections';
      const request = indexedDB.open(dbName, 1);
      
      const dbCreated = await new Promise((resolve, reject) => {
        request.onerror = () => reject(new Error('Failed to create test database'));
        request.onsuccess = (event) => {
          const db = event.target.result;
          db.close();
          // Clean up test database
          indexedDB.deleteDatabase(dbName);
          resolve(true);
        };
        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          
          // Create test stores
          if (!db.objectStoreNames.contains('videos')) {
            const videoStore = db.createObjectStore('videos', { keyPath: 'videoId' });
            videoStore.createIndex('byTitle', 'title');
            videoStore.createIndex('byChannel', 'channelName');
          }
          
          if (!db.objectStoreNames.contains('collections')) {
            const collectionStore = db.createObjectStore('collections', { keyPath: 'collectionId' });
            collectionStore.createIndex('byName', 'name', { unique: true });
          }
        };
      });
      
      this.log('IndexedDB connection test', dbCreated);
      
      return true;
    } catch (error) {
      this.log('IndexedDB connection test', false, error.message);
      return false;
    }
  }

  async testRepositoryMethods() {
    try {
      const { VideoEntryRepository } = await import('../models/VideoEntryRepository.js');
      const { CollectionRepository } = await import('../models/CollectionRepository.js');
      
      const videoRepo = new VideoEntryRepository();
      const collectionRepo = new CollectionRepository();
      
      // Test method signatures
      const videoCreateMethod = videoRepo.create.toString();
      this.log('VideoEntry create accepts input parameter', videoCreateMethod.includes('input'));
      
      const collectionCreateMethod = collectionRepo.create.toString();
      this.log('Collection create accepts input parameter', collectionCreateMethod.includes('input'));
      
      // Test search functionality
      const videoSearchMethod = videoRepo.search.toString();
      this.log('Video search method has query logic', videoSearchMethod.includes('query'));
      
      const collectionSearchMethod = collectionRepo.search.toString();
      this.log('Collection search method has query logic', collectionSearchMethod.includes('query'));
      
      return true;
    } catch (error) {
      this.log('Repository methods test', false, error.message);
      return false;
    }
  }

  async testDatabaseSchemas() {
    try {
      const { VideoEntryRepository } = await import('../../models/VideoEntryRepository.js');
      const { CollectionRepository } = await import('../../models/CollectionRepository.js');
      
      const videoRepo = new VideoEntryRepository();
      const collectionRepo = new CollectionRepository();
      
      // Check database configuration
      this.log('Video repository has dbName', typeof videoRepo.dbName === 'string');
      this.log('Collection repository has dbName', typeof collectionRepo.dbName === 'string');
      
      this.log('Video repository has version', typeof videoRepo.version === 'number');
      this.log('Collection repository has version', typeof collectionRepo.version === 'number');
      
      // Check ID generation methods
      this.log('Video repository has generateId method', typeof videoRepo.generateId === 'function');
      this.log('Collection repository has generateId method', typeof collectionRepo.generateId === 'function');
      
      return true;
    } catch (error) {
      this.log('Database schemas test', false, error.message);
      return false;
    }
  }

  async testDataValidation() {
    try {
      const { VideoEntryRepository } = await import('../../models/VideoEntryRepository.js');
      const { CollectionRepository } = await import('../../models/CollectionRepository.js');
      
      // Test that validation logic exists in the methods
      const videoRepo = new VideoEntryRepository();
      const collectionRepo = new CollectionRepository();
      
      const videoCreateStr = videoRepo.create.toString();
      const collectionCreateStr = collectionRepo.create.toString();
      
      // Look for validation patterns
      this.log('Video validation exists', 
        videoCreateStr.includes('validate') || videoCreateStr.includes('trim') || videoCreateStr.includes('required')
      );
      
      this.log('Collection validation exists',
        collectionCreateStr.includes('validate') || collectionCreateStr.includes('trim') || collectionCreateStr.includes('existing')
      );
      
      return true;
    } catch (error) {
      this.log('Data validation test', false, error.message);
      return false;
    }
  }

  async runAllTests() {
    console.log('💾 Running Database Repository Tests...\n');
    
    await this.testVideoEntryRepository();
    await this.testCollectionRepository();
    await this.testIndexedDBConnection();
    await this.testRepositoryMethods();
    await this.testDatabaseSchemas();
    await this.testDataValidation();
    
    console.log('\n📊 Database Repository Test Results:');
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`📈 Success Rate: ${((this.passed / (this.passed + this.failed)) * 100).toFixed(1)}%`);
    
    return {
      passed: this.passed,
      failed: this.failed,
      results: this.testResults
    };
  }
}

// Export as default for ES modules
export default DatabaseRepositoryTests;

// Also export as named export
export { DatabaseRepositoryTests };

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const tests = new DatabaseRepositoryTests();
  tests.runAllTests();
}