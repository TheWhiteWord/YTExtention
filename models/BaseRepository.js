// BaseRepository.js - Shared base class for all repositories
// Provides common database connection and setup logic

import { IDBDatabaseWrapper } from '../lib/idb-compat.js';
import { DB_NAME, DB_SCHEMA_VERSION } from '../lib/db-schema-version.js';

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
   * @param {string} dbName - Database name (defaults to DB_NAME)
   * @param {number} [version=DB_SCHEMA_VERSION] - Database schema version (defaults to shared constant)
   */
  constructor(dbName = DB_NAME, version = DB_SCHEMA_VERSION) {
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
   * Recover from a VersionError by deleting the stale database and retrying.
   * 
   * This handles the case where a previous session left the DB at a higher
   * version than what we're requesting (e.g., after a downgrade or when
   * multiple openers disagree on version).
   * 
   * @private
   * @param {number} requestedVersion - The version that failed
   * @returns {Promise<IDBDatabaseWrapper>} Fresh database connection
   */
  async _recoverFromVersionError(requestedVersion) {
    console.warn(`⚠️ VersionError: requested v${requestedVersion} but DB is at a higher version. Deleting stale database...`);
    
    await new Promise((resolve, reject) => {
      const deleteReq = indexedDB.deleteDatabase(this.dbName);
      deleteReq.onsuccess = () => {
        console.log('🗑️ Stale database deleted');
        resolve();
      };
      deleteReq.onerror = () => reject(deleteReq.error);
      deleteReq.onblocked = () => {
        console.warn('⚠️ Delete blocked — other connections open. Closing and retrying...');
        resolve(); // Proceed anyway; the open will fail if truly blocked
      };
    });
    
    // Retry once with the correct version
    return this._getDatabaseNative();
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
        // VersionError = requested version is lower than existing. Recover by deleting.
        if (request.error?.name === 'VersionError') {
          console.warn(`VersionError on ${this.dbName} v${this.version}`);
          this._recoverFromVersionError(this.version)
            .then(resolve)
            .catch(reject);
          return;
        }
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
        self._setupDatabase(db, event.oldVersion, event.newVersion, event.target.transaction);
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
   * @param {IDBTransaction} [transaction] - Upgrade transaction (for modifying existing stores)
   */
  _setupDatabase(db, oldVersion, newVersion, transaction) {
    console.log(`📊 Setting up ${this.constructor.name} database v${newVersion}`);
    
    // Call subclass implementation
    if (typeof this._setupStores === 'function') {
      this._setupStores(db, oldVersion, newVersion, transaction);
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
   * @param {IDBTransaction} [transaction] - Upgrade transaction
   * @throws {Error} If not implemented by subclass
   */
  _setupStores(db, oldVersion, newVersion, transaction) {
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

  /**
   * Execute an operation with retry logic and localStorage backup
   * 
   * @protected
   * @param {string} operation - Operation name (e.g., 'create', 'update')
   * @param {Function} func - Async function to execute
   * @param {Object} [data] - Data to persist to localStorage in case of failure
   * @param {string} [key] - Unique key for localStorage (optional, generated if not provided)
   * @returns {Promise<*>} Result of the function
   */
  async _executeWithRetry(operation, func, data = null, key = null) {
    const maxRetries = 3;
    const baseDelay = 500; // ms
    let lastError;

    // Generate backup key if data is provided
    const backupKey = data ? (key || `backup_${this.constructor.name}_${operation}_${Date.now()}`) : null;

    // Save to localStorage before attempting
    if (backupKey && data) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(backupKey, JSON.stringify(data));
        }
      } catch (e) {
        console.warn('Failed to save backup to localStorage:', e);
      }
    }

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await func();
        
        // Success! Remove backup
        if (backupKey && typeof localStorage !== 'undefined') {
          localStorage.removeItem(backupKey);
        }
        
        return result;
      } catch (error) {
        lastError = error;
        console.warn(`${this.constructor.name}.${operation} failed (attempt ${attempt}/${maxRetries}):`, error.message);
        
        if (attempt < maxRetries) {
          // Exponential backoff
          const delay = baseDelay * Math.pow(2, attempt - 1);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    // All retries failed
    this._handleError(operation, lastError, { backupKey });
  }
}
