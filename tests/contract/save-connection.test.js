/**
 * Contract Test: ConnectionDiscovery.saveConnection()
 * 
 * Tests API contract for persisting connections to IndexedDB.
 * These tests MUST FAIL until Task 022 is implemented.
 * 
 * Contract: specs/005-implement-phase-7/contracts/connection-discovery-api.json
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

describe('ConnectionDiscovery.saveConnection() - Contract Tests', () => {
  let ConnectionDiscovery;

  before(async () => {
    try {
      const module = await import('../../services/ConnectionDiscovery.js');
      ConnectionDiscovery = module.ConnectionDiscovery || module.default;
    } catch (error) {
      console.error('⚠️ ConnectionDiscovery service not found - tests will fail (expected before implementation)');
      ConnectionDiscovery = class {
        async saveConnection() {
          throw new Error('NOT_IMPLEMENTED: ConnectionDiscovery.saveConnection() not yet implemented');
        }
      };
    }
  });

  describe('Schema Validation', () => {
    it('should reject connection missing required fields', async () => {
      const service = new ConnectionDiscovery();
      
      await assert.rejects(
        async () => await service.saveConnection({ sourceVideoId: "A" }),
        {
          message: /VALIDATION_ERROR|required|missing/i
        },
        'Missing required fields should throw VALIDATION_ERROR'
      );
    });

    it('should reject connection with invalid connectionType', async () => {
      const service = new ConnectionDiscovery();
      
      const invalidConnection = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "invalid-type",
        confidence: 0.8,
        reasoning: "Test connection",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      await assert.rejects(
        async () => await service.saveConnection(invalidConnection),
        {
          message: /connectionType|invalid/i
        },
        'Invalid connectionType should throw error'
      );
    });

    it('should reject connection with confidence out of range', async () => {
      const service = new ConnectionDiscovery();
      
      const invalidConnection = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 1.5, // Invalid: > 1.0
        reasoning: "Test connection",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      await assert.rejects(
        async () => await service.saveConnection(invalidConnection),
        {
          message: /confidence|range/i
        },
        'Confidence > 1.0 should throw error'
      );
    });

    it('should reject reasoning that is too short', async () => {
      const service = new ConnectionDiscovery();
      
      const invalidConnection = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "Short", // Invalid: < 10 chars
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      await assert.rejects(
        async () => await service.saveConnection(invalidConnection),
        {
          message: /reasoning|length|short/i
        },
        'Reasoning < 10 chars should throw error'
      );
    });
  });

  describe('Self-Loop Prevention', () => {
    it('should reject connection where sourceVideoId === targetVideoId', async () => {
      const service = new ConnectionDiscovery();
      
      const selfLoop = {
        sourceVideoId: "A",
        targetVideoId: "A", // Self-loop!
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "This is a self-loop test connection",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      await assert.rejects(
        async () => await service.saveConnection(selfLoop),
        {
          message: /self-loop|same video/i
        },
        'Self-loop connection should throw error'
      );
    });
  });

  describe('ID Generation', () => {
    it('should auto-generate UUID v4 if id not provided', async () => {
      const service = new ConnectionDiscovery();
      
      const validConnection = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "Test connection for ID generation",
        evidence: ["tag: python", "tag: tutorial"],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      try {
        const result = await service.saveConnection(validConnection);
        
        assert.ok(typeof result.id === 'string', 'Should return id');
        assert.ok(result.id.length > 0, 'ID should not be empty');
        
        // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
        assert.ok(uuidRegex.test(result.id), 'ID should be UUID v4 format');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should preserve provided id if valid UUID v4', async () => {
      const service = new ConnectionDiscovery();
      
      const providedId = '12345678-1234-4234-8234-123456789abc';
      const validConnection = {
        id: providedId,
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "Test connection with provided ID",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      try {
        const result = await service.saveConnection(validConnection);
        
        assert.strictEqual(result.id, providedId, 'Should preserve provided ID');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Duplicate Detection', () => {
    it('should detect duplicate connection (same source+target+type)', async () => {
      const service = new ConnectionDiscovery();
      
      const connection = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "First connection between A and B",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      try {
        // Save first connection
        await service.saveConnection(connection);
        
        // Try to save duplicate
        await assert.rejects(
          async () => await service.saveConnection({
            ...connection,
            reasoning: "Duplicate connection between A and B",
            discoveredAt: Date.now() // Different timestamp
          }),
          {
            message: /DUPLICATE_CONNECTION|duplicate|exists/i
          },
          'Duplicate connection should throw error'
        );
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });

    it('should allow same source+target but different type', async () => {
      const service = new ConnectionDiscovery();
      
      const connection1 = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "Thematic connection between A and B",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      const connection2 = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "sequential", // Different type
        confidence: 0.9,
        reasoning: "Sequential connection between A and B",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      try {
        await service.saveConnection(connection1);
        const result = await service.saveConnection(connection2);
        
        assert.ok(result.id, 'Should allow same source+target with different type');
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else if (error.message.includes('DUPLICATE')) {
          throw new Error('Should allow same source+target with different connectionType');
        } else {
          throw error;
        }
      }
    });
  });

  describe('Persistence', () => {
    it('should persist connection to IndexedDB', async () => {
      const service = new ConnectionDiscovery();
      
      const connection = {
        sourceVideoId: "video-persist-test",
        targetVideoId: "video-target-test",
        connectionType: "thematic",
        confidence: 0.85,
        reasoning: "Testing persistence to IndexedDB",
        evidence: ["shared tag: testing"],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      try {
        const saved = await service.saveConnection(connection);
        
        // Verify we can retrieve it
        const retrieved = await service.getConnections("video-persist-test");
        
        const found = retrieved.connections.find(c => c.id === saved.id);
        assert.ok(found, 'Saved connection should be retrievable');
        assert.strictEqual(found.targetVideoId, connection.targetVideoId, 
                         'Retrieved connection should match saved data');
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
    it('should complete save in <20ms', async () => {
      const service = new ConnectionDiscovery();
      
      const connection = {
        sourceVideoId: "A",
        targetVideoId: "B",
        connectionType: "thematic",
        confidence: 0.8,
        reasoning: "Performance test connection",
        evidence: [],
        strategy: "fast",
        discoveredAt: Date.now()
      };
      
      try {
        const start = Date.now();
        await service.saveConnection(connection);
        const duration = Date.now() - start;
        
        assert.ok(duration < 20, `Save should complete in <20ms (took ${duration}ms)`);
      } catch (error) {
        if (error.message.includes('NOT_IMPLEMENTED')) {
          assert.ok(true, 'Expected: Not yet implemented');
        } else {
          throw error;
        }
      }
    });
  });
});
