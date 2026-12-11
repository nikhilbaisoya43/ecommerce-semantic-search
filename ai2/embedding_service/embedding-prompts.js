// ============================================================================
// ENHANCED PROMPT SYSTEM FOR PRODUCT EMBEDDING CATEGORIZATION
// ============================================================================

/**
 * Main prompt for categorizing product JSON keys into embedding and filter categories
 * This prompt guides the AI to intelligently separate semantic vs structured data
 */
const createEmbeddingCategorizationPrompt = (productJson) => {
  return `You are an expert data architect specializing in vector databases and semantic search systems.

TASK: Analyze the provided product JSON and categorize its keys into two distinct arrays.

INPUT JSON:
\`\`\`json
${productJson}
\`\`\`

CATEGORIZATION RULES:

1. **for_embedding** (Semantic Search Data):
   - Text-rich fields suitable for natural language understanding
   - Content that helps users find products through descriptive queries
   - Examples: titles, descriptions, highlights, benefits, use cases
   - Should capture "what the product IS" and "what it DOES"
   
   Include keys like:
   - product titles, brand names
   - short/long descriptions (text or HTML content)
   - features, highlights, benefits
   - use cases, specifications (when descriptive)
   - tags that describe product characteristics
   - category names (as text)
   - any narrative or descriptive content

2. **for_filter_keys** (Structured Filter Data):
   - Categorical, numerical, or boolean data for precise filtering
   - Metadata used for sorting, faceting, and exact-match queries
   - Examples: IDs, prices, stock status, ratings, dates
   - Should capture "how to FIND" and "how to FILTER" products
   
   Include keys like:
   - All IDs (product_id, variant_id, sku, seller_id)
   - Prices (mrp, selling price, discount)
   - Stock information (quantity, status, warehouse)
   - Ratings and counts (avg rating, review count)
   - Dates and timestamps
   - Boolean flags (is_active, cod_available)
   - Dimensional data (weight, size)
   - Structured categorical data (age_group, gender)
   - URLs and image links

IMPORTANT GUIDELINES:
- Analyze NESTED structures: traverse objects to find all relevant keys
- Key names should be represented as dot-notation paths (e.g., "price.mrp", "delivery.cod")
- Prioritize semantic richness for embeddings
- Prioritize queryability for filters
- Some keys may contain BOTH text and structured data - use your judgment
- When in doubt, favor embedding for descriptive content, filter for metadata

OUTPUT FORMAT (must be valid JSON):
{
  "for_embedding": ["key.path1", "key.path2", "..."],
  "for_filter_keys": ["key.path3", "key.path4", "..."]
}

Return ONLY the JSON object. No additional text or explanation.`;
};

/**
 * Enhanced prompt that provides context about the embedding pipeline
 */
const createEmbeddingPipelinePrompt = (productJson) => {
  return `You are configuring a product search system that uses vector embeddings for semantic search.

CONTEXT:
- Products will be searchable through natural language queries like "soft diapers for newborns"
- Users will also filter by price, brand, ratings, stock availability
- Embeddings are created by concatenating text fields into a single searchable string
- Filter keys are stored as metadata for post-search filtering

YOUR TASK:
Analyze this product JSON and determine which keys should be:
1. Embedded into the vector (text for semantic search)
2. Stored as filter metadata (structured data for exact matching)

PRODUCT DATA:
\`\`\`json
${productJson}
\`\`\`

DECISION CRITERIA:

**Embed if the field:**
- Contains natural language text users might search for
- Describes product features, benefits, or characteristics
- Helps match user intent (e.g., "leak-proof", "12-hour protection")
- Includes brand names, product names, categories
- Contains tags that describe the product

**Filter if the field:**
- Is an identifier (ID, SKU)
- Is numeric for sorting (price, rating, weight)
- Is categorical for faceting (size, color, brand as a filter option)
- Is boolean for toggles (in_stock, cod_available)
- Is temporal (dates, timestamps)
- Is a URL or reference link

**Special Cases:**
- **Categories/Tags**: Include in BOTH (embed the text, filter by exact category ID)
- **Brand**: Include in BOTH (searchable name, filterable ID)
- **Price**: Filter only (exact numeric matching)
- **Descriptions**: Embed only (semantic content)

ANALYSIS APPROACH:
1. Traverse the entire JSON tree (handle nested objects and arrays)
2. For each key path, determine its primary purpose
3. Consider how users will interact with this data
4. Use dot notation for nested keys (e.g., "variants.0.price.selling")

OUTPUT (valid JSON only):
{
  "for_embedding": ["title", "description.short", "description.html", "highlights", "tags", "brand", "categories"],
  "for_filter_keys": ["product_id", "price.mrp", "price.selling", "stock_status", "rating.avg", "delivery.cod"]
}

Provide the categorization now:`;
};

/**
 * Simplified prompt with explicit examples
 */
const createSimpleCategorizationPrompt = (productJson) => {
  return `Categorize these product JSON keys for a vector database system.

JSON INPUT:
\`\`\`json
${productJson}
\`\`\`

RULES:
✅ **for_embedding** → Text that describes the product (searchable)
   Examples: title, description, features, highlights, brand name, tags

✅ **for_filter_keys** → Data for filtering/sorting (structured)
   Examples: product_id, price, stock, rating, dates, URLs, IDs

Return JSON format:
{
  "for_embedding": ["key1", "key2.nested"],
  "for_filter_keys": ["key3", "key4.nested"]
}

Output:`;
};

/**
 * Prompt that generates the embedding text AND filter metadata
 */
const createEmbeddingGenerationPrompt = (productJson) => {
  return `You are preparing product data for a vector database with semantic search.

PRODUCT JSON:
\`\`\`json
${productJson}
\`\`\`

TASK 1: Identify keys for embedding (semantic search text)
TASK 2: Identify keys for filter metadata (structured data)
TASK 3: Generate the embedding text string (concatenate relevant fields)
TASK 4: Generate the filter metadata object

OUTPUT FORMAT:
{
  "categorization": {
    "for_embedding": ["array", "of", "key.paths"],
    "for_filter_keys": ["array", "of", "key.paths"]
  },
  "embedding_text": "Concatenated text from embedding fields...",
  "filter_metadata": {
    "product_id": "value",
    "price": 999,
    "other_filters": "..."
  }
}

Generate the complete output:`;
};

// ============================================================================
// USAGE EXAMPLES
// ============================================================================

/**
 * Process product data with the enhanced prompt
 */
async function processProductForEmbedding(productData, llmService, options = {}) {
  const {
    promptType = 'enhanced', // 'simple', 'enhanced', 'pipeline', 'generation'
    mode = 'structured'
  } = options;

  let prompt;
  
  switch (promptType) {
    case 'simple':
      prompt = createSimpleCategorizationPrompt(JSON.stringify(productData));
      break;
    case 'pipeline':
      prompt = createEmbeddingPipelinePrompt(JSON.stringify(productData));
      break;
    case 'generation':
      prompt = createEmbeddingGenerationPrompt(JSON.stringify(productData));
      break;
    default:
      prompt = createEmbeddingCategorizationPrompt(JSON.stringify(productData));
  }

  console.log('🔍 Processing product with prompt type:', promptType);
  
  const response = await llmService.generate(prompt, {
    mode,
    temperature: 0.3, // Lower temperature for consistent categorization
  });

  return response;
}

/**
 * Post-process the AI response to extract categorization
 */
function parseCategorizationResponse(aiResponse) {
  try {
    let jsonStr = aiResponse.text || aiResponse;
    
    // Clean up markdown code blocks
    jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    
    const parsed = JSON.parse(jsonStr);
    
    // Validate structure
    if (!parsed.for_embedding || !parsed.for_filter_keys) {
      throw new Error('Invalid response structure');
    }
    
    return {
      success: true,
      embeddingKeys: parsed.for_embedding,
      filterKeys: parsed.for_filter_keys,
      embeddingText: parsed.embedding_text,
      filterMetadata: parsed.filter_metadata
    };
  } catch (error) {
    console.error('❌ Failed to parse AI response:', error.message);
    return {
      success: false,
      error: error.message,
      rawResponse: aiResponse
    };
  }
}

/**
 * Build embedding text from product data based on categorized keys
 */
function buildEmbeddingText(productData, embeddingKeys) {
  const textParts = [];
  
  embeddingKeys.forEach(keyPath => {
    const value = getNestedValue(productData, keyPath);
    if (value) {
      // Handle different data types
      if (typeof value === 'string') {
        textParts.push(value);
      } else if (Array.isArray(value)) {
        textParts.push(value.join(', '));
      } else if (typeof value === 'object') {
        textParts.push(JSON.stringify(value));
      }
    }
  });
  
  return textParts.join('. ');
}

/**
 * Build filter metadata from product data based on categorized keys
 */
function buildFilterMetadata(productData, filterKeys) {
  const metadata = {};
  
  filterKeys.forEach(keyPath => {
    const value = getNestedValue(productData, keyPath);
    if (value !== undefined && value !== null) {
      metadata[keyPath.replace(/\./g, '_')] = value;
    }
  });
  
  return metadata;
}

/**
 * Helper: Get nested value from object using dot notation
 */
function getNestedValue(obj, path) {
  return path.split('.').reduce((current, key) => {
    if (current && typeof current === 'object') {
      // Handle array indices
      if (Array.isArray(current)) {
        const index = parseInt(key);
        return !isNaN(index) ? current[index] : undefined;
      }
      return current[key];
    }
    return undefined;
  }, obj);
}

// ============================================================================
// EXPORT ALL PROMPTS AND UTILITIES
// ============================================================================

export {
  createEmbeddingCategorizationPrompt,
  createEmbeddingPipelinePrompt,
  createSimpleCategorizationPrompt,
  createEmbeddingGenerationPrompt,
  processProductForEmbedding,
  parseCategorizationResponse,
  buildEmbeddingText,
  buildFilterMetadata,
  getNestedValue
};

// Example default export
export default createEmbeddingCategorizationPrompt;