// ============================================================================
// MAIN INTEGRATION FILE - HYBRID EMBEDDING SYSTEM
// Replace your existing main.js with this
// ============================================================================

import {
  ProductEmbeddingPipeline,
  formatForVectorDB
} from './hybrid-embedding-system.js';

// Import your product data
// import data_1 from '../ai/json/json.js';

// ============================================================================
// SAMPLE DATA (Replace with your actual import)
// ============================================================================

const sampleProductData = {
  "product_id": "PAMP-89064-L",
  "parent_sku": "PAMP-ACTIVE-L",
  "title": "Pampers Active Baby Diapers Large (L) - 64 Count",
  "brand": "Pampers",
  "thumbnail": "https://example.com/img/pampers-l-64-thumb.jpg",
  "categories": ["Baby Care", "Diapers", "Newborn & Infant"],
  "tags": ["best-seller", "leak-proof", "12-hour-protection", "dermatologically-tested"],
  "description": {
    "short": "India's #1 diaper with 3 Extra Absorb Channels for up to 100% leakproof nights",
    "html": "<p>Pampers Active Baby diapers provide up to 12 hours of dryness with triple-layer protection.</p>"
  },
  "images": [
    "https://example.com/img/pampers-l-64-1.jpg",
    "https://example.com/img/pampers-l-64-2.jpg"
  ],
  "highlights": [
    "12-Hour Leak Protection",
    "3 Extra Absorb Channels",
    "Wetness Indicator",
    "Soft Cotton-Like Material"
  ],
  "specifications": {
    "material": "Super Absorbent Polymer",
    "origin": "India",
    "hsn": "96190010",
    "shelf_life": "36 Months"
  },
  "attributes": {
    "age_group": "9-14 kg",
    "gender": "Unisex",
    "fragrance": "Unscented"
  },
  "default_variant": {
    "variant_id": "PAMP-89064-L-V1",
    "sku": "PAMP-L64-2025",
    "price": {
      "mrp": 1499,
      "selling": 999,
      "discount_percent": 33,
      "currency": "INR"
    },
    "stock_status": "IN_STOCK"
  },
  "variants": [
    {
      "variant_id": "PAMP-89064-L-V1",
      "options": { "size": "L", "pack_size": "64 Count" },
      "price": { "mrp": 1499, "selling": 999 },
      "stock": { "status": "IN_STOCK", "quantity": 842 }
    }
  ],
  "rating": {
    "avg": 4.6,
    "rating_count": 34219,
    "review_count": 7892
  },
  "delivery": {
    "cod": true,
    "delivery_days": "1–4 Days",
    "return_policy": "10-day return"
  },
  "flags": {
    "is_active": true,
    "is_listable": true,
    "is_featured": true,
    "is_cod_available": true
  },
  "timestamps": {
    "created_at": "2024-12-01T00:00:00Z",
    "updated_at": "2025-11-22T15:00:00Z"
  }
};

// ============================================================================
// CONFIGURATION
// ============================================================================

const CONFIG = {
  // Ollama LLM settings
  llm: {
    endpoint: 'http://localhost:11434/api/generate',
    model: 'llama3.1:latest',
    temperature: 0.3,
    maxRetries: 3,
    timeout: 30000
  },
  
  // Categorization settings
  categorization: {
    useAI: true,           // Use AI for undecided keys (recommended)
    cacheSize: 100,        // Cache up to 100 product schemas
    debugMode: false       // Set true for detailed logs
  },
  
  // Pipeline settings
  pipeline: {
    debugMode: true        // Set true to see processing details
  },
  
  // Vector DB settings
  vectorDB: {
    storeId: 'shopify_store_123',
    namespace: 'products',
    includeTimestamp: true
  }
};

// ============================================================================
// INITIALIZE PIPELINE (Singleton)
// ============================================================================

let pipelineInstance = null;

function initializePipeline(config = CONFIG) {
  if (!pipelineInstance) {
    pipelineInstance = new ProductEmbeddingPipeline({
      llm: config.llm,
      categorization: config.categorization,
      debugMode: config.pipeline.debugMode
    });
    console.log('✅ Pipeline initialized');
  }
  return pipelineInstance;
}

// ============================================================================
// SINGLE PRODUCT PROCESSING
// ============================================================================

async function processSingleProduct(productData, options = {}) {
  const pipeline = initializePipeline();
  
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║  PROCESSING SINGLE PRODUCT                             ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  
  try {
    // Step 1: Process with hybrid engine
    const result = await pipeline.processProduct(productData, options);
    
    if (!result.success) {
      throw new Error(result.error);
    }
    
    // Step 2: Format for vector DB
    const dbPayload = formatForVectorDB(result, {
      storeId: CONFIG.vectorDB.storeId,
      namespace: CONFIG.vectorDB.namespace,
      includeTimestamp: CONFIG.vectorDB.includeTimestamp
    });
    
    // Step 3: Display results
    console.log('\n✅ PROCESSING COMPLETE!\n');
    
    console.log('📊 SUMMARY:');
    console.log('─'.repeat(60));
    console.log(`Product ID:        ${result.productId}`);
    console.log(`Source:            ${result.categorization.source}`);
    console.log(`Processing Time:   ${result.stats.duration}ms`);
    console.log(`Embedding Length:  ${result.stats.embeddingLength} chars`);
    console.log(`Filter Fields:     ${result.stats.filterCount}`);
    console.log('─'.repeat(60));
    
    console.log('\n📝 EMBEDDING TEXT (preview):');
    console.log(result.embeddingText.substring(0, 400) + '...\n');
    
    console.log('🔍 FILTER METADATA (sample):');
    const metadataKeys = Object.keys(result.filterMetadata);
    console.log(JSON.stringify(
      Object.fromEntries(
        metadataKeys.slice(0, 10).map(k => [k, result.filterMetadata[k]])
      ),
      null, 
      2
    ));
    if (metadataKeys.length > 10) {
      console.log(`   ... and ${metadataKeys.length - 10} more fields`);
    }
    
    console.log('\n💾 READY FOR VECTOR DB:');
    console.log(`   ID:        ${dbPayload.id}`);
    console.log(`   Namespace: ${dbPayload.namespace}`);
    console.log(`   Text:      ${dbPayload.textToEmbed.length} chars`);
    console.log(`   Metadata:  ${Object.keys(dbPayload.metadata).length} fields`);
    
    return dbPayload;
    
  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    throw error;
  }
}

// ============================================================================
// BATCH PROCESSING
// ============================================================================

async function processBatchProducts(products, options = {}) {
  const pipeline = initializePipeline();
  
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║  BATCH PROCESSING                                      ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  
  const batchOptions = {
    concurrency: options.concurrency || 3,
    showProgress: true,
    ...options
  };
  
  const results = await pipeline.processBatch(products, batchOptions);
  
  // Generate summary
  const successful = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  
  console.log('\n📊 BATCH SUMMARY:');
  console.log('─'.repeat(60));
  console.log(`Total:      ${results.length}`);
  console.log(`Successful: ${successful.length} ✓`);
  console.log(`Failed:     ${failed.length} ✗`);
  console.log('─'.repeat(60));
  
  if (failed.length > 0) {
    console.log('\n⚠️  FAILED PRODUCTS:');
    failed.forEach(f => {
      console.log(`   - ${f.productId || 'unknown'}: ${f.error}`);
    });
  }
  
  // Format successful ones for DB
  const dbPayloads = successful.map(result => 
    formatForVectorDB(result, CONFIG.vectorDB)
  );
  
  return {
    total: results.length,
    successful: successful.length,
    failed: failed.length,
    results: results,
    dbPayloads: dbPayloads
  };
}

// ============================================================================
// VECTOR DB INTEGRATION (Pinecone Example)
// ============================================================================

async function upsertToPinecone(dbPayload, openAIClient, pineconeIndex) {
  try {
    // Step 1: Generate embedding with OpenAI
    const embeddingResponse = await openAIClient.embeddings.create({
      model: 'text-embedding-3-small',
      input: dbPayload.textToEmbed
    });
    
    const vector = embeddingResponse.data[0].embedding;
    
    // Step 2: Upsert to Pinecone
    await pineconeIndex.upsert([
      {
        id: dbPayload.id,
        values: vector,
        metadata: dbPayload.metadata
      }
    ], {
      namespace: dbPayload.namespace
    });
    
    return {
      success: true,
      id: dbPayload.id,
      namespace: dbPayload.namespace,
      vectorDimension: vector.length
    };
    
  } catch (error) {
    return {
      success: false,
      id: dbPayload.id,
      error: error.message
    };
  }
}

async function upsertBatchToPinecone(dbPayloads, openAIClient, pineconeIndex, options = {}) {
  const { concurrency = 5, showProgress = true } = options;
  const results = [];
  
  console.log(`\n🔄 Upserting ${dbPayloads.length} products to Pinecone...\n`);
  
  for (let i = 0; i < dbPayloads.length; i += concurrency) {
    const batch = dbPayloads.slice(i, i + concurrency);
    
    if (showProgress) {
      console.log(`📦 Batch ${Math.floor(i / concurrency) + 1}/${Math.ceil(dbPayloads.length / concurrency)}`);
    }
    
    const batchResults = await Promise.allSettled(
      batch.map(payload => upsertToPinecone(payload, openAIClient, pineconeIndex))
    );
    
    const processed = batchResults.map(r => 
      r.status === 'fulfilled' ? r.value : { success: false, error: r.reason.message }
    );
    
    results.push(...processed);
    
    if (showProgress) {
      const successful = processed.filter(r => r.success).length;
      console.log(`   ✓ Success: ${successful}/${processed.length}\n`);
    }
  }
  
  return results;
}

// ============================================================================
// WEBHOOK HANDLER (for Shopify/WooCommerce)
// ============================================================================

async function handleProductWebhook(webhookPayload, storeId) {
  console.log(`\n📡 Webhook received for store: ${storeId}`);
  
  const pipeline = initializePipeline();
  
  try {
    // Process product
    const result = await pipeline.processProduct(webhookPayload);
    
    if (!result.success) {
      throw new Error(result.error);
    }
    
    // Format for DB
    const dbPayload = formatForVectorDB(result, {
      storeId: storeId,
      namespace: storeId
    });
    
    console.log(`✅ Product ${dbPayload.id} processed successfully`);
    
    // Return payload for vector DB upsert
    return {
      success: true,
      dbPayload: dbPayload
    };
    
  } catch (error) {
    console.error(`❌ Webhook processing failed: ${error.message}`);
    return {
      success: false,
      error: error.message
    };
  }
}

// ============================================================================
// STATS & MONITORING
// ============================================================================

function getSystemStats() {
  if (!pipelineInstance) {
    return { error: 'Pipeline not initialized' };
  }
  
  const stats = pipelineInstance.getStats();
  
  console.log('\n📊 SYSTEM STATISTICS:');
  console.log('═'.repeat(60));
  
  console.log('\n🧠 LLM Service:');
  console.log(`   Requests:     ${stats.llm.totalRequests}`);
  console.log(`   Failures:     ${stats.llm.failures}`);
  console.log(`   Success Rate: ${stats.llm.successRate}`);
  console.log(`   Avg Duration: ${stats.llm.avgDuration}`);
  
  console.log('\n💾 Cache:');
  console.log(`   Size:         ${stats.cache.size}/${stats.cache.maxSize}`);
  console.log(`   Hits:         ${stats.cache.hits}`);
  console.log(`   Misses:       ${stats.cache.misses}`);
  console.log(`   Hit Rate:     ${stats.cache.hitRate}`);
  
  console.log('\n🔍 Categorization:');
  console.log(`   Rules Only:   ${stats.categorization.rulesOnly}`);
  console.log(`   Hybrid:       ${stats.categorization.hybrid}`);
  console.log(`   AI Only:      ${stats.categorization.aiOnly}`);
  
  console.log('═'.repeat(60));
  
  return stats;
}

// ============================================================================
// MAIN DEMO FUNCTION
// ============================================================================

async function main() {
  console.log('\n');
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║                                                        ║');
  console.log('║   HYBRID PRODUCT EMBEDDING SYSTEM                      ║');
  console.log('║   Rule-Based + AI + Caching                            ║');
  console.log('║                                                        ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  
  try {
    // Example 1: Process single product
    console.log('\n📌 DEMO 1: Single Product Processing');
    const dbPayload = await processSingleProduct(sampleProductData);
    
    // Example 2: Show system stats
    console.log('\n📌 DEMO 2: System Statistics');
    getSystemStats();
    
    // Example 3: Test cache (process same product again)
    console.log('\n📌 DEMO 3: Cache Performance Test');
    console.log('Processing same product again (should hit cache)...');
    const startTime = Date.now();
    await processSingleProduct(sampleProductData);
    console.log(`⚡ Second call took ${Date.now() - startTime}ms (cached!)`);
    
    console.log('\n✅ Demo completed successfully!');
    console.log('\nℹ️  Next steps:');
    console.log('   1. Replace sampleProductData with your actual data');
    console.log('   2. Integrate with OpenAI for embeddings');
    console.log('   3. Connect to Pinecone/Qdrant for storage');
    console.log('   4. Set up webhook handlers for real-time sync\n');
    
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Demo failed:', error);
    process.exit(1);
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  initializePipeline,
  processSingleProduct,
  processBatchProducts,
  upsertToPinecone,
  upsertBatchToPinecone,
  handleProductWebhook,
  getSystemStats,
  CONFIG
};

// ============================================================================
// AUTO-RUN (if executed directly)
// ============================================================================

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}


console.log('Running main function from ai3/main.js');
await main();
// export default main;