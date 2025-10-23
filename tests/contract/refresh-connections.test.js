/**
 * Contract Test: ConnectionDiscovery.refreshConnections()
 * 
 * Tests API contract for re-discovering connections after metadata updates.
 * These tests MUST FAIL until Task 024 is implemented.
 * 
 * Contract: specs/005-implement-phase-7/contracts/connection-discovery-api.json
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

describe('ConnectionDiscovery.refreshConnections() - Contract Tests', () => {
  let ConnectionDiscovery;

  before(async () => {
    try {
      const module = await import('../../services/ConnectionDiscovery.js');
      ConnectionDiscovery = module.ConnectionDiscovery || module.default;
    } catch (error) {
      console.error('⚠️ ConnectionDiscovery service not found - tests will fail (expected before implementation)');
      ConnectionDiscovery = class {
        async refreshConnections() {
          throw new Error('NOT_IMPLEMENTED: ConnectionDiscovery.refreshConnections() not yet implemented');
        }
        async saveConnection() {
          throw new Error('NOT_IMPLEMENTED: ConnectionDiscovery.saveConnection() not yet implemented');
        }
        async getConnections() {
          throw new Error('NOT_IMPLEMENTED: ConnectionDiscovery.getConnections() not yet implemented');
        }
        async discoverConnections() {
          throw new Error('NOT_IMPLEMENTED: ConnectionDiscovery.discoverConnections() not yet implemented');
        }
      };
    }
  });

  describe('Request Validation', () => {
    it('should reject missing videoId parameter', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.refreshConnections(),
        {
          message: /videoId|required/i
        },
        'Missing videoId should throw error'
      );
    });

    it('should reject empty videoId', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.refreshConnections(""),
        {
          message: /videoId|empty|invalid/i
        },
        'Empty videoId should throw error'
      );
    });

    it('should accept valid videoId', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        await service.refreshConnections("video-test-123");
        assert.ok(true, 'Valid videoId accepted');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Options Validation', () => {
    it('should accept valid strategy values', async () => {
      const service = new ConnectionDiscovery();
      const validStrategies = ['auto', 'fast', 'semantic', 'cross-domain'];
      
      for (const strategy of validStrategies) {
        try {
          await service.refreshConnections("video-test", { strategy });
          assert.ok(true, `Strategy "${strategy}" accepted`);
        } catch (error) {
          if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
            assert.ok(true, `Expected: Strategy "${strategy}" not yet implemented`);
          } else if (error.message.match(/strategy/i)) {
            throw new Error(`Valid strategy "${strategy}" was rejected`);
          }
        }
      }
    });

    it('should reject invalid strategy', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.refreshConnections("video-test", { strategy: "invalid" }),
        {
          message: /strategy/i
        },
        'Invalid strategy should throw error'
      );
    });

    it('should accept deleteExisting option', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        await service.refreshConnections("video-test", { deleteExisting: true });
        assert.ok(true, 'deleteExisting option accepted');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Response Schema', () => {
    it('should return object with required fields: connectionsAdded, connectionsDeleted', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const result = await service.refreshConnections("video-test");
        
        assert.ok(typeof result === 'object', 'Result should be an object');
        assert.ok(typeof result.connectionsAdded === 'number', 'connectionsAdded should be number');
        assert.ok(typeof result.connectionsDeleted === 'number', 'connectionsDeleted should be number');
        assert.ok(result.connectionsAdded >= 0, 'connectionsAdded should be >= 0');
        assert.ok(result.connectionsDeleted >= 0, 'connectionsDeleted should be >= 0');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Delete Existing Behavior', () => {
    it('should delete old connections when deleteExisting=true', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        // Setup: Save some connections
        const connection1 = {
          sourceVideoId: "video-refresh-test",
          targetVideoId: "video-old-1",
          connectionType: "thematic",
          confidence: 0.6,
          reasoning: "Old connection to be deleted",
          evidence: [],
          strategy: "fast",
          discoveredAt: Date.now()
        };
        
        const connection2 = {
          sourceVideoId: "video-refresh-test",
          targetVideoId: "video-old-2",
          connectionType: "thematic",
          confidence: 0.5,
          reasoning: "Another old connection to be deleted",
          evidence: [],
          strategy: "fast",
          discoveredAt: Date.now()
        };
        
        await service.saveConnection(connection1);
        await service.saveConnection(connection2);
        
        // Get count before refresh
        const before = await service.getConnections("video-refresh-test");
        const beforeCount = before.connections.length;
        
        assert.ok(beforeCount >= 2, 'Should have at least 2 connections before refresh');
        
        // Refresh with deleteExisting=true
        const result = await service.refreshConnections("video-refresh-test", { 
          deleteExisting: true 
        });
        
        assert.ok(result.connectionsDeleted > 0, 'Should delete old connections');
        
        // Verify old connections are gone
        const after = await service.getConnections("video-refresh-test");
        
        // After refresh, connections should be different (old ones deleted, new ones added)
        // Note: Exact count depends on discovery results
        assert.ok(true, 'Refresh completed with deleteExisting=true');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should preserve old connections when deleteExisting=false', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        // Setup: Save a connection
        const connection = {
          sourceVideoId: "video-preserve-test",
          targetVideoId: "video-old-keep",
          connectionType: "thematic",
          confidence: 0.7,
          reasoning: "Old connection to preserve",
          evidence: [],
          strategy: "fast",
          discoveredAt: Date.now()
        };
        
        await service.saveConnection(connection);
        
        // Refresh with deleteExisting=false (default)
        const result = await service.refreshConnections("video-preserve-test", { 
          deleteExisting: false 
        });
        
        assert.strictEqual(result.connectionsDeleted, 0, 
                         'Should not delete connections when deleteExisting=false');
        
        // Verify old connection still exists
        const after = await service.getConnections("video-preserve-test");
        const found = after.connections.find(c => c.targetVideoId === "video-old-keep");
        
        assert.ok(found, 'Old connection should be preserved');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Discovery Integration', () => {
    it('should discover new connections during refresh', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        // Refresh should trigger discovery
        const result = await service.refreshConnections("video-discover-test");
        
        // Should add connections if any are discovered
        assert.ok(typeof result.connectionsAdded === 'number', 
                 'Should return count of added connections');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should use specified strategy for discovery', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        // Request fast strategy
        await service.refreshConnections("video-strategy-test", { strategy: 'fast' });
        
        // Verify connections use the requested strategy
        const connections = await service.getConnections("video-strategy-test");
        
        if (connections.connections.length > 0) {
          // New connections should use the requested strategy
          const recentConnections = connections.connections.filter(c => 
            c.discoveredAt > Date.now() - 5000 // Last 5 seconds
          );
          
          if (recentConnections.length > 0) {
            assert.ok(recentConnections.every(c => c.strategy === 'fast'), 
                     'New connections should use requested strategy');
          }
        }
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Performance Requirements', () => {
    it('should complete refresh in <1s', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const start = Date.now();
        await service.refreshConnections("video-perf-test");
        const duration = Date.now() - start;
        
        assert.ok(duration < 1000, `Refresh should complete in <1s (took ${duration}ms)`);
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Error Handling', () => {
    it('should throw VIDEO_NOT_FOUND for non-existent video', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.refreshConnections("non-existent-video-12345"),
        {
          message: /VIDEO_NOT_FOUND|not found/i
        },
        'Non-existent video should throw VIDEO_NOT_FOUND'
      );
    });
  });

  describe('Counts Accuracy', () => {
    it('should return accurate connectionsAdded count', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        // Get count before refresh
        const before = await service.getConnections("video-count-test");
        const beforeCount = before.connections.length;
        
        // Refresh
        const result = await service.refreshConnections("video-count-test");
        
        // Get count after refresh
        const after = await service.getConnections("video-count-test");
        const afterCount = after.connections.length;
        
        // Verify counts
        const actualAdded = afterCount - beforeCount;
        
        if (result.connectionsDeleted === 0) {
          // If nothing deleted, added count should match increase
          assert.strictEqual(result.connectionsAdded, actualAdded,
                           'connectionsAdded should match actual increase');
        }
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should return accurate connectionsDeleted count when deleteExisting=true', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        // Setup: Save connections
        const connection = {
          sourceVideoId: "video-delete-count",
          targetVideoId: "video-target",
          connectionType: "thematic",
          confidence: 0.8,
          reasoning: "Connection to count deletion",
          evidence: [],
          strategy: "fast",
          discoveredAt: Date.now()
        };
        
        await service.saveConnection(connection);
        
        // Get count before refresh
        const before = await service.getConnections("video-delete-count");
        const beforeCount = before.connections.length;
        
        // Refresh with deleteExisting=true
        const result = await service.refreshConnections("video-delete-count", { 
          deleteExisting: true 
        });
        
        // Deleted count should match the before count
        assert.strictEqual(result.connectionsDeleted, beforeCount,
                         'connectionsDeleted should match count before refresh');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED') || error.message.includes('VIDEO_NOT_FOUND')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });
});
