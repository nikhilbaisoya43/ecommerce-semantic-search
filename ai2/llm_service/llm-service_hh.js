// ============================================================================
// COMPLETE INTEGRATION EXAMPLE (ES MODULE)
// ============================================================================

import {
  createEmbeddingCategorizationPrompt,
  parseCategorizationResponse,
  buildEmbeddingText,
  buildFilterMetadata
} from '../embedding_service/embedding-prompts.js';

import {
  LLMService,
  ConsoleLoggerObserver,
  MetricsObserver
} from '../llm_service/llm_service.js';

// ============================================================================
// MAIN WORKFLOW: Product → Categorization → Embedding → Database
// ============================================================================

async function prepareProductForVectorDB(productData, options = {}) {
  const {
    storeId = 'default_store',
    namespace = null,
    model = 'llama3.1:latest',
    temperature = 0.3
  } = options;

  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  PRODUCT EMBEDDING PIPELINE                           ║');
  console.log('╚═══════════════════════════════════════════════════════╝\n');

  // Step 1: Initialize LLM Service
  const llm = new LLMService('ollama', false);
  llm.addObserver(new ConsoleLoggerObserver());
  llm.addObserver(new MetricsObserver());

  await llm.initialize({ model, temperature });

  // Step 2: Create categorization prompt
  const prompt = createEmbeddingCategorizationPrompt(
    JSON.stringify(productData, null, 2)
  );

  // Step 3: Get AI categorization
  const response = await llm.generate(prompt, { model, temperature });

  // Step 4: Parse response
  const categorization = parseCategorizationResponse(response.text);

  if (!categorization.success) {
    throw new Error(`Failed to parse categorization: ${categorization.error}`);
  }

  // Step 5: Build embedding text
  const embeddingText = buildEmbeddingText(
    productData,
    categorization.embeddingKeys
  );

  // Step 6: Build filter metadata
  const filterMetadata = buildFilterMetadata(
    productData,
    categorization.filterKeys
  );

  // Step 7: Prepare DB payload
  return {
    id: productData.product_id || productData.id,
    namespace: namespace || storeId,

    embeddingText,
    embeddingKeys: categorization.embeddingKeys,

    metadata: {
      ...filterMetadata,
      store_id: storeId,
      indexed_at: new Date().toISOString()
    },

    categorization: {
      embeddingKeys: categorization.embeddingKeys,
      filterKeys: categorization.filterKeys
    }
  };
}

// ============================================================================
// VECTOR DATABASE INTEGRATION
// ============================================================================

async function upsertToVectorDB(dbPayload, openAIClient, pineconeIndex) {
  const embeddingResponse = await openAIClient.embeddings.create({
    model: 'text-embedding-3-small',
    input: dbPayload.embeddingText
  });

  const vector = embeddingResponse.data[0].embedding;

  await pineconeIndex.upsert(
    [
      {
        id: dbPayload.id,
        values: vector,
        metadata: dbPayload.metadata
      }
    ],
    { namespace: dbPayload.namespace }
  );

  return {
    success: true,
    id: dbPayload.id,
    namespace: dbPayload.namespace,
    vectorDimension: vector.length
  };
}

// ============================================================================
// BATCH PROCESSING
// ============================================================================

async function batchProcessProducts(products, options = {}) {
  const { concurrency = 1 } = options;
  const results = [];

  for (let i = 0; i < products.length; i += concurrency) {
    const batch = products.slice(i, i + concurrency);

    const batchResults = await Promise.allSettled(
      batch.map(p => prepareProductForVectorDB(p, options))
    );

    for (const r of batchResults) {
      if (r.status === 'fulfilled') {
        results.push({ success: true, data: r.value });
      } else {
        results.push({ success: false, error: r.reason.message });
      }
    }
  }

  return results;
}

// ============================================================================
// EXAMPLES
// ============================================================================

export async function exampleSingleProduct(productData) {
  return prepareProductForVectorDB(productData, {
    storeId: 'store_12345',
    model: 'llama3.1:latest',
    temperature: 0.3
  });
}

export async function exampleBatchProcessing(products, openAIClient, pineconeIndex) {
  const prepared = await batchProcessProducts(products, {
    storeId: 'store_12345',
    concurrency: 3
  });

  const valid = prepared.filter(r => r.success).map(r => r.data);

  return Promise.allSettled(
    valid.map(p => upsertToVectorDB(p, openAIClient, pineconeIndex))
  );
}

export async function testWithSampleData() {
  const sampleProduct = {
    product_id: 'TEST-001',
    title: 'Sample Product',
    description: {
      short: 'A great product for testing',
      html: '<p>This is a test product</p>'
    },
    price: { mrp: 1000, selling: 799 },
    tags: ['test', 'sample'],
    brand: 'TestBrand',
    stock_status: 'IN_STOCK'
  };

  return exampleSingleProduct(sampleProduct);
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  prepareProductForVectorDB,
  upsertToVectorDB,
  batchProcessProducts
};

// ESM-safe execution guard
if (import.meta.url === `file://${process.argv[1]}`) {
  testWithSampleData().catch(console.error);
}
