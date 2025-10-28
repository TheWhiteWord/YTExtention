/**
 * ToolExecutionRepository.js - Phase 8 Agentic Knowledge Synthesis
 * ==================================================================
 * 
 * Optional logging repository for tracking tool-calling agent execution.
 * Provides debugging transparency and performance monitoring for the
 * agentic synthesis system.
 * 
 * Database: YouTubeCollections v8
 * Store: toolExecutions (keyPath: executionId)
 * 
 * Key Methods:
 * - logExecution(queryId, toolName, inputParams, outputResult, success, duration) → executionId
 * - getExecutionsByQuery(queryId) → ToolExecution[] (all tool calls in a query)
 * - getExecutionsByTool(toolName) → ToolExecution[] (all calls for a specific tool)
 * - getRecentExecutions(limit) → ToolExecution[] (last N executions)
 * - getExecutionStats() → Object (aggregated performance metrics)
 * 
 * Version: 1.0.0 - Phase 8 Implementation (T032)
 * Target: Chrome Extension MV3, Vanilla JavaScript, IndexedDB v8
 * Status: Optional for MVP - enables debugging and performance monitoring
 */

import { BaseRepository } from './BaseRepository.js';
import { isValidUUID } from './validators.js';

/**
 * Repository for logging tool execution events
 * 
 * @class ToolExecutionRepository
 * @extends BaseRepository
 * @description
 * Handles all database operations for tool execution logging in the agentic
 * knowledge synthesis system. Tool executions are logged automatically by
 * the ToolCallingAgent to provide debugging insights and performance metrics.
 * 
 * Features:
 * - UUID-based primary keys for executions
 * - Query grouping (multiple tool calls per query)
 * - Performance tracking (duration, success rate)
 * - Input/output parameter logging
 * - Statistical analysis helpers
 * 
 * @example
 * const repo = new ToolExecutionRepository();
 * const executionId = await repo.logExecution(
 *   queryId,
 *   'semantic_search',
 *   { query: 'gerontocracy', topK: 10 },
 *   [{ videoId: 'abc', score: 0.87 }],
 *   true,
 *   42
 * );
 */
export class ToolExecutionRepository extends BaseRepository {
  constructor() {
    super('YouTubeCollections', 8); // v8 schema with toolExecutions support
  }

  /**
   * Setup database schema for toolExecutions store
   * 
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   */
  _setupStores(db, oldVersion, newVersion) {
    // Create toolExecutions store if it doesn't exist
    if (!db.objectStoreNames.contains('toolExecutions')) {
      const toolStore = db.createObjectStore('toolExecutions', { keyPath: 'executionId' });
      
      // Indexes for efficient queries
      toolStore.createIndex('queryId', 'queryId', { unique: false });
      toolStore.createIndex('toolName', 'toolName', { unique: false });
      toolStore.createIndex('timestamp', 'timestamp', { unique: false });
      toolStore.createIndex('success', 'success', { unique: false });
      
      console.log('✅ ToolExecutions store created with indexes');
    }
  }

  /**
   * Log tool execution for debugging and transparency
   * 
   * @param {string} queryId - UUID linking multiple tool calls in same query
   * @param {string} toolName - Name of tool executed (e.g., 'semantic_search')
   * @param {Object} inputParams - JSON parameters passed to tool
   * @param {*} outputResult - Tool return value (can be object, array, string)
   * @param {boolean} success - Whether tool executed successfully
   * @param {number} duration - Execution time in milliseconds
   * @returns {Promise<string>} Created execution UUID
   * @throws {Error} If validation fails or database operation fails
   * 
   * @example
   * const executionId = await repo.logExecution(
   *   '999e4567-e89b-12d3-a456-426614174999',
   *   'semantic_search',
   *   { query: 'gerontocracy', topK: 10, level: 'section' },
   *   [{ videoId: 'abc123', sectionNumber: 1, score: 0.87 }],
   *   true,
   *   42
   * );
   */
  async logExecution(queryId, toolName, inputParams, outputResult, success, duration) {
    this._log('logExecution', 'Logging tool execution', { queryId, toolName, success, duration });

    try {
      // Validate input parameters
      this._validateLogParams({ queryId, toolName, inputParams, success, duration });

      // Generate UUID for execution
      const executionId = crypto.randomUUID();
      const now = Date.now();

      // Construct execution record
      const execution = {
        executionId,
        queryId,
        toolName,
        inputParams: this._sanitizeParams(inputParams),
        outputResult: this._sanitizeOutput(outputResult),
        success,
        errorMessage: success ? null : this._extractErrorMessage(outputResult),
        timestamp: now,
        duration: Math.round(duration) // Ensure integer milliseconds
      };

      // Save to database
      const db = await this.getDatabase();
      await db.add('toolExecutions', execution);

      this._log('logExecution', `Execution logged: ${executionId} (${duration}ms)`);
      return executionId;

    } catch (error) {
      this._handleError('logExecution', error, { queryId, toolName });
    }
  }

  /**
   * Get all tool executions for a specific query
   * 
   * @param {string} queryId - Query UUID
   * @returns {Promise<Object[]>} Array of execution records, sorted by timestamp
   * 
   * @example
   * const executions = await repo.getExecutionsByQuery(queryId);
   * console.log(`Query executed ${executions.length} tools`);
   * executions.forEach(e => console.log(`- ${e.toolName}: ${e.duration}ms`));
   */
  async getExecutionsByQuery(queryId) {
    this._log('getExecutionsByQuery', 'Retrieving executions for query', { queryId });

    try {
      if (!queryId || !isValidUUID(queryId)) {
        throw new Error('Invalid queryId (must be UUID v4)');
      }

      const db = await this.getDatabase();
      const executions = await db.getAllFromIndex('toolExecutions', 'queryId', queryId);

      // Sort by timestamp ascending (execution order)
      executions.sort((a, b) => a.timestamp - b.timestamp);

      this._log('getExecutionsByQuery', `Found ${executions.length} executions`);
      return executions;

    } catch (error) {
      this._handleError('getExecutionsByQuery', error, { queryId });
    }
  }

  /**
   * Get all executions for a specific tool name
   * 
   * @param {string} toolName - Tool name (e.g., 'semantic_search')
   * @returns {Promise<Object[]>} Array of execution records, sorted by timestamp desc
   * 
   * @example
   * const searches = await repo.getExecutionsByTool('semantic_search');
   * const avgDuration = searches.reduce((sum, e) => sum + e.duration, 0) / searches.length;
   * console.log(`Average semantic_search duration: ${avgDuration}ms`);
   */
  async getExecutionsByTool(toolName) {
    this._log('getExecutionsByTool', 'Retrieving executions for tool', { toolName });

    try {
      if (!toolName || typeof toolName !== 'string') {
        throw new Error('toolName is required and must be string');
      }

      const db = await this.getDatabase();
      const executions = await db.getAllFromIndex('toolExecutions', 'toolName', toolName);

      // Sort by timestamp descending (newest first)
      executions.sort((a, b) => b.timestamp - a.timestamp);

      this._log('getExecutionsByTool', `Found ${executions.length} executions`);
      return executions;

    } catch (error) {
      this._handleError('getExecutionsByTool', error, { toolName });
    }
  }

  /**
   * Get most recent N tool executions
   * 
   * @param {number} limit - Maximum number of executions to retrieve (default 100)
   * @returns {Promise<Object[]>} Array of execution records, sorted by timestamp desc
   * 
   * @example
   * const recent = await repo.getRecentExecutions(50);
   * recent.forEach(e => {
   *   const status = e.success ? '✅' : '❌';
   *   console.log(`${status} ${e.toolName} - ${e.duration}ms`);
   * });
   */
  async getRecentExecutions(limit = 100) {
    this._log('getRecentExecutions', 'Retrieving recent executions', { limit });

    try {
      if (typeof limit !== 'number' || limit < 1) {
        throw new Error('limit must be positive number');
      }

      const db = await this.getDatabase();
      const allExecutions = await db.getAll('toolExecutions');

      // Sort by timestamp descending (newest first)
      allExecutions.sort((a, b) => b.timestamp - a.timestamp);

      // Return limited results
      const results = allExecutions.slice(0, limit);

      this._log('getRecentExecutions', `Retrieved ${results.length} executions`);
      return results;

    } catch (error) {
      this._handleError('getRecentExecutions', error, { limit });
    }
  }

  /**
   * Get aggregated execution statistics
   * 
   * @returns {Promise<Object>} Statistical summary
   * @returns {Object.totalExecutions} Total number of executions logged
   * @returns {Object.successRate} Success percentage (0-100)
   * @returns {Object.avgDuration} Average execution time in milliseconds
   * @returns {Object.byTool} Per-tool statistics
   * 
   * @example
   * const stats = await repo.getExecutionStats();
   * console.log(`Success rate: ${stats.successRate.toFixed(1)}%`);
   * console.log(`Avg duration: ${stats.avgDuration.toFixed(0)}ms`);
   * Object.entries(stats.byTool).forEach(([tool, toolStats]) => {
   *   console.log(`${tool}: ${toolStats.count} calls, ${toolStats.avgDuration}ms avg`);
   * });
   */
  async getExecutionStats() {
    this._log('getExecutionStats', 'Calculating execution statistics');

    try {
      const db = await this.getDatabase();
      const allExecutions = await db.getAll('toolExecutions');

      if (allExecutions.length === 0) {
        return {
          totalExecutions: 0,
          successRate: 0,
          avgDuration: 0,
          byTool: {}
        };
      }

      // Calculate overall stats
      const totalExecutions = allExecutions.length;
      const successCount = allExecutions.filter(e => e.success).length;
      const successRate = (successCount / totalExecutions) * 100;
      const totalDuration = allExecutions.reduce((sum, e) => sum + e.duration, 0);
      const avgDuration = totalDuration / totalExecutions;

      // Calculate per-tool stats
      const byTool = {};
      allExecutions.forEach(execution => {
        if (!byTool[execution.toolName]) {
          byTool[execution.toolName] = {
            count: 0,
            successCount: 0,
            totalDuration: 0,
            avgDuration: 0,
            successRate: 0
          };
        }

        const toolStats = byTool[execution.toolName];
        toolStats.count++;
        if (execution.success) toolStats.successCount++;
        toolStats.totalDuration += execution.duration;
      });

      // Compute averages for each tool
      Object.keys(byTool).forEach(toolName => {
        const toolStats = byTool[toolName];
        toolStats.avgDuration = Math.round(toolStats.totalDuration / toolStats.count);
        toolStats.successRate = (toolStats.successCount / toolStats.count) * 100;
        delete toolStats.totalDuration; // Remove intermediate value
      });

      const stats = {
        totalExecutions,
        successRate: Math.round(successRate * 10) / 10, // Round to 1 decimal
        avgDuration: Math.round(avgDuration),
        byTool
      };

      this._log('getExecutionStats', 'Statistics calculated', stats);
      return stats;

    } catch (error) {
      this._handleError('getExecutionStats', error);
    }
  }

  /**
   * Delete all tool execution logs (useful for clearing debug data)
   * 
   * @returns {Promise<number>} Number of records deleted
   * 
   * @example
   * const deleted = await repo.clearAll();
   * console.log(`Cleared ${deleted} execution logs`);
   */
  async clearAll() {
    this._log('clearAll', 'Clearing all tool execution logs');

    try {
      const db = await this.getDatabase();
      const allExecutions = await db.getAll('toolExecutions');
      const count = allExecutions.length;

      // Delete all records
      await db.clear('toolExecutions');

      this._log('clearAll', `Cleared ${count} execution logs`);
      return count;

    } catch (error) {
      this._handleError('clearAll', error);
    }
  }

  /**
   * Validate logExecution parameters
   * 
   * @private
   * @param {Object} params - Execution parameters
   * @throws {Error} If validation fails
   */
  _validateLogParams({ queryId, toolName, inputParams, success, duration }) {
    const errors = [];

    if (!queryId || !isValidUUID(queryId)) {
      errors.push('queryId must be valid UUID v4');
    }

    if (!toolName || typeof toolName !== 'string') {
      errors.push('toolName is required and must be string');
    } else if (toolName.trim().length === 0) {
      errors.push('toolName cannot be empty');
    }

    if (typeof success !== 'boolean') {
      errors.push('success must be boolean');
    }

    if (typeof duration !== 'number' || duration < 0) {
      errors.push('duration must be non-negative number');
    }

    if (inputParams === undefined || inputParams === null) {
      errors.push('inputParams is required (use {} for empty params)');
    }

    if (errors.length > 0) {
      throw new Error(`Validation failed: ${errors.join(', ')}`);
    }
  }

  /**
   * Sanitize input parameters for storage (prevent circular references)
   * 
   * @private
   * @param {*} params - Input parameters
   * @returns {Object} Sanitized parameters
   */
  _sanitizeParams(params) {
    try {
      // Clone to avoid circular reference issues
      return JSON.parse(JSON.stringify(params));
    } catch (error) {
      // If JSON serialization fails, return stringified version
      return { _error: 'Could not serialize params', _raw: String(params) };
    }
  }

  /**
   * Sanitize output result for storage
   * 
   * @private
   * @param {*} output - Output result
   * @returns {*} Sanitized output
   */
  _sanitizeOutput(output) {
    try {
      // For large results, store only summary
      const serialized = JSON.stringify(output);
      if (serialized.length > 100000) {
        // Store truncated version for very large outputs
        return {
          _truncated: true,
          _length: serialized.length,
          _preview: serialized.substring(0, 1000) + '...'
        };
      }
      return JSON.parse(serialized); // Clone
    } catch (error) {
      return { _error: 'Could not serialize output', _raw: String(output).substring(0, 1000) };
    }
  }

  /**
   * Extract error message from failed execution
   * 
   * @private
   * @param {*} outputResult - Output result (may contain error)
   * @returns {string|null} Error message or null
   */
  _extractErrorMessage(outputResult) {
    if (!outputResult) return 'Unknown error';
    if (typeof outputResult === 'string') return outputResult;
    if (outputResult.error) return String(outputResult.error);
    if (outputResult.message) return String(outputResult.message);
    return 'Execution failed (see outputResult for details)';
  }
}

// Export singleton instance for convenience
export default new ToolExecutionRepository();
