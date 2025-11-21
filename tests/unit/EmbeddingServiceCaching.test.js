import { EmbeddingService } from '../../services/EmbeddingService.js';

async function runTests() {
  console.log('🧪 Starting EmbeddingService Caching Tests...');
  
  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✅ ${name}`);
      passed++;
    } catch (error) {
      console.error(`❌ ${name}:`, error);
    }
  }

  // Test 1: Basic Caching
  await test('Basic Caching', async () => {
    const text = "Test caching " + Date.now();
    
    // First call
    const start1 = Date.now();
    const emb1 = await EmbeddingService.generateEmbedding(text);
    const time1 = Date.now() - start1;
    
    if (!emb1) throw new Error('Failed to generate embedding');
    
    // Check cache
    const hash = EmbeddingService._hashText(text);
    if (!EmbeddingService.cache.has(hash)) throw new Error('Cache not populated');
    
    // Second call
    const start2 = Date.now();
    const emb2 = await EmbeddingService.generateEmbedding(text);
    const time2 = Date.now() - start2;
    
    if (!emb2) throw new Error('Failed to retrieve cached embedding');
    
    // Verify equality
    for(let i=0; i<emb1.length; i++) {
        if(emb1[i] !== emb2[i]) throw new Error('Cached embedding mismatch');
    }
    
    console.log(`   First call: ${time1}ms, Second call: ${time2}ms`);
  });

  // Test 2: Eviction
  await test('LRU Eviction', async () => {
    // Save original size
    const originalSize = EmbeddingService.maxCacheSize;
    EmbeddingService.maxCacheSize = 2;
    EmbeddingService.cache.clear();
    
    const t1 = "Text 1";
    const t2 = "Text 2";
    const t3 = "Text 3";
    
    await EmbeddingService.generateEmbedding(t1);
    await EmbeddingService.generateEmbedding(t2);
    
    if (EmbeddingService.cache.size !== 2) throw new Error('Cache size should be 2');
    
    // Access t1 to make it MRU
    await EmbeddingService.generateEmbedding(t1);
    
    // Add t3, should evict t2 (LRU)
    await EmbeddingService.generateEmbedding(t3);
    
    const h1 = EmbeddingService._hashText(t1);
    const h2 = EmbeddingService._hashText(t2);
    const h3 = EmbeddingService._hashText(t3);
    
    if (!EmbeddingService.cache.has(h1)) throw new Error('Text 1 should be in cache (MRU)');
    if (EmbeddingService.cache.has(h2)) throw new Error('Text 2 should be evicted (LRU)');
    if (!EmbeddingService.cache.has(h3)) throw new Error('Text 3 should be in cache');
    
    // Restore
    EmbeddingService.maxCacheSize = originalSize;
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
