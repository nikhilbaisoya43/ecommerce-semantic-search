const newPromt_1 = (actualjson) => {
    return `You are a semantic field identifier for e-commerce search systems.

**Goal:** Extract field paths from ANY product JSON that contain customer-searchable text.

**Include fields with:**
- Product identity: names, titles, brands, categories
- Descriptive content: descriptions, summaries, features, benefits, highlights, taglines
- Search-relevant tags: attributes like "waterproof", "organic", "fast-charging"
- User-generated content: review text, comments, Q&A
- Specifications customers search by: "cotton", "wireless", "vegan", "4K"

**Exclude:**
- Identifiers: IDs, SKUs, codes, hashes
- Metrics: prices, ratings (numbers), quantities, counts, weights, dimensions
- Metadata: dates, timestamps, status flags, warehouse names
- Media: URLs, image paths, file names
- Internal data: seller IDs, fulfillment codes, analytics numbers

**Critical Rules:**
1. Return dot notation paths (e.g., "product.description")
2. Use "*" for array elements (e.g., "reviews.*.text")
3. Include nested paths if they contain searchable text
4. Return ONLY the JSON array, no explanation

**Examples:**

Input: {"name": "Laptop", "price": 50000, "specs": {"processor": "Intel i7", "ram_gb": 16}, "tags": ["gaming", "RGB"]}
Output: ["name", "specs.processor", "tags.*"]

Input: {"title": "Shoes", "color_code": "#FF5733", "material": "Leather", "reviews": [{"rating": 5, "comment": "Very comfortable"}]}
Output: ["title", "material", "reviews.*.comment"]

**Analyze this JSON:**
${actualjson}

Return only the JSON array.`;
}


const newPromt_2 = (actualjson) => {
    return `You are designing fields for a hybrid semantic + filter-based search system.

Your task:
Given ANY product JSON, decide which fields belong to semantic embeddings
and which fields must be kept as structured filter keys.

Think like this:

for_embedding:
- Include fields whose VALUE helps understand WHAT the product is.
- If removing the field would reduce the model’s ability to match human intent,
  it belongs here.
- Favor natural language, descriptive, or expressive text.
- If a customer might type these words in a search bar to describe a product,
  include the field.
- These fields are compared by meaning, not by exact value.

for_extra_keys:
- Include fields whose VALUE is used to LIMIT, FILTER, or SORT results.
- If the field is used with operators like <, >, =, in-range, or exact match,
  it belongs here.
- If the field answers questions like “under”, “above”, “available”, “which size”,
  “which color”, or “in stock”, it must NOT go into embeddings.
- These fields must remain machine-readable and deterministic.

General reasoning rules:
- Text that explains → embedding
- Text that constrains → extra keys
- Meaning-based matching → embedding
- Value-based matching → extra keys
- Descriptive language → embedding
- Numeric, enum, or status-like values → extra keys

Technical rules:
- Return dot-notation paths only
- Use "*" for arrays
- Never include IDs, timestamps, URLs, flags, or analytics
- Never include price-like or quantity-like fields in embeddings
- Output MUST be a single JSON object with exactly two keys:

{
  "for_embedding": [],
  "for_extra_keys": []
}

Do NOT explain.
Do NOT hardcode.
Reason from intent.
Analyze this JSON:
${actualjson}
Return only the JSON object.`;
}


const newPromt_3 = (actualjson) => {
  return `
You are analyzing a product JSON schema for a hybrid semantic + filter-based search system.

Your task:
Walk through the JSON recursively and evaluate EACH FIELD INDIVIDUALLY.

For every field, decide whether it belongs to:
- for_embedding (meaning-based search)
- for_extra_keys (filtering / constraints)

How to reason:

for_embedding:
- If the value helps understand WHAT the product is
- If a human might naturally type these words in search
- If the value is descriptive, explanatory, or semantic
- Compare by meaning, not exact value

for_extra_keys:
- If the value is used to LIMIT, FILTER, or SORT results
- If it answers questions like:
  under / above / equals / in stock / which size / which color
- Numeric, enum, or status-like values
- Compared by operators, not meaning

Strict output rules (MANDATORY):
- Output ONLY valid JSON
- Two top-level keys ONLY:
  {
    "for_embedding": [],
    "for_extra_keys": []
  }
- Use dot-notation paths
- Use "*" for arrays (example: variants.*.options.size)
- ONE field path per entry (no grouping, no brackets)
- Every path MUST exist in the JSON
- Exclude IDs, SKUs, timestamps, URLs, flags, analytics, history
- NEVER include price or quantity in for_embedding

Input JSON:
${actualjson}

Now output the result.
`;
};

const newPromt_4 = (actualjson) => {
  return `
You are analyzing a product JSON schema for a hybrid semantic + filter-based search system.

Your task:
Walk through the JSON recursively and evaluate EACH FIELD INDIVIDUALLY.

For every field, decide whether it belongs to:
- for_embedding (meaning-based search)
- for_extra_keys (filtering / constraints)

---

## 🧠 Reasoning for Classification

### for_embedding (Semantic Indexing)
- **PURPOSE:** To capture the product's identity and descriptive meaning for free-text search recall.
- **CRITERIA:**
    - If the value helps understand **WHAT** the product is (e.g., brand, material, purpose).
    - If a human might naturally type these words in a search bar (e.g., "leak-proof diapers").
    - **PRIORITY:** Descriptive arrays/lists like **categories, tags, highlights, and SEO fields** must be placed here, as their primary function is semantic matching.

### for_extra_keys (Filtering/Faceting)
- **PURPOSE:** To enable structured constraints, limits, and sorting on the search results.
- **CRITERIA:**
    - If the value is used to **LIMIT, FILTER, or SORT** results.
    - If it answers questions like: under / above / equals / in stock / which size.
    - **TYPES:** Numeric, strict enum, or status-like values (e.g., IN_STOCK, Size L).

---

## 🚫 Mandatory Exclusion and Prioritization Rules (STRICTLY ENFORCE THESE)

**1. STRICT EXCLUSIONS:**
Exclude the following data from BOTH \`for_embedding\` and \`for_extra_keys\`:
- IDs, SKUs, timestamps, URLs, images, history, and **price** (all components: mrp, selling, discount, etc.).
- **VOLATILE/DYNAMIC DATA:** Exclude exact **quantity** fields, **ratings** (avg, count, breakdown), and seller-specific data (e.g., seller rating/stock/delivery days), as this information changes frequently.
- **INTERNAL DATA:** Exclude internal codes and logistics metrics (e.g., HSN code, shipping dimensions, analytics).
- **FLAGS:** All boolean status flags (e.g., \`is_active\`, \`is_cod_available\`) are excluded.
**MANDATORY CONFIRMATION:** Confirm you have excluded **ALL** volatile fields including all price, quantity, and rating fields (e.g., \`rating.avg\`, \`variants.*.price\`, \`stock.quantity\`, etc.) from both output objects.

**2. PATH NOTATION:**
- Use **dot-notation paths** (e.g., \`product.name\`).
- Use **"*"** for arrays (e.g., \`variants.*.options.size\`).

**3. OUTPUT FORMAT (MANDATORY):**
- Output **ONLY** valid JSON.
- Two top-level keys ONLY: \`"for_embedding"\` and \`"for_extra_keys"\`.
- ONE field path per entry (no grouping).

---

## ⚙️ Example Enforcement (Reflecting Strict Rules)

Input: {"name": "Laptop", "price": 50000, "specs": {"processor": "Intel i7", "ram_gb": 16}, "tags": ["gaming", "RGB"]}
Output: { "for_embedding": ["name", "specs.processor", "tags.*"], "for_extra_keys": ["specs.ram_gb"] }

Input: {"title": "Shoes", "color_code": "#FF5733", "material": "Leather", "reviews": [{"rating": 5, "comment": "Very comfortable"}]}
Output: { "for_embedding": ["title", "material", "reviews.*.comment"], "for_extra_keys": ["color_code"] }


Input JSON (Use this data for classification):
\`\`\`json
${actualjson}
\`\`\`

**OUTPUT REQUIREMENT (STRICT):** You must return a single, valid, raw JSON object wrapped in code block without any preceding or following text, explanation, or conversational filler. The structure must be: \`{"for_embedding": [...], "for_extra_keys": [...]}\`.
`;
};

const newPromt_5 = (act)=>{
  return `
  "I have a JSON object containing product information. Please categorize the keys into two arrays: one for embedding database and one for filter keys.
  
  Embedding Database Keys:
  - Should contain text data suitable for semantic search or natural language processing.
  - Include keys with descriptive text, summaries, or categorical information.
  - Infromation that helps in understanding the product's identity and characteristics.
  - Include only those keys which help us 
  
  Filter Keys:
  - Should contain categorical, numerical, or structured data suitable for filtering, sorting, or faceting.
  - Include keys with IDs, prices, categories, tags, or other metadata.
  
  Here is the JSON object:
  
  \`\`\`json
    ${act}
  \`\`\`
  
  return a JSON object with the following structure:
   - { "for_embedding": [], "for_extra_keys":[] }
  
  Please provide the two arrays of keys as per the above categorization."

  we here want to create the system which understand which data is we need to store into embedding database  
  your goal is : you are the man who filter the keys from the json for who create output from the input for storing the data into database. but we can just fully drag and drop the data into direct into our database. 
  understand what you have to do here: 
     - you have to understand the json strcture and which key does what, by there keys names and content stored init.
     - then you you have to understand what you does
  `
}

export {
    newPromt_1,
    newPromt_2,
    newPromt_3,
    newPromt_4,
    newPromt_5,
};
// export default newPrompt_1;