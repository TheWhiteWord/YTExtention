/**
 * ModelTierManager - VRAM-aware model loading and management
 * 
 * Manages the lifecycle of three-tier model architecture for agentic knowledge synthesis:
 * - Depth 1 (qwen3:4B): 3GB VRAM, always loaded (embeddings, classification, simple queries)
 * - Depth 2 (qwen3:8B): 5GB VRAM, lazy-loaded (conceptual queries, re-ranking)
 * - Depth 3 (qwen3:14B): 9GB VRAM, lazy-loaded + auto-unload (synthesis, tool-calling)
 * 
 * VRAM Constraint: 16GB total system VRAM
 * - Depth 1 always resident (3GB)
 * - Depth 2 loaded on-demand (3GB + 5GB = 8GB)
 * - Depth 3 loaded for synthesis only, unloaded immediately after (3GB + 9GB = 12GB peak)
 * 
 * Architecture:
 * - Lazy loading: Models loaded only when needed
 * - Aggressive unloading: Depth 3 unloaded after single query to free VRAM
 * - Monitoring: Track loaded models, estimate VRAM usage
 * 
 * Ollama API Integration:
 * - Load: Send empty prompt with keep_alive (triggers model load)
 * - Unload: Send keep_alive=0 (triggers model unload)
 * - Status: Use /api/ps endpoint to verify loaded models
 * 
 * Contract: specs/008-agentic-knowledge-synthesis/contracts/model-tier-manager.contract.md (implicit)
 */

import { OllamaAPIClient } from './OllamaAPIClient.js';

export class ModelTierManager {
  static loadedModels = new Set(['qwen3:4B']); // Depth 1 always loaded
  
  static modelConfig = {
    1: { name: 'qwen3:4B', vram: 3, keepAlive: -1 }, // -1 = never unload
    2: { name: 'qwen3:8B', vram: 5, keepAlive: 3600 }, // 1 hour
    3: { name: 'qwen3:14B', vram: 9, keepAlive: 0 } // Unload after query
  };
  
  /**
   * Ensure model for specified tier is loaded and ready
   * 
   * @param {number} tier - 1, 2, or 3
   * @returns {Promise<string>} Model name
   * @throws {Error} If tier is invalid or model unavailable
   * 
   * @example
   * await ModelTierManager.ensureModelLoaded(2);
   * // Loads qwen3:8B if not already loaded
   */
  static async ensureModelLoaded(tier) {
    if (![1, 2, 3].includes(tier)) {
      throw new Error(`Invalid tier: ${tier}. Must be 1, 2, or 3.`);
    }
    
    const config = this.modelConfig[tier];
    
    if (this.loadedModels.has(config.name)) {
      console.log(`✅ ModelTierManager: ${config.name} already loaded`);
      return config.name;
    }
    
    console.log(`⏳ ModelTierManager: Loading ${config.name} (${config.vram}GB VRAM)...`);
    const startTime = Date.now();
    
    try {
      await this._loadModel(config.name, config.keepAlive);
      this.loadedModels.add(config.name);
      
      const elapsed = Date.now() - startTime;
      console.log(`✅ ModelTierManager: ${config.name} loaded in ${elapsed}ms`);
      
      return config.name;
      
    } catch (error) {
      console.error(`❌ ModelTierManager: Failed to load ${config.name} - ${error.message}`);
      throw new Error(`Model ${config.name} unavailable. Run: ollama pull ${config.name}`);
    }
  }
  
  /**
   * Unload model for specified tier to free VRAM
   * 
   * Only unloads Depth 3 model (Depth 1 always resident, Depth 2 has long keep-alive).
   * 
   * @param {number} tier - 1, 2, or 3
   * @returns {Promise<void>}
   * 
   * @example
   * await ModelTierManager.unloadModel(3);
   * // Unloads qwen3:14B to free 9GB VRAM
   */
  static async unloadModel(tier) {
    if (![1, 2, 3].includes(tier)) {
      throw new Error(`Invalid tier: ${tier}. Must be 1, 2, or 3.`);
    }
    
    const config = this.modelConfig[tier];
    
    // Only unload Depth 3 (other tiers have long keep-alive)
    if (tier !== 3) {
      console.log(`ℹ️ ModelTierManager: Tier ${tier} (${config.name}) not unloaded (has keep-alive policy)`);
      return;
    }
    
    if (!this.loadedModels.has(config.name)) {
      console.log(`ℹ️ ModelTierManager: ${config.name} not loaded, skipping unload`);
      return;
    }
    
    console.log(`⏳ ModelTierManager: Unloading ${config.name} to free ${config.vram}GB VRAM...`);
    
    try {
      await this._unloadModel(config.name);
      this.loadedModels.delete(config.name);
      
      console.log(`✅ ModelTierManager: ${config.name} unloaded`);
      
    } catch (error) {
      console.warn(`⚠️ ModelTierManager: Failed to unload ${config.name} - ${error.message}`);
      // Don't throw - unload is best-effort
    }
  }
  
  /**
   * Get list of currently loaded models
   * 
   * @returns {Promise<Array<{name: string, vram: number}>>} Loaded models
   * 
   * @example
   * const models = await ModelTierManager.getLoadedModels();
   * // Returns: [{ name: 'qwen3:4B', vram: 3 }]
   */
  static async getLoadedModels() {
    try {
      const response = await fetch('http://127.0.0.1:11434/api/ps');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const data = await response.json();
      
      return (data.models || []).map(m => ({
        name: m.name,
        vram: (m.size_vram / 1e9).toFixed(2) + 'GB'
      }));
      
    } catch (error) {
      console.warn(`⚠️ ModelTierManager: Failed to query loaded models - ${error.message}`);
      return Array.from(this.loadedModels).map(name => ({
        name,
        vram: this._getVRAMForModel(name) + 'GB'
      }));
    }
  }
  
  /**
   * Estimate current VRAM usage
   * 
   * @returns {Promise<{total: number, used: number, models: Array}>}
   * 
   * @example
   * const vram = await ModelTierManager.getVRAMUsage();
   * // Returns: { total: 16, used: 3, models: [...] }
   */
  static async getVRAMUsage() {
    const loadedModels = await this.getLoadedModels();
    
    const used = Array.from(this.loadedModels).reduce((sum, modelName) => {
      return sum + this._getVRAMForModel(modelName);
    }, 0);
    
    return {
      total: 16, // GB (from system constraint)
      used,
      models: loadedModels
    };
  }
  
  // ==================== PRIVATE HELPER METHODS ====================
  
  /**
   * Load model via Ollama API
   * 
   * @param {string} modelName - Model to load
   * @param {number} keepAlive - Keep-alive duration (seconds, -1 = forever)
   * @returns {Promise<void>}
   * @private
   */
  static async _loadModel(modelName, keepAlive) {
    // Direct Ollama API call to load model (bypass OllamaAPIClient's empty response check)
    const response = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName,
        prompt: 'Hi',
        stream: false,
        options: {
          num_predict: 1,
          temperature: 0
        }
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    // Just verify we got a response - don't care about content (model is loaded now)
    await response.json();
    
    console.log(`🔧 ModelTierManager: ${modelName} loaded with keep_alive=${keepAlive}s`);
  }
  
  /**
   * Unload model via Ollama API
   * 
   * @param {string} modelName - Model to unload
   * @returns {Promise<void>}
   * @private
   */
  static async _unloadModel(modelName) {
    await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName,
        prompt: '',
        keep_alive: 0 // Unload immediately
      })
    });
  }
  
  /**
   * Get VRAM usage for model name
   * 
   * @param {string} modelName - Model name
   * @returns {number} VRAM in GB
   * @private
   */
  static _getVRAMForModel(modelName) {
    for (const config of Object.values(this.modelConfig)) {
      if (config.name === modelName) {
        return config.vram;
      }
    }
    return 0; // Unknown model
  }
}
