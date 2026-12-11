import { ChatOllama } from '@langchain/community/chat_models/ollama';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { z } from 'zod';
import { BaseAIModel } from './base.model.js';
import { ValidationError } from './domain.errors.js';

export class LangChainModel extends BaseAIModel {
  constructor(config) {
    super(config);
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;

    this.model = new ChatOllama({
      baseUrl: this.config.OLLAMA_API_URL,
      model: this.config.MODEL,
      temperature: this.config.TEMPERATURE,
      timeout: this.config.TIMEOUT || 15000,
    });

    this.intentSchema = z.object({
      category: z.string().nullable(),
      color: z.string().nullable(),
      brand: z.string().nullable(),
      budget: z.number().nullable(),
      size: z.string().nullable(),
      specifications: z.record(z.string(), z.string()).optional(),
      confidence: z.number().min(0).max(1),
      urgency: z.enum(['low', 'medium', 'high']).optional(),
    });

    this.parser = StructuredOutputParser.fromZodSchema(this.intentSchema);

    this.intentPrompt = ChatPromptTemplate.fromTemplate(`
      Extract shopping intent from: {query}
      User preferences: {prefs}
      Recent messages: {history}

      Return JSON with category, brand, color, budget, size, confidence (0-1), urgency.
      Use null for missing info.

      {format_instructions}
    `);

    this.responsePrompt = ChatPromptTemplate.fromTemplate(`
      Generate a helpful shopping response.
      
      Query: {query}
      Extracted Intent: {intent}
      Available Products: {products}
      
      Requirements:
      1. Be concise and natural
      2. Highlight key product features
      3. Suggest alternatives if relevant
      4. Ask follow-up questions if needed
      
      Response should be conversational and helpful.
    `);

    this.initialized = true;
    logger.info('LangChain model initialized successfully');
  }

  async extractIntent(query, context = {}) {
    const startTime = Date.now();
    
    try {
      if (!this.initialized) await this.initialize();

      const chain = this.intentPrompt.pipe(this.model).pipe(this.parser);
      
      const result = await chain.invoke({
        query: query.trim(),
        prefs: JSON.stringify(context.preferences || {}),
        history: (context.history || []).slice(-3).join(', '),
        format_instructions: this.parser.getFormatInstructions(),
      });

      // Basic cleanup and validation
      if (result.confidence < 0.1) result.confidence = 0.1;
      if (result.category) result.category = result.category.toLowerCase();
      
      metrics.recordIntentExtraction(Date.now() - startTime, true);
      return result;

    } catch (error) {
      metrics.recordIntentExtraction(Date.now() - startTime, false);
      logger.error('Intent extraction failed', { error: error.message, query });
      throw new ValidationError('Failed to extract intent: ' + error.message);
    }
  }

  async generateResponse(query, intent, products = []) {
    const startTime = Date.now();
    
    try {
      if (!this.initialized) await this.initialize();

      const chain = this.responsePrompt.pipe(this.model);
      
      const productSummaries = products.map(p => 
        `${p.title} (${p.brand}) - $${p.price}${p.color ? `, ${p.color}` : ''}`
      ).join('; ');

      const response = await chain.invoke({
        query,
        intent: JSON.stringify(intent),
        products: productSummaries,
      });

      metrics.recordResponseGeneration(Date.now() - startTime, true);
      return response.content;

    } catch (error) {
      metrics.recordResponseGeneration(Date.now() - startTime, false);
      logger.error('Response generation failed', { error: error.message, query });
      throw new ValidationError('Failed to generate response: ' + error.message);
    }
  }

  async generateEmbeddings(text) {
    throw new Error('Embeddings not implemented for this model');
  }

  async validateResponse(response) {
    if (!response || typeof response !== 'string') {
      throw new ValidationError('Invalid response format');
    }
    return true;
  }
}
