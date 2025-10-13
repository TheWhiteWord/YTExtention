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
        const id = key || value.videoEntryId || value.collectionId || value.queryId || value.connectionId || Math.random().toString();
        data.set(id, value);
        return id;
      },
      put: async (value, key) => {
        const id = key || value.videoEntryId || value.collectionId || value.queryId || value.connectionId || Math.random().toString();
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
      index: (name) => ({
        getAll: async () => Array.from(data.values()),
        get: async (key) => Array.from(data.values()).find(v => v[name] === key) || null
      })
    };
  }
};

const mockIDB = {
  openDB: async (name, version, config) => {
    // Run upgrade if provided
    if (config && config.upgrade) {
      const upgradeDB = {
        createObjectStore: (storeName, options) => {
          mockDB.stores.set(storeName, mockDB.createMockStore());
          return mockDB.stores.get(storeName);
        },
        objectStoreNames: {
          contains: (name) => mockDB.stores.has(name)
        }
      };
      config.upgrade(upgradeDB, 0, version, {
        objectStore: (name) => mockDB.stores.get(name) || mockDB.createMockStore()
      });
    }

    return {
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
        contains: (name) => mockDB.stores.has(name)
      }
    };
  }
};

// For Node.js testing environment
if (typeof globalThis !== 'undefined' && typeof globalThis.window === 'undefined') {
  globalThis.mockIDB = mockIDB;
}

export default mockIDB;