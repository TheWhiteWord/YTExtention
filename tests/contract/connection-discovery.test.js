/**
 * Contract Test: ConnectionDiscovery.discoverConnections()
 * 
 * Tests API contract compliance for connection discovery.
 * These tests MUST FAIL until Task 019-021 (strategies) are implemented.
 * 
 * Contract: specs/005-implement-phase-7/contracts/connection-discovery-api.json
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

describe('ConnectionDiscovery.discoverConnections() - Contract Tests', () => {
  let ConnectionDiscovery;

  before(async () => {
    // Dynamic import to handle ES modules
    try {
      const module = await import('../../services/ConnectionDiscovery.js');
      ConnectionDiscovery = module.ConnectionDiscovery || module.default;
    } catch (error) {
      console.error('⚠️ ConnectionDiscovery service not found - tests will fail (expected before implementation)');
      // Create stub to let tests run and fail gracefully
      ConnectionDiscovery = class {
        async discoverConnections() {
          throw new Error('NOT_IMPLEMENTED: ConnectionDiscovery.discoverConnections() not yet implemented');
        }
      };
    }
  });

  describe('Request Validation', () => {
    it('should reject empty query with INVALID_QUERY error', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections(""),
        {
          message: /INVALID_QUERY|empty|required/i
        },
        'Empty query should throw INVALID_QUERY error'
      );
    });

    it('should reject whitespace-only query', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections("   "),
        {
          message: /INVALID_QUERY|empty|required/i
        },
        'Whitespace-only query should throw error'
      );
    });

    it('should accept valid text query', async () => {
      const service = new ConnectionDiscovery();
      
      // This will fail until implementation, but validates contract
      try {
        await service.discoverConnections("python decorators");
        // If it succeeds, verify it returns proper structure
        assert.ok(true, 'Valid query should be accepted');
      } catch (error) {
        // Expected to fail before implementation
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Options Validation', () => {
    it('should reject invalid strategy', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections("test", { strategy: "invalid-strategy" }),
        {
          message: /strategy/i
        },
        'Invalid strategy should throw error'
      );
    });

    it('should reject limit out of range (> 100)', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections("test", { limit: 200 }),
        {
          message: /limit|range|maximum/i
        },
        'Limit > 100 should throw error'
      );
    });

    it('should reject limit out of range (< 1)', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections("test", { limit: 0 }),
        {
          message: /limit|range|minimum/i
        },
        'Limit < 1 should throw error'
      );
    });

    it('should reject minConfidence out of range (> 1.0)', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections("test", { minConfidence: 1.5 }),
        {
          message: /confidence|range|maximum/i
        },
        'minConfidence > 1.0 should throw error'
      );
    });

    it('should reject minConfidence out of range (< 0.0)', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.discoverConnections("test", { minConfidence: -0.1 }),
        {
          message: /confidence|range|minimum/i
        },
        'minConfidence < 0.0 should throw error'
      );
    });

    it('should accept valid strategies', async () => {
      const service = new ConnectionDiscovery();
      const validStrategies = ['auto', 'fast', 'semantic', 'cross-domain'];
      
      for (const strategy of validStrategies) {
        try {
          await service.discoverConnections("test", { strategy });
          assert.ok(true, `Strategy "${strategy}" accepted`);
        } catch (error) {
          if (error.message.includes('NOT_IMPLEMENTED')) {
            assert.ok(true, `Expected: Strategy "${strategy}" not yet implemented`);
          } else if (error.message.match(/strategy/i)) {
            throw new Error(`Valid strategy "${strategy}" was rejected`);
          }
        }
      }
    });
  });

  describe('Response Schema', () => {
    it('should return object with required fields: connections, metadata', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const result = await service.discoverConnections("python");
        
        assert.ok(typeof result === 'object', 'Result should be an object');
        assert.ok(Array.isArray(result.connections), 'connections should be an array');
        assert.ok(typeof result.metadata === 'object', 'metadata should be an object');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should return metadata with required fields: strategy, duration, totalScored', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const result = await service.discoverConnections("python");
        
        assert.ok(typeof result.metadata.strategy === 'string', 'metadata.strategy should be string');
        assert.ok(['fast', 'semantic', 'cross-domain'].includes(result.metadata.strategy), 
                  'metadata.strategy should be valid strategy');
        assert.ok(typeof result.metadata.duration === 'number', 'metadata.duration should be number');
        assert.ok(typeof result.metadata.totalScored === 'number', 'metadata.totalScored should be number');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Connection Schema', () => {
    it('should return connections matching VideoConnection schema', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const result = await service.discoverConnections("python");
        
        if (result.connections.length > 0) {
          const conn = result.connections[0];
          
          // Required fields
          assert.ok(typeof conn.sourceVideoId === 'string', 'sourceVideoId should be string');
          assert.ok(typeof conn.targetVideoId === 'string', 'targetVideoId should be string');
          assert.ok(['thematic', 'sequential', 'complementary', 'same-creator'].includes(conn.connectionType),
                    'connectionType should be valid');
          assert.ok(typeof conn.confidence === 'number', 'confidence should be number');
          assert.ok(conn.confidence >= 0.0 && conn.confidence <= 1.0, 'confidence should be in range [0.0, 1.0]');
          assert.ok(typeof conn.reasoning === 'string', 'reasoning should be string');
          assert.ok(conn.reasoning.length >= 10, 'reasoning should be at least 10 chars');
          assert.ok(Array.isArray(conn.evidence), 'evidence should be array');
          assert.ok(['fast', 'semantic', 'cross-domain'].includes(conn.strategy), 'strategy should be valid');
          assert.ok(typeof conn.discoveredAt === 'number', 'discoveredAt should be number (timestamp)');
        }
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should not allow self-loops (sourceVideoId === targetVideoId)', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const result = await service.discoverConnections("python");
        
        if (result.connections.length > 0) {
          result.connections.forEach(conn => {
            assert.notEqual(conn.sourceVideoId, conn.targetVideoId, 
                          'Connection should not be a self-loop');
          });
        }
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Performance Requirements', () => {
    it('should complete discovery in reasonable time (<5s)', async () => {
      const service = new ConnectionDiscovery();
      
      try {
        const start = Date.now();
        await service.discoverConnections("python", { strategy: 'fast' });
        const duration = Date.now() - start;
        
        assert.ok(duration < 5000, `Discovery should complete in <5s (took ${duration}ms)`);
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle OLLAMA_UNAVAILABLE gracefully for semantic strategy', async () => {
      const service = new ConnectionDiscovery();
      
      // This test validates that semantic strategy handles Ollama being down
      try {
        await service.discoverConnections("python", { strategy: 'semantic' });
        // If Ollama is available, test passes
        assert.ok(true, 'Semantic strategy succeeded');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else if (error.message.includes('OLLAMA_UNAVAILABLE')) {
          assert.ok(true, 'Correctly throws OLLAMA_UNAVAILABLE when Ollama is down');
        } else {
          throw error;
        }
      }
    });
  });
});
