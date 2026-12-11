// ============================================================================
// UPDATED MAIN FILE – ES MODULE
// ============================================================================

import {
  createEmbeddingCategorizationPrompt,
  parseCategorizationResponse,
  buildEmbeddingText,
  buildFilterMetadata
} from './embedding_service/embedding-prompts.js';

import {
  LLMService,
  ConsoleLoggerObserver,
  MetricsObserver
} from '../ai2/llm_service/llm_service.js';

import data_1 from '../ai/json/json.js';

// ============================================================================
// SIMPLIFIED WORKFLOW
// ============================================================================




async function processProductForEmbedding(productData, options = {}) {
  const {
    model = 'llama3.1:latest',
    temperature = 0.3,
    mode = 'basic'
  } = options;

  const llm = new LLMService('ollama', false);
  llm.addObserver(new ConsoleLoggerObserver());
  llm.addObserver(new MetricsObserver());

  await llm.initialize({ model, temperature });

  const prompt = createEmbeddingCategorizationPrompt(
    JSON.stringify(productData, null, 2)
  );
  console.log('promt: ',prompt)

  const response =
    mode === 'stream'
      ? await llm.stream(prompt, { model, temperature })
      : await llm.generate(prompt, { model, temperature });

  const categorization = parseCategorizationResponse(response.text);

  if (!categorization.success) {
    throw new Error(categorization.error);
  }

  const embeddingText = buildEmbeddingText(
    productData,
    categorization.embeddingKeys
  );

  const filterMetadata = buildFilterMetadata(
    productData,
    categorization.filterKeys
  );

  return {
    productId: productData.product_id || productData.id,
    categorization: {
      embeddingKeys: categorization.embeddingKeys,
      filterKeys: categorization.filterKeys
    },
    embeddingText,
    filterMetadata,
    rawResponse: response
  };
}

// ============================================================================
// VECTOR DB FORMAT
// ============================================================================

function convertToVectorDBFormat(processedData, options = {}) {
  const {
    storeId = 'default_store',
    namespace = null
  } = options;

  return {
    id: processedData.productId,
    namespace: namespace || storeId,
    textToEmbed: processedData.embeddingText,
    metadata: {
      ...processedData.filterMetadata,
      store_id: storeId,
      indexed_at: new Date().toISOString(),
      embedding_keys: processedData.categorization.embeddingKeys,
      filter_keys: processedData.categorization.filterKeys
    }
  };
}

// ============================================================================
// COMPLETE FLOW EXAMPLE
// ============================================================================

async function completeFlowExample() {
  const processed = await processProductForEmbedding(
    data_1.actualjson,
    { mode: 'stream' }
  );

  return convertToVectorDBFormat(processed, {
    storeId: 'shopify_store_123',
    namespace: 'products'
  });
}

// ============================================================================
// WEBHOOK / WORKER
// ============================================================================

async function embedProductFromWebhook(shopifyProductData, storeId) {
  const processed = await processProductForEmbedding(
    shopifyProductData,
    { mode: 'basic' }
  );

  return convertToVectorDBFormat(processed, {
    storeId,
    namespace: storeId
  });
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  processProductForEmbedding,
  convertToVectorDBFormat,
  embedProductFromWebhook,
  completeFlowExample
};

// export default async function main() {
//   await completeFlowExample();
// }

// ============================================================================
// ESM EXECUTION GUARD
// ============================================================================

// if (import.meta.url === `file://${process.argv[1]}`) {
//   main().catch(console.error);
// }



// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
  console.log('╔═════════════════════════════════════════════════════════╗');
  console.log('║  Product Embedding Pipeline - Main Demo                 ║');
  console.log('╚═════════════════════════════════════════════════════════╝\n');

  try {
    await completeFlowExample();
    
    console.log('\n✅ Demo completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Demo failed:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}


main()
// export default main;