// BaseRepository.js - Shared base class for all repositories
// Provides common database connection and setup logic

import { IDBDatabaseWrapper } from '../lib/idb-compat.js';

/**
 * Base repository class providing common database operations
 * 
 * @class BaseRepository
 * @description
 * Abstract base class for all repository implementations.
 * Handles common database connection logic, version management,
 * and provides extension points for store-specific schema setup.
 * 
 * Key features:
 * - Unified database connection handling
 * - Support for both browser and Node.js test environments
 * - Consistent error handling
 * - Extension points for store-specific schema setup
 * 
 * @example
 * class MyRepository extends BaseRepository {
 *   constructor() {
 *     super('YouTubeCollections', 3);
 *   }
 *   
 *   _setupStores(db, oldVersion, newVersion) {
 *     if (!db.objectStoreNames.contains('myStore')) {
 *       const store = db.createObjectStore('myStore', { keyPath: 'id' });
 *       store.createIndex('byName', 'name');
 *     }
 *   }
 * }
 */
export class BaseRepository {
  /**
   * Create a new repository instance
   * 
   * @param {string} dbName - Database name
   * @param {number} version - Database schema version
   */
  constructor(dbName, version) {
    if (!dbName || typeof dbName !== 'string') {
      throw new Error('Database name is required and must be a string');
    }
    
    if (!version || typeof version !== 'number' || version < 1) {
      throw new Error('Database version is required and must be a positive number');
    }
    
    this.dbName = dbName;
    this.version = version;
  }

  /**
   * Initialize repository (compatibility method for tests)
   * 
   * @returns {Promise<void>}
   */
  async initialize() {
    await this.getDatabase();
  }

  /**
   * Get database connection with automatic schema setup
   * Handles both browser IndexedDB and Node.js mock IDB
   * 
   * @returns {Promise<IDBDatabaseWrapper>} Database connection
   * @throws {Error} If database connection fails
   */
  async getDatabase() {
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      return await this._getDatabaseMock();
    }
    
    // Use native IndexedDB for browser/service worker
    return await this._getDatabaseNative();
  }

  /**
   * Get database connection using mock IDB (Node.js testing)
   * 
   * @private
   * @returns {Promise<IDBDatabaseWrapper>} Database connection
   */
  async _getDatabaseMock() {
    const self = this;
    return await globalThis.mockIDB.openDB(this.dbName, this.version, {
      upgrade(db, oldVersion, newVersion) {
        self._setupDatabase(db, oldVersion, newVersion);
      }
    });
  }

  /**
   * Get database connection using native IndexedDB
   * 
   * @private
   * @returns {Promise<IDBDatabaseWrapper>} Database connection
   */
  async _getDatabaseNative() {
    const self = this;
    
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => {
        const error = new Error(`Failed to open database ${this.dbName}: ${request.error?.message || 'Unknown error'}`);
        error.cause = request.error;
        reject(error);
      };
      
      request.onsuccess = () => {
        // Wrap in compatibility layer for idb-like API
        resolve(new IDBDatabaseWrapper(request.result));
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        self._setupDatabase(db, event.oldVersion, event.newVersion);
      };
    });
  }

  /**
   * Setup database schema
   * Calls the subclass-specific _setupStores() method
   * 
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   */
  _setupDatabase(db, oldVersion, newVersion) {
    console.log(`📊 Setting up ${this.constructor.name} database v${newVersion}`);
    
    // Call subclass implementation
    if (typeof this._setupStores === 'function') {
      this._setupStores(db, oldVersion, newVersion);
    } else {
      console.warn(`${this.constructor.name}._setupStores() not implemented`);
    }
  }

  /**
   * Setup store-specific schema (must be implemented by subclasses)
   * 
   * @abstract
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   * @throws {Error} If not implemented by subclass
   */
  _setupStores(db, oldVersion, newVersion) {
    throw new Error(`${this.constructor.name} must implement _setupStores()`);
  }

  /**
   * Create a standardized error object with context
   * 
   * @protected
   * @param {string} operation - Operation that failed (e.g., 'create', 'update')
   * @param {string} message - Error message
   * @param {Error} [cause] - Original error
   * @returns {Error} Enhanced error object
   */
  _createError(operation, message, cause) {
    const error = new Error(`${this.constructor.name}.${operation}: ${message}`);
    if (cause) {
      error.cause = cause;
    }
    return error;
  }

  /**
   * Log repository operation for debugging
   * 
   * @protected
   * @param {string} operation - Operation name
   * @param {string} message - Log message
   * @param {*} [data] - Optional data to log
   */
  _log(operation, message, data) {
    const prefix = `[${this.constructor.name}.${operation}]`;
    if (data !== undefined) {
      console.log(`${prefix} ${message}`, data);
    } else {
      console.log(`${prefix} ${message}`);
    }
  }

  /**
   * Handle database errors consistently
   * 
   * @protected
   * @param {string} operation - Operation that failed
   * @param {Error} error - Error object
   * @param {*} [context] - Additional context
   * @throws {Error} Enhanced error with context
   */
  _handleError(operation, error, context) {
    console.error(`❌ ${this.constructor.name}.${operation} failed:`, error);
    if (context) {
      console.error('Context:', context);
    }
    throw this._createError(operation, error.message, error);
  }
}
