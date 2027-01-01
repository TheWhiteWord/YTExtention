/**
 * idb-compat.js - Native IndexedDB compatibility layer
 * Provides idb-like API using native IndexedDB for Service Worker compatibility
 */

/**
 * Upgrade database from v7 to v8 with multi-level embedding support
 * 
 * @param {IDBDatabase} db - The database instance
 * @param {number} oldVersion - The previous version number
 * 
 * Version 8 Changes:
 * - VideoEntry: Added sections array with embeddings, youtubeChapters
 * - TranscriptChunk: Added embedding field (Float32Array[768])
 * - Study: New store for knowledge synthesis documents
 * - ToolExecutions: New store for agent debugging (optional)
 * 
 * Migration Strategy: Clean slate (drop v7 stores, create v8 schema)
 */
export function upgradeToV8(db, oldVersion) {
  console.log(`[idb-compat] Upgrading database from v${oldVersion} to v8...`);
  
  // Drop v7 stores (clean slate approach per constitution)
  const storesToDrop = ['videoEntries', 'transcriptChunks', 'categories', 'tags', 'conversations', 'messages', 'userQueries'];
  storesToDrop.forEach(storeName => {
    if (db.objectStoreNames.contains(storeName)) {
      db.deleteObjectStore(storeName);
      console.log(`[idb-compat] Dropped obsolete store: ${storeName}`);
    }
  });
  
  // Create v8 stores
  
  // VideoEntry store (extended with multi-level embeddings)
  const videoStore = db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
  videoStore.createIndex('title', 'title', { unique: false });
  videoStore.createIndex('channelTitle', 'channelTitle', { unique: false });
  videoStore.createIndex('savedDate', 'savedDate', { unique: false });
  console.log('[idb-compat] Created videoEntries store with indexes');
  
  // TranscriptChunk store (extended with embeddings)
  const transcriptStore = db.createObjectStore('transcriptChunks', { 
    keyPath: ['videoId', 'chunkNumber'] 
  });
  transcriptStore.createIndex('videoId', 'videoId', { unique: false });
  console.log('[idb-compat] Created transcriptChunks store');
  
  // Study store (new in v8)
  const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
  studyStore.createIndex('title', 'title', { unique: false });
  studyStore.createIndex('createdDate', 'createdDate', { unique: false });
  studyStore.createIndex('lastModified', 'lastModified', { unique: false });
  console.log('[idb-compat] Created studies store');
  
  // ToolExecution store (optional for MVP, enables agent debugging)
  const toolStore = db.createObjectStore('toolExecutions', { keyPath: 'executionId' });
  toolStore.createIndex('timestamp', 'timestamp', { unique: false });
  toolStore.createIndex('toolName', 'toolName', { unique: false });
  toolStore.createIndex('queryId', 'queryId', { unique: false });
  console.log('[idb-compat] Created toolExecutions store');
  
  console.log('[idb-compat] Database upgrade to v8 complete');
}

/**
 * Wraps native IndexedDB database with promise-based methods similar to idb library
 */
export class IDBDatabaseWrapper {
  constructor(db) {
    this.db = db;
  }

  /**
   * Proxy the raw handle's objectStoreNames so callers can enumerate stores
   * through the wrapper (clear-data iterates every store present, including
   * leftovers from older schema versions).
   */
  get objectStoreNames() {
    return this.db.objectStoreNames;
  }

  get name() {
    return this.db.name;
  }

  get version() {
    return this.db.version;
  }

  /**
   * Get a value by key from object store
   */
  get(storeName, key) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(key);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all values from object store
   */
  getAll(storeName) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();
      
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get value from index
   */
  getFromIndex(storeName, indexName, key) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const index = store.index(indexName);
      const request = index.get(key);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all values from index
   */
  getAllFromIndex(storeName, indexName, key) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const index = store.index(indexName);
      const request = index.getAll(key);
      
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Put (add or update) a value in object store
   */
  put(storeName, value) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(value);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Add a value to object store
   */
  add(storeName, value) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.add(value);
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete a value by key from object store
   */
  delete(storeName, key) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(key);
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all values from object store
   */
  clear(storeName) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();
      
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Close the database connection
   */
  close() {
    this.db.close();
  }

  /**
   * Create a transaction
   * @param {string|string[]} storeNames - Store names
   * @param {string} mode - 'readonly' or 'readwrite'
   * @returns {IDBTransaction} Native transaction object
   */
  transaction(storeNames, mode = 'readonly') {
    return this.db.transaction(storeNames, mode);
  }
}
