/**
 * SaveWorkflowLogger - Centralized logging for the save video workflow
 * 
 * Provides simplified, scannable console output with:
 * - Emoji prefixes for visual scanning
 * - Collapsible groups for detailed operations
 * - Log level filtering (ERROR, WARN, INFO, DEBUG)
 * - Consistent formatting across save workflow
 * 
 * @example
 * const logger = new SaveWorkflowLogger('background');
 * logger.group('📊 Save Video Workflow');
 * logger.info('✅', 'Entry saved successfully', { videoEntryId: 'abc123' });
 * logger.groupEnd();
 */

export class SaveWorkflowLogger {
  /**
   * Log levels in order of severity
   * @type {Object}
   */
  static LEVELS = {
    ERROR: 0,
    WARN: 1,
    INFO: 2,
    DEBUG: 3
  };

  /**
   * Standard emoji prefixes for different log types
   * @type {Object}
   */
  static EMOJIS = {
    DATA: '📊',
    PROCESSING: '🔄',
    SUCCESS: '✅',
    ERROR: '❌',
    VALIDATION: '🔍',
    WARNING: '⚠️'
  };

  /**
   * Create a new logger instance
   * @param {string} context - Logger context (e.g., 'background', 'sidepanel')
   * @param {string} level - Initial log level ('ERROR', 'WARN', 'INFO', 'DEBUG')
   */
  constructor(context = 'save-workflow', level = 'INFO') {
    this.context = context;
    this.setLogLevel(level);
    this.groupDepth = 0;
  }

  /**
   * Set the current log level
   * @param {string} level - Log level name
   */
  setLogLevel(level) {
    const upperLevel = level.toUpperCase();
    if (!(upperLevel in SaveWorkflowLogger.LEVELS)) {
      console.warn(`Invalid log level: ${level}, defaulting to INFO`);
      this.level = SaveWorkflowLogger.LEVELS.INFO;
      return;
    }
    this.level = SaveWorkflowLogger.LEVELS[upperLevel];
  }

  /**
   * Get current log level name
   * @returns {string}
   */
  getLogLevel() {
    return Object.keys(SaveWorkflowLogger.LEVELS).find(
      key => SaveWorkflowLogger.LEVELS[key] === this.level
    );
  }

  /**
   * Check if a log level should be output
   * @private
   * @param {number} messageLevel - Level of the message
   * @returns {boolean}
   */
  _shouldLog(messageLevel) {
    return messageLevel <= this.level;
  }

  /**
   * Format a log message with context
   * @private
   * @param {string} emoji - Emoji prefix
   * @param {string} message - Log message
   * @returns {string}
   */
  _formatMessage(emoji, message) {
    return `${emoji} [${this.context.toUpperCase()}] ${message}`;
  }

  /**
   * Log an error (always shown)
   * @param {string} emoji - Emoji prefix (default: ❌)
   * @param {string} message - Error message
   * @param {*} data - Optional data to log
   */
  error(emoji, message, data = null) {
    if (!this._shouldLog(SaveWorkflowLogger.LEVELS.ERROR)) return;
    
    const formattedMsg = this._formatMessage(emoji || SaveWorkflowLogger.EMOJIS.ERROR, message);
    if (data) {
      console.error(formattedMsg, data);
    } else {
      console.error(formattedMsg);
    }
  }

  /**
   * Log a warning (always shown)
   * @param {string} emoji - Emoji prefix (default: ⚠️)
   * @param {string} message - Warning message
   * @param {*} data - Optional data to log
   */
  warn(emoji, message, data = null) {
    if (!this._shouldLog(SaveWorkflowLogger.LEVELS.WARN)) return;
    
    const formattedMsg = this._formatMessage(emoji || SaveWorkflowLogger.EMOJIS.WARNING, message);
    if (data) {
      console.warn(formattedMsg, data);
    } else {
      console.warn(formattedMsg);
    }
  }

  /**
   * Log an info message (shown at INFO level and above)
   * @param {string} emoji - Emoji prefix
   * @param {string} message - Info message
   * @param {*} data - Optional data to log
   */
  info(emoji, message, data = null) {
    if (!this._shouldLog(SaveWorkflowLogger.LEVELS.INFO)) return;
    
    const formattedMsg = this._formatMessage(emoji, message);
    if (data) {
      console.log(formattedMsg, data);
    } else {
      console.log(formattedMsg);
    }
  }

  /**
   * Log a debug message (only shown at DEBUG level)
   * @param {string} emoji - Emoji prefix
   * @param {string} message - Debug message
   * @param {*} data - Optional data to log
   */
  debug(emoji, message, data = null) {
    if (!this._shouldLog(SaveWorkflowLogger.LEVELS.DEBUG)) return;
    
    const formattedMsg = this._formatMessage(emoji, message);
    if (data) {
      console.log(formattedMsg, data);
    } else {
      console.log(formattedMsg);
    }
  }

  /**
   * Log a success message
   * @param {string} message - Success message
   * @param {*} data - Optional data to log
   */
  success(message, data = null) {
    this.info(SaveWorkflowLogger.EMOJIS.SUCCESS, message, data);
  }

  /**
   * Start a collapsible log group
   * @param {string} title - Group title (should include emoji)
   * @param {string} level - Minimum level to show group ('INFO' or 'DEBUG')
   */
  group(title, level = 'INFO') {
    const groupLevel = SaveWorkflowLogger.LEVELS[level.toUpperCase()] || SaveWorkflowLogger.LEVELS.INFO;
    
    if (!this._shouldLog(groupLevel)) return;
    
    console.group(title);
    this.groupDepth++;
  }

  /**
   * Start a collapsed log group
   * @param {string} title - Group title (should include emoji)
   * @param {string} level - Minimum level to show group ('INFO' or 'DEBUG')
   */
  groupCollapsed(title, level = 'INFO') {
    const groupLevel = SaveWorkflowLogger.LEVELS[level.toUpperCase()] || SaveWorkflowLogger.LEVELS.INFO;
    
    if (!this._shouldLog(groupLevel)) return;
    
    console.groupCollapsed(title);
    this.groupDepth++;
  }

  /**
   * End the current log group
   */
  groupEnd() {
    if (this.groupDepth > 0) {
      console.groupEnd();
      this.groupDepth--;
    }
  }

  /**
   * End all open log groups
   */
  groupEndAll() {
    while (this.groupDepth > 0) {
      console.groupEnd();
      this.groupDepth--;
    }
  }
}
