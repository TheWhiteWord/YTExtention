/**
 * Mock IndexedDB for Node.js Testing Environment
 * Provides basic IDB functionality for repository testing
 */

// Enhanced mock implementation for Node.js testing
const mockDB = {
  stores: new Map(),
  
  // Mock object store
  createMockStore(keyPath) {
    const data = new Map();
    const indexes = {}; // indexName -> real keyPath (set via createIndex)
    const storeId = Math.random().toString(36).substring(7);
    console.log(`📦 Creating new mock store: ${storeId}`);
    // Resolve the storage id the way real IndexedDB would: an explicit key
    // argument wins, otherwise the store's keyPath (if declared), otherwise a
    // best-effort fallback across common id fields. The old heuristic that put
    // sessionId ahead of queryId mis-keyed stores whose keyPath is queryId.
    const resolveId = (value, key) => {
      if (key !== undefined) return key;
      if (keyPath && value[keyPath] !== undefined) return value[keyPath];
      return value.messageId || value.sessionId || value.videoEntryId ||
        value.collectionId || value.queryId || value.connectionId ||
        value.categoryId || value.tagId || Math.random().toString();
    };
    return {
      storeId, // For debugging
      keyPath,
      add: async (value, key) => {
        const id = resolveId(value, key);
        data.set(id, value);
        console.log(`Mock store ${storeId}: Added ${id}, total entries: ${data.size}`);
        return id;
      },
      put: async (value, key) => {
        const id = resolveId(value, key);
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
      // Track each index's real keyPath so getAll/get filter on the field
      // IndexedDB actually indexes (e.g. 'bySource' -> 'sourceVideoId'), not a
      // brittle name-derived guess.
      createIndex: (indexName, keyPath) => {
        indexes[indexName] = keyPath;
      },
      index: (indexName) => {
        const keyPath = indexes[indexName];
        return {
          get: async (key) => {
            if (key === undefined) return null;
            const field = keyPath || indexName;
            return Array.from(data.values()).find(v => v[field] === key) || null;
          },
          getAll: async (key) => {
            if (key === undefined) return Array.from(data.values());
            const field = keyPath || indexName;
            return Array.from(data.values()).filter(v => v[field] === key);
          }
        };
      }
    };
  }
};

const mockIDB = {
  // Track database versions per database name
  versions: new Map(),
  
  openDB: async (name, version, config) => {
    // Get current version for this database
    const currentVersion = mockIDB.versions.get(name) || 0;
    
    // Run upgrade if version increased. (Note: multiple repositories may share
    // one dbName with their own upgrade callbacks; the version gate alone would
    // skip a repo's schema setup once the db was already opened at that version.
    // We always run the provided upgrade because createObjectStore reuses an
    // existing store and createIndex is idempotent — mirroring real IndexedDB
    // where the upgrade callback is responsible for ALL stores in the db.)
    if (config && config.upgrade) {
      const upgradeDB = {
        createObjectStore: (storeName, options) => {
          if (!mockDB.stores.has(storeName)) {
            mockDB.stores.set(storeName, mockDB.createMockStore(options?.keyPath));
          }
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
        // Create or reuse existing store
        if (!mockDB.stores.has(name)) {
          mockDB.stores.set(name, mockDB.createMockStore(config?.keyPath));
        }
        const store = mockDB.stores.get(name);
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