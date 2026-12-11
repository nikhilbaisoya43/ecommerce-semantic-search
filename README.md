# E-commerce Semantic Search: product embedding pipeline

A Node.js prototype that prepares product catalogs from any store schema for semantic search. It works out which
fields of a product JSON should be embedded (searchable text) and which should become filter metadata, builds the
embedding text, and upserts it to a vector database. Store webhooks (for example Shopify) feed single products
through the same pipeline.

## How it works

1. **Hybrid field categorization** (`ai3/hybrid-embedding-system.js`)
   - Rule-based first: regex patterns that always mark a field path as "embed" or "filter".
   - A local LLM (Ollama, `llama3.1`) is asked only for the fields the rules can't decide.
   - **Schema-aware cache:** each product schema is fingerprinted with MD5, so products with the same shape reuse
     the earlier decision without another LLM call; the cache evicts least-recently-used entries.
   - LLM calls have a timeout, retries with increasing delay, and run in batches with configurable concurrency.
2. **Vector DB payload** (`formatForVectorDB`): embedding text plus filter metadata, namespaced per store.
3. **Upsert** (`ai3/main.js`): embeddings via OpenAI `text-embedding-3-small`, upserted to Pinecone in batches.
4. **Webhook sync** (`handleProductWebhook`): a product create/update event goes through steps 1-2 and returns the
   payload ready for upsert.
5. **Query side** (`llm/init.js`, `nun.js`): a LangChain `ChatOllama` model with a Zod schema extracts structured
   intent (category, brand, budget, color, size, specifications) from a natural-language query.

## Layout

| Path | What it is |
|---|---|
| `ai3/` | Latest version: hybrid categorization engine, cache, batch pipeline, Pinecone upsert, webhook handler |
| `ai2/` | Earlier version: LLM-only categorization prompts and an observer-based Ollama LLM service with metrics |
| `ai/` | First experiments: sample product JSON and the field-extraction prompt |
| `llm/init.js` | LangChain + Zod intent extraction model |
| `nun.js` | LLM client with strategy/observer pattern and Zod-validated config |
| `db/pool.js` | Placeholder for the database pool |

## Run the demo

Needs Node.js 18+ and [Ollama](https://ollama.com) running locally with `llama3.1`.

```bash
npm install
ollama pull llama3.1
node ai3/main.js
```

The demo processes the sample product in `ai3/main.js`. The Pinecone upsert needs your own OpenAI client and
Pinecone index passed in.

## Status

This is a working prototype, not a packaged library. `ai3/` is the current code; `ai2/` and `ai/` are kept to show
how the design evolved. `llm/init.js` imports a base model and error classes that are not in this repo, and
`db/pool.js` is a stub.

## License

MIT
