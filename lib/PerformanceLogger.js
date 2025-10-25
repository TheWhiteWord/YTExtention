/**
 * PerformanceLogger.js
 * 
 * Performance tracking utility for YouTube metadata extraction.
 * Measures and logs extraction phase durations, modal open latency, and database write performance.
 * 
 * Usage:
 *   const logger = new PerformanceLogger();
 *   logger.mark('priority1Start');
 *   // ... do work ...
 *   logger.mark('priority1End');
 *   logger.measure('Priority 1', 'priority1Start', 'priority1End'); // Logs: [Perf] Priority 1: 85ms
 */

class PerformanceLogger {
  constructor(options = {}) {
    this.enabled = options.enabled !== undefined ? options.enabled : true;
    this.prefix = options.prefix || '[Perf]';
    
    // Check if Performance API is available
    this.performanceAvailable = typeof performance !== 'undefined' && 
                                performance.mark && 
                                performance.measure;
    
    if (!this.performanceAvailable && this.enabled) {
      console.warn('Performance API not available. PerformanceLogger will use fallback timing.');
    }
    
    // Fallback timing storage (for browsers without Performance API)
    this.marks = new Map();
  }
  
  /**
   * Create a performance mark at the current time
   * @param {string} name - Name of the mark
   */
  mark(name) {
    if (!this.enabled) return;
    
    if (this.performanceAvailable) {
      try {
        performance.mark(name);
      } catch (error) {
        console.warn(`Failed to create performance mark "${name}":`, error);
      }
    } else {
      // Fallback: Store timestamp
      this.marks.set(name, Date.now());
    }
  }
  
  /**
   * Measure duration between two marks and log the result
   * @param {string} label - Human-readable label for the measurement
   * @param {string} startMark - Name of the start mark
   * @param {string} endMark - Name of the end mark
   * @returns {number} Duration in milliseconds, or -1 if measurement failed
   */
  measure(label, startMark, endMark) {
    if (!this.enabled) return -1;
    
    let duration = -1;
    
    if (this.performanceAvailable) {
      try {
        const measureName = `${label}_measure`;
        performance.measure(measureName, startMark, endMark);
        const measure = performance.getEntriesByName(measureName)[0];
        duration = Math.round(measure.duration);
        
        // Clean up measure
        performance.clearMeasures(measureName);
      } catch (error) {
        console.warn(`Failed to measure "${label}":`, error);
      }
    } else {
      // Fallback: Calculate from stored timestamps
      const startTime = this.marks.get(startMark);
      const endTime = this.marks.get(endMark);
      
      if (startTime !== undefined && endTime !== undefined) {
        duration = endTime - startTime;
      } else {
        console.warn(`Missing marks for measurement "${label}": ${startMark} or ${endMark} not found`);
      }
    }
    
    if (duration >= 0) {
      this.log(label, duration);
    }
    
    return duration;
  }
  
  /**
   * Log a performance measurement
   * @param {string} label - Measurement label
   * @param {number} duration - Duration in milliseconds
   */
  log(label, duration) {
    if (!this.enabled) return;
    
    console.log(`${this.prefix} ${label}: ${duration}ms`);
  }
  
  /**
   * Clear all performance marks and measures
   */
  clear() {
    if (this.performanceAvailable) {
      try {
        performance.clearMarks();
        performance.clearMeasures();
      } catch (error) {
        console.warn('Failed to clear performance marks/measures:', error);
      }
    }
    
    this.marks.clear();
  }
  
  /**
   * Get all performance entries (for advanced analysis)
   * @returns {PerformanceEntryList} List of performance entries
   */
  getEntries() {
    if (this.performanceAvailable) {
      return performance.getEntries();
    }
    return [];
  }
  
  /**
   * Measure execution time of a function
   * @param {string} label - Measurement label
   * @param {Function} fn - Function to measure
   * @returns {Promise<any>} Result of the function
   */
  async measureAsync(label, fn) {
    if (!this.enabled) {
      return await fn();
    }
    
    const startMark = `${label}_start`;
    const endMark = `${label}_end`;
    
    this.mark(startMark);
    try {
      const result = await fn();
      this.mark(endMark);
      this.measure(label, startMark, endMark);
      return result;
    } catch (error) {
      this.mark(endMark);
      this.measure(label, startMark, endMark);
      throw error;
    }
  }
  
  /**
   * Measure execution time of a synchronous function
   * @param {string} label - Measurement label
   * @param {Function} fn - Function to measure
   * @returns {any} Result of the function
   */
  measureSync(label, fn) {
    if (!this.enabled) {
      return fn();
    }
    
    const startMark = `${label}_start`;
    const endMark = `${label}_end`;
    
    this.mark(startMark);
    try {
      const result = fn();
      this.mark(endMark);
      this.measure(label, startMark, endMark);
      return result;
    } catch (error) {
      this.mark(endMark);
      this.measure(label, startMark, endMark);
      throw error;
    }
  }
}

// Export for use in other modules (ES6 export for Chrome Extension + Node.js test compatibility)
export default PerformanceLogger;
