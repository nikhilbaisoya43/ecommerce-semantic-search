// ============================================================================
// HYBRID PRODUCT EMBEDDING SYSTEM - PRODUCTION READY
// Rule-Based + AI + Caching for optimal performance
// ============================================================================

import crypto from 'crypto';

// ============================================================================
// 1. IMPROVED LLM SERVICE
// ============================================================================

class ImprovedLLMService {
  constructor(config = {}) {
    this.endpoint = config.endpoint || 'http://localhost:11434/api/generate';
    this.model = config.model || 'llama3.1:latest';
    this.temperature = config.temperature || 0.3;
    this.maxRetries = config.maxRetries || 3;
    this.retryDelay = config.retryDelay || 1000;
    this.timeout = config.timeout || 30000;
    
    this.metrics = {
      requests: 0,
      failures: 0,
      totalDurationMs: 0
    };
  }

  async generate(prompt, options = {}) {
    const start = Date.now();
    let lastError;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: options.model || this.model,
            prompt,
            temperature: options.temperature ?? this.temperature,
            stream: false
          }),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        
        this.metrics.requests++;
        this.metrics.totalDurationMs += (Date.now() - start);

        return {
          success: true,
          text: data.response,
          duration: Date.now() - start,
          raw: data
        };

      } catch (error) {
        lastError = error;
        console.warn(`⚠️  Attempt ${attempt}/${this.maxRetries} failed:`, error.message);
        
        if (attempt < this.maxRetries) {
          await this.delay(this.retryDelay * attempt);
        }
      }
    }

    this.metrics.failures++;
    return {
      success: false,
      error: lastError.message,
      duration: Date.now() - start
    };
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  getMetrics() {
    const successRate = this.metrics.requests > 0 
      ? ((this.metrics.requests - this.metrics.failures) / this.metrics.requests * 100).toFixed(1)
      : '0';
    
    const avgDuration = this.metrics.requests > 0
      ? Math.round(this.metrics.totalDurationMs / this.metrics.requests)
      : 0;

    return {
      totalRequests: this.metrics.requests,
      failures: this.metrics.failures,
      successRate: `${successRate}%`,
      avgDuration: `${avgDuration}ms`
    };
  }
}

// ============================================================================
// 2. SCHEMA-BASED CATEGORIZATION CACHE
// ============================================================================

class CategorizationCache {
  constructor(maxSize = 100) {
    this.cache = new Map();
    this.maxSize = maxSize;
    this.hits = 0;
    this.misses = 0;
  }

  generateSchemaFingerprint(obj) {
    const keys = [];
    
    const traverse = (current, path = '') => {
      if (current === null || current === undefined) return;
      
      if (Array.isArray(current)) {
        keys.push(`${path}[]`);
        if (current.length > 0) {
          traverse(current[0], `${path}[0]`);
        }
      } else if (typeof current === 'object') {
        Object.keys(current).sort().forEach(key => {
          const newPath = path ? `${path}.${key}` : key;
          traverse(current[key], newPath);
        });
      } else {
        keys.push(`${path}:${typeof current}`);
      }
    };
    
    traverse(obj);
    const schema = keys.join('|');
    return crypto.createHash('md5').update(schema).digest('hex');
  }

  get(productJson) {
    const fingerprint = this.generateSchemaFingerprint(productJson);
    const cached = this.cache.get(fingerprint);
    
    if (cached) {
      this.hits++;
      return { ...cached, fingerprint };
    }
    
    this.misses++;
    return null;
  }

  set(productJson, categorization) {
    const fingerprint = this.generateSchemaFingerprint(productJson);
    
    // LRU eviction
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    this.cache.set(fingerprint, categorization);
  }

  getStats() {
    const total = this.hits + this.misses;
    const hitRate = total > 0 ? ((this.hits / total) * 100).toFixed(1) : '0';
    
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      hits: this.hits,
      misses: this.misses,
      hitRate: `${hitRate}%`
    };
  }

  clear() {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

// ============================================================================
// 3. HYBRID CATEGORIZATION ENGINE (Rule-Based + AI)
// ============================================================================

class HybridCategorizationEngine {
  constructor(llmService, options = {}) {
    this.llm = llmService;
    this.cache = new CategorizationCache(options.cacheSize || 100);
    this.useAI = options.useAI ?? true;
    this.debugMode = options.debugMode ?? false;
    
    // Enhanced rule-based patterns
    this.patterns = {
      // Always embed - text-rich semantic content
      alwaysEmbed: [
        /^title$/i,
        /^name$/i,
        /^description/i,
        /^highlights?$/i,
        /^features?$/i,
        /^benefits?$/i,
        /^tags?$/i,
        /^brand$/i,
        /^categories?$/i,
        /^use_?cases?$/i,
        /specifications\.(material|origin)/i,
        /attributes\.(fragrance|age_group|gender)/i,
        /seo\.(title|description|keywords)/i
      ],
      
      // Always filter - structured metadata
      alwaysFilter: [
        /_id$/i,
        /_sku$/i,
        /^sku$/i,
        /^id$/i,
        /^parent_sku$/i,
        /^price\./i,
        /^stock/i,
        /^rating\./i,
        /^quantity$/i,
        /_at$/i,
        /^timestamps?\./i,
        /^flags?\./i,
        /^analytics?\./i,
        /^images?$/i,
        /^thumbnail$/i,
        /^url$/i,
        /^delivery\./i,
        /^shipping\./i,
        /^warehouse/i,
        /^variant/i,
        /^sellers?\./i,
        /^related_products$/i,
        /^bundle_products$/i,
        /^history\./i,
        /specifications\.(hsn|shelf_life)/i
      ]
    };

    this.stats = {
      rulesOnly: 0,
      hybrid: 0,
      aiOnly: 0
    };
  }

  categorizeByRules(productJson) {
    const embeddingKeys = [];
    const filterKeys = [];
    const undecided = [];

    const traverse = (obj, prefix = '') => {
      if (!obj || typeof obj !== 'object') return;

      Object.keys(obj).forEach(key => {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        const value = obj[key];

        // Check patterns
        const matchesEmbed = this.patterns.alwaysEmbed.some(p => p.test(fullPath));
        const matchesFilter = this.patterns.alwaysFilter.some(p => p.test(fullPath));

        if (matchesEmbed && !matchesFilter) {
          embeddingKeys.push(fullPath);
        } else if (matchesFilter && !matchesEmbed) {
          filterKeys.push(fullPath);
        } else if (!matchesEmbed && !matchesFilter && typeof value !== 'object') {
          undecided.push(fullPath);
        }

        // Recurse for nested objects (not arrays)
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          traverse(value, fullPath);
        }
      });
    };

    traverse(productJson);

    return {
      embeddingKeys: [...new Set(embeddingKeys)],
      filterKeys: [...new Set(filterKeys)],
      undecided: [...new Set(undecided)]
    };
  }

  async categorizeWithAI(productJson, undecidedKeys) {
    if (undecidedKeys.length === 0) {
      return { embeddingKeys: [], filterKeys: [] };
    }

    const prompt = `You are a data architect. Categorize these JSON keys for a vector database.

UNDECIDED KEYS: ${undecidedKeys.join(', ')}

CONTEXT (sample):
${JSON.stringify(productJson, null, 2).substring(0, 1000)}

RULES:
- "for_embedding": Text content users search for (descriptions, features, text)
- "for_filter_keys": Structured data for filtering (IDs, numbers, booleans, dates)

Return ONLY valid JSON:
{"for_embedding": [], "for_filter_keys": []}`;

    const response = await this.llm.generate(prompt);
    
    if (!response.success) {
      console.warn('⚠️  AI categorization failed, using conservative fallback');
      // Conservative: put undecided in filters
      return { embeddingKeys: [], filterKeys: undecidedKeys };
    }

    try {
      let cleaned = response.text
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();
      
      // Extract JSON if wrapped in text
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleaned = jsonMatch[0];
      }
      
      const parsed = JSON.parse(cleaned);
      return {
        embeddingKeys: parsed.for_embedding || [],
        filterKeys: parsed.for_filter_keys || []
      };
    } catch (error) {
      console.error('❌ Failed to parse AI response:', error.message);
      if (this.debugMode) {
        console.log('Raw response:', response.text);
      }
      return { embeddingKeys: [], filterKeys: undecidedKeys };
    }
  }

  async categorize(productJson, options = {}) {
    const forceAI = options.forceAI || false;
    const forceNoCache = options.forceNoCache || false;
    
    // Check cache first
    if (!forceNoCache) {
      const cached = this.cache.get(productJson);
      if (cached) {
        if (this.debugMode) {
          console.log('✅ Cache hit! Fingerprint:', cached.fingerprint);
        }
        return { ...cached, source: 'cache' };
      }
    }

    if (this.debugMode) {
      console.log('🔍 Analyzing product structure...');
    }

    // Step 1: Rule-based categorization
    const ruleResult = this.categorizeByRules(productJson);
    
    if (this.debugMode) {
      console.log(`📊 Rule-based results:
  ✓ Embedding keys: ${ruleResult.embeddingKeys.length}
  ✓ Filter keys: ${ruleResult.filterKeys.length}
  ⚠ Undecided: ${ruleResult.undecided.length}`);
    }

    let finalResult = {
      embeddingKeys: ruleResult.embeddingKeys,
      filterKeys: ruleResult.filterKeys,
      undecided: ruleResult.undecided
    };

    // Step 2: Use AI for undecided keys (if enabled)
    if (this.useAI && ruleResult.undecided.length > 0) {
      if (this.debugMode) {
        console.log('🤖 Consulting AI for undecided keys...');
      }
      
      const aiResult = await this.categorizeWithAI(productJson, ruleResult.undecided);
      
      finalResult.embeddingKeys = [...finalResult.embeddingKeys, ...aiResult.embeddingKeys];
      finalResult.filterKeys = [...finalResult.filterKeys, ...aiResult.filterKeys];
      finalResult.source = 'hybrid';
      this.stats.hybrid++;
    } else if (ruleResult.undecided.length === 0) {
      finalResult.source = 'rules';
      this.stats.rulesOnly++;
    } else {
      // AI disabled but undecided exists - put in filters
      finalResult.filterKeys = [...finalResult.filterKeys, ...ruleResult.undecided];
      finalResult.source = 'rules';
      this.stats.rulesOnly++;
    }

    // Remove duplicates
    finalResult.embeddingKeys = [...new Set(finalResult.embeddingKeys)];
    finalResult.filterKeys = [...new Set(finalResult.filterKeys)];

    // Cache the result
    this.cache.set(productJson, {
      embeddingKeys: finalResult.embeddingKeys,
      filterKeys: finalResult.filterKeys,
      source: finalResult.source
    });

    return finalResult;
  }

  getStats() {
    return {
      cache: this.cache.getStats(),
      llm: this.llm.getMetrics(),
      categorization: {
        rulesOnly: this.stats.rulesOnly,
        hybrid: this.stats.hybrid,
        aiOnly: this.stats.aiOnly
      }
    };
  }
}

// ============================================================================
// 4. COMPLETE PRODUCT EMBEDDING PIPELINE
// ============================================================================

class ProductEmbeddingPipeline {
  constructor(config = {}) {
    this.llm = new ImprovedLLMService(config.llm || {});
    this.engine = new HybridCategorizationEngine(this.llm, config.categorization || {});
    this.debugMode = config.debugMode ?? false;
  }

  async processProduct(productData, options = {}) {
    const startTime = Date.now();
    
    try {
      if (this.debugMode) {
        console.log('\n' + '='.repeat(60));
        console.log('🚀 Processing Product:', productData.product_id || productData.id);
        console.log('='.repeat(60));
      }

      // Step 1: Categorize keys
      const categorization = await this.engine.categorize(productData, options);

      if (this.debugMode) {
        console.log(`\n📋 Categorization complete (${categorization.source}):`);
        console.log(`   Embedding: ${categorization.embeddingKeys.length} keys`);
        console.log(`   Filter: ${categorization.filterKeys.length} keys`);
      }

      // Step 2: Build embedding text
      const embeddingText = this.buildEmbeddingText(productData, categorization.embeddingKeys);

      // Step 3: Build filter metadata
      const filterMetadata = this.buildFilterMetadata(productData, categorization.filterKeys);

      const duration = Date.now() - startTime;

      if (this.debugMode) {
        console.log(`\n✅ Processing complete in ${duration}ms`);
      }

      return {
        success: true,
        productId: productData.product_id || productData.id || 'unknown',
        categorization: {
          embeddingKeys: categorization.embeddingKeys,
          filterKeys: categorization.filterKeys,
          source: categorization.source
        },
        embeddingText,
        filterMetadata,
        stats: {
          duration,
          embeddingLength: embeddingText.length,
          filterCount: Object.keys(filterMetadata).length,
          source: categorization.source
        }
      };

    } catch (error) {
      console.error('❌ Processing failed:', error.message);
      return {
        success: false,
        error: error.message,
        duration: Date.now() - startTime
      };
    }
  }

  buildEmbeddingText(productData, embeddingKeys) {
    const textParts = [];
    
    embeddingKeys.forEach(keyPath => {
      const value = this.getNestedValue(productData, keyPath);
      
      if (value !== null && value !== undefined) {
        if (typeof value === 'string' && value.trim()) {
          textParts.push(value.trim());
        } else if (Array.isArray(value)) {
          const stringValues = value
            .filter(v => typeof v === 'string' && v.trim())
            .map(v => v.trim());
          if (stringValues.length > 0) {
            textParts.push(stringValues.join(', '));
          }
        } else if (typeof value === 'object' && value !== null) {
          const jsonStr = JSON.stringify(value);
          if (jsonStr.length < 500) {
            textParts.push(jsonStr);
          }
        }
      }
    });
    
    const fullText = textParts.filter(Boolean).join('. ');
    return fullText.substring(0, 8000); // Limit for embedding models
  }

  buildFilterMetadata(productData, filterKeys) {
    const metadata = {};
    
    filterKeys.forEach(keyPath => {
      const value = this.getNestedValue(productData, keyPath);
      
      if (value !== undefined && value !== null) {
        const safeKey = keyPath.replace(/\./g, '_').replace(/\[|\]/g, '');
        
        // Handle different types
        if (typeof value === 'boolean' || typeof value === 'number') {
          metadata[safeKey] = value;
        } else if (typeof value === 'string') {
          metadata[safeKey] = value.substring(0, 500);
        } else if (Array.isArray(value)) {
          // Store arrays as JSON strings for most DBs
          metadata[safeKey] = JSON.stringify(value.slice(0, 10));
        } else if (typeof value === 'object') {
          metadata[safeKey] = JSON.stringify(value).substring(0, 500);
        }
      }
    });
    
    return metadata;
  }

  getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => {
      if (current === null || current === undefined) return undefined;
      
      // Handle array notation like "variants[0]"
      const arrayMatch = key.match(/^(\w+)\[(\d+)\]$/);
      if (arrayMatch) {
        const [, arrayKey, index] = arrayMatch;
        return current[arrayKey]?.[parseInt(index)];
      }
      
      return current[key];
    }, obj);
  }

  async processBatch(products, options = {}) {
    const { concurrency = 3, showProgress = true } = options;
    const results = [];
    const total = products.length;

    console.log(`\n🔄 Processing ${total} products (concurrency: ${concurrency})...\n`);

    for (let i = 0; i < products.length; i += concurrency) {
      const batch = products.slice(i, i + concurrency);
      const batchNum = Math.floor(i / concurrency) + 1;
      
      if (showProgress) {
        console.log(`📦 Batch ${batchNum}/${Math.ceil(total / concurrency)} (${i + 1}-${Math.min(i + concurrency, total)})`);
      }
      
      const batchResults = await Promise.allSettled(
        batch.map(p => this.processProduct(p, options))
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

  getStats() {
    return this.engine.getStats();
  }

  clearCache() {
    this.engine.cache.clear();
    console.log('🗑️  Cache cleared');
  }
}

// ============================================================================
// 5. VECTOR DATABASE READY FORMAT
// ============================================================================

function formatForVectorDB(processedProduct, options = {}) {
  const {
    storeId = 'default_store',
    namespace = null,
    includeTimestamp = true
  } = options;

  const metadata = {
    ...processedProduct.filterMetadata,
    store_id: storeId
  };

  if (includeTimestamp) {
    metadata.indexed_at = new Date().toISOString();
  }

  return {
    // Vector DB payload
    id: processedProduct.productId,
    namespace: namespace || storeId,
    textToEmbed: processedProduct.embeddingText, // Pass to OpenAI/Cohere
    metadata: metadata,
    
    // Debug info (don't store in DB)
    _debug: {
      categorizationSource: processedProduct.categorization.source,
      embeddingKeysUsed: processedProduct.categorization.embeddingKeys,
      filterKeysUsed: processedProduct.categorization.filterKeys,
      processingTime: processedProduct.stats.duration
    }
  };
}

// ============================================================================
// 6. USAGE EXAMPLES
// ============================================================================

async function quickDemo() {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║  HYBRID PRODUCT EMBEDDING PIPELINE - DEMO             ║');
  console.log('╚════════════════════════════════════════════════════════╝');

  // Sample product
  const sampleProduct = {
    product_id: "PAMP-001",
    title: "Pampers Active Baby Diapers Large",
    description: {
      short: "12-hour leak protection with 3 Extra Absorb Channels",
      html: "<p>Soft cotton-like material with wetness indicator</p>"
    },
    brand: "Pampers",
    price: { mrp: 1499, selling: 999, discount_percent: 33 },
    stock: { status: "IN_STOCK", quantity: 842 },
    rating: { avg: 4.6, count: 34219 },
    tags: ["best-seller", "leak-proof", "dermatologically-tested"],
    highlights: ["12-Hour Protection", "Wetness Indicator", "Soft Material"],
    images: ["img1.jpg", "img2.jpg"],
    flags: { is_active: true, cod_available: true }
  };

  // Initialize pipeline
  const pipeline = new ProductEmbeddingPipeline({
    llm: {
      endpoint: 'http://localhost:11434/api/generate',
      model: 'llama3.1:latest',
      maxRetries: 2,
      timeout: 20000
    },
    categorization: {
      useAI: true,
      cacheSize: 50,
      debugMode: false
    },
    debugMode: true
  });

  // Process product
  const result = await pipeline.processProduct(sampleProduct);

  if (result.success) {
    console.log('\n📄 EMBEDDING TEXT (preview):');
    console.log(result.embeddingText.substring(0, 300) + '...\n');
    
    console.log('🔍 FILTER METADATA:');
    console.log(JSON.stringify(result.filterMetadata, null, 2));
    
    console.log('\n📊 CATEGORIZATION:');
    console.log('Source:', result.categorization.source);
    console.log('Embedding keys:', result.categorization.embeddingKeys.join(', '));
    console.log('Filter keys:', result.categorization.filterKeys.slice(0, 10).join(', '), '...');
    
    // Format for vector DB
    const dbPayload = formatForVectorDB(result, {
      storeId: 'store_123',
      namespace: 'products'
    });
    
    console.log('\n💾 VECTOR DB PAYLOAD:');
    console.log('ID:', dbPayload.id);
    console.log('Namespace:', dbPayload.namespace);
    console.log('Text length:', dbPayload.textToEmbed.length);
    console.log('Metadata keys:', Object.keys(dbPayload.metadata).length);
    
    console.log('\n📈 PIPELINE STATS:');
    console.log(JSON.stringify(pipeline.getStats(), null, 2));
  } else {
    console.error('\n❌ Failed:', result.error);
  }
}

// Export everything
export {
  ImprovedLLMService,
  CategorizationCache,
  HybridCategorizationEngine,
  ProductEmbeddingPipeline,
  formatForVectorDB,
  quickDemo
};

// Run demo if executed directly
// quickDemo().catch(console.error);