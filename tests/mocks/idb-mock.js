/**
 * Mock IndexedDB for Node.js Testing Environment
 * Provides basic IDB functionality for repository testing
 */

// Enhanced mock implementation for Node.js testing
const mockDB = {
  stores: new Map(),
  
  // Mock object store
  createMockStore() {
    const data = new Map();
    return {
      add: async (value, key) => {
        const id = key || value.videoEntryId || value.collectionId || value.queryId || value.connectionId || value.categoryId || value.tagId || Math.random().toString();
        data.set(id, value);
        return id;
      },
      put: async (value, key) => {
        const id = key || value.videoEntryId || value.collectionId || value.queryId || value.connectionId || value.categoryId || value.tagId || Math.random().toString();
        data.set(id, value);
        return id;
      },
      get: async (key) => {
        return data.get(key) || null;
      },
      getAll: async (query, count) => {
        return Array.from(data.values()).slice(0, count || 100);
      },
      delete: async (key) => {
        return data.delete(key);
      },
      clear: async () => {
        data.clear();
        return true;
      },
      count: async () => {
        return data.size;
      },
      createIndex: () => {},
      index: (indexName) => ({
        getAll: async () => Array.from(data.values()),
        get: async (key) => {
          // Extract the actual field name from index name (e.g., byNormalizedName -> normalizedName)
          const fieldName = indexName.startsWith('by') ? 
            indexName.charAt(2).toLowerCase() + indexName.slice(3) : 
            indexName;
          return Array.from(data.values()).find(v => v[fieldName] === key) || null;
        }
      })
    };
  }
};

const mockIDB = {
  // Track database versions per database name
  versions: new Map(),
  
  openDB: async (name, version, config) => {
    // Get current version for this database
    const currentVersion = mockIDB.versions.get(name) || 0;
    
    // Run upgrade if version increased
    if (config && config.upgrade && version > currentVersion) {
      const upgradeDB = {
        createObjectStore: (storeName, options) => {
          mockDB.stores.set(storeName, mockDB.createMockStore());
          return mockDB.stores.get(storeName);
        },
        objectStoreNames: {
          contains: (name) => mockDB.stores.has(name)
        }
      };
      config.upgrade(upgradeDB, currentVersion, version, {
        objectStore: (name) => mockDB.stores.get(name) || mockDB.createMockStore()
      });
      
      // Update version after successful upgrade
      mockIDB.versions.set(name, version);
    }

    return {
      db: {
        version: version,
        objectStoreNames: {
          contains: (name) => mockDB.stores.has(name),
          *[Symbol.iterator]() {
            yield* mockDB.stores.keys();
          }
        },
        transaction: (stores, mode) => {
          const storeNames = Array.isArray(stores) ? stores : [stores];
          return {
            objectStore: (name) => {
              if (!mockDB.stores.has(name)) {
                mockDB.stores.set(name, mockDB.createMockStore());
              }
              const store = mockDB.stores.get(name);
              return {
                ...store,
                indexNames: ['byNormalizedName', 'byUsageCount', 'byCreatedAt', 'byCreatedBy', 'byLastUsed'],
                index: store.index
              };
            },
            done: Promise.resolve()
          };
        },
        close: () => {}
      },
      close: () => {},
      transaction: (stores, mode) => {
        const storeNames = Array.isArray(stores) ? stores : [stores];
        return {
          objectStore: (name) => {
            if (!mockDB.stores.has(name)) {
              mockDB.stores.set(name, mockDB.createMockStore());
            }
            return mockDB.stores.get(name);
          },
          done: Promise.resolve()
        };
      },
      
      // Direct database methods (used by some repositories)
      add: async (storeName, data) => {
        if (!mockDB.stores.has(storeName)) {
          mockDB.stores.set(storeName, mockDB.createMockStore());
        }
        return mockDB.stores.get(storeName).add(data);
      },
      put: async (storeName, data) => {
        if (!mockDB.stores.has(storeName)) {
          mockDB.stores.set(storeName, mockDB.createMockStore());
        }
        return mockDB.stores.get(storeName).put(data);
      },
      get: async (storeName, key) => {
        const store = mockDB.stores.get(storeName);
        return store ? store.get(key) : null;
      },
      getAll: async (storeName) => {
        const store = mockDB.stores.get(storeName);
        return store ? store.getAll() : [];
      },
      getFromIndex: async (storeName, indexName, key) => {
        const store = mockDB.stores.get(storeName);
        if (store) {
          const index = store.index(indexName);
          return index.get(key);
        }
        return null;
      },
      getAllFromIndex: async (storeName, indexName, key) => {
        const store = mockDB.stores.get(storeName);
        if (store) {
          const index = store.index(indexName);
          return index.getAll(key);
        }
        return [];
      },
      delete: async (storeName, key) => {
        const store = mockDB.stores.get(storeName);
        if (store) {
          const result = await store.delete(key);
          console.log(`Mock DB: Deleted ${key} from ${storeName}, result: ${result}`);
          return result;
        }
        return false;
      },
      
      createObjectStore: (name, config) => {
        const store = mockDB.createMockStore();
        mockDB.stores.set(name, store);
        return store;
      },
      objectStoreNames: {
        contains: (name) => mockDB.stores.has(name),
        *[Symbol.iterator]() {
          yield* mockDB.stores.keys();
        }
      }
    };
  },
  
  // Helper to cleanup all stores (for testing)
  cleanup: () => {
    mockDB.stores.clear();
    mockIDB.versions.clear();
  }
};

// For Node.js testing environment
if (typeof globalThis !== 'undefined' && typeof globalThis.window === 'undefined') {
  globalThis.mockIDB = mockIDB;
  
  // Also mock the global indexedDB object for tests that reference it directly
  globalThis.indexedDB = {
    open: (name, version) => {
      return mockIDB.openDB(name, version, {
        upgrade: (db) => {
          // Create stores on upgrade if they don't exist
          if (!db.objectStoreNames.contains('videoEntries')) {
            db.createObjectStore('videoEntries');
          }
          if (!db.objectStoreNames.contains('categories')) {
            db.createObjectStore('categories');
          }
          if (!db.objectStoreNames.contains('tags')) {
            db.createObjectStore('tags');
          }
          if (!db.objectStoreNames.contains('userQueries')) {
            db.createObjectStore('userQueries');
          }
          if (!db.objectStoreNames.contains('knowledgeConnections')) {
            db.createObjectStore('knowledgeConnections');
          }
          if (!db.objectStoreNames.contains('uiState')) {
            db.createObjectStore('uiState');
          }
        }
      });
    }
  };
}

// Helper function to setup mock IDB for tests
export function setupMockIDB() {
  if (typeof globalThis !== 'undefined' && typeof globalThis.window === 'undefined') {
    globalThis.mockIDB = mockIDB;
    
    // Also mock the global indexedDB object
    globalThis.indexedDB = {
      open: (name, version) => {
        return mockIDB.openDB(name, version, {
          upgrade: (db) => {
            // Create stores on upgrade if they don't exist
            if (!db.objectStoreNames.contains('videoEntries')) {
              db.createObjectStore('videoEntries');
            }
            if (!db.objectStoreNames.contains('categories')) {
              db.createObjectStore('categories');
            }
            if (!db.objectStoreNames.contains('tags')) {
              db.createObjectStore('tags');
            }
            if (!db.objectStoreNames.contains('userQueries')) {
              db.createObjectStore('userQueries');
            }
            if (!db.objectStoreNames.contains('knowledgeConnections')) {
              db.createObjectStore('knowledgeConnections');
            }
            if (!db.objectStoreNames.contains('uiState')) {
              db.createObjectStore('uiState');
            }
          }
        });
      }
    };
  }
  return mockIDB;
}

export default mockIDB;