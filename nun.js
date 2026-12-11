import axios from "axios";
import { z } from "zod";

/* ------------------------------------------------------------------------
   ZOD SCHEMAS FOR VALIDATION
------------------------------------------------------------------------ */

const StreamEventSchema = z.object({
  event: z.enum(["start", "chunk", "end", "error"]),
  data: z.any(),
  timestamp: z.date().default(() => new Date()),
});

const LLMResponseSchema = z.object({
  text: z.string(),
  metadata: z.object({
    model: z.string(),
    totalTokens: z.number().optional(),
    duration: z.number().optional(),
  }).optional(),
});

const StructuredResponseSchema = z.object({
  summary: z.string().describe("A concise summary of the response"),
  keyPoints: z.array(z.string()).describe("Main points from the response"),
  confidence: z.number().min(0).max(1).describe("Confidence score"),
});

// Schema for initialization only (no prompt required)
const InitConfigSchema = z.object({
  model: z.string().optional().default("llama3.2:3b"),
  temperature: z.number().min(0).max(2).optional().default(0.7),
  maxTokens: z.number().positive().optional(),
});

// Schema for generation (prompt required)
const PromptInputSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty"),
  model: z.string().optional().default("llama3.2:3b"),
  temperature: z.number().min(0).max(2).optional().default(0.7),
  maxTokens: z.number().positive().optional(),
});

const InputDataSchema = z.object({
  actualjson: z.any(),
});

/* ------------------------------------------------------------------------
   INTERFACES LAYER
------------------------------------------------------------------------ */

class ILLMStrategy {
  async init(config) { throw new Error("Not implemented"); }
  async generate(prompt, options) { throw new Error("Not implemented"); }
  async stream(prompt, options, callbacks) { throw new Error("Not implemented"); }
}

class IObserver {
  update(event, data) { throw new Error("Not implemented"); }
}

/* ------------------------------------------------------------------------
   STATE MANAGER
------------------------------------------------------------------------ */

class LLMStateManager {
  constructor() {
    this.state = {
      loading: false,
      receivedChunks: 0,
      started: false,
      ended: false,
      finalText: "",
      errors: [],
      startTime: null,
      endTime: null,
    };
  }

  setState(partial) {
    this.state = { ...this.state, ...partial };
  }

  getState() {
    return this.state;
  }

  getDuration() {
    if (this.state.startTime && this.state.endTime) {
      return this.state.endTime - this.state.startTime;
    }
    return null;
  }

  reset() {
    this.state = {
      loading: false,
      receivedChunks: 0,
      started: false,
      ended: false,
      finalText: "",
      errors: [],
      startTime: null,
      endTime: null,
    };
  }
}

/* ------------------------------------------------------------------------
   OBSERVER MANAGER
------------------------------------------------------------------------ */

class LLMObserverManager {
  constructor() {
    this.observers = [];
  }

  subscribe(observer) {
    if (!(observer instanceof IObserver)) {
      throw new Error("Observer must extend IObserver");
    }
    this.observers.push(observer);
  }

  unsubscribe(observer) {
    this.observers = this.observers.filter(obs => obs !== observer);
  }

  notify(event, data) {
    const validated = StreamEventSchema.parse({ event, data });

    for (const observer of this.observers) {
      try {
        observer.update(validated.event, validated.data);
      } catch (error) {
        console.error("Observer error:", error);
      }
    }
  }
}

/* ------------------------------------------------------------------------
   DIRECT OLLAMA STRATEGY - FIXED VERSION
------------------------------------------------------------------------ */

class DirectOllamaStrategy extends ILLMStrategy {
  constructor() {
    super();
    this.baseUrl = "http://localhost:11434";
    this.config = null;
  }

  async init(config) {
    const validated = InitConfigSchema.parse(config);
    this.config = validated;
    return true;
  }

  async generate(prompt, options = {}) {
    if (!this.config) {
      throw new Error("Strategy not initialized. Call init() first.");
    }

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: options.model || this.config.model,
          prompt: prompt,
          stream: false,
          options: {
            temperature: options.temperature || this.config.temperature,
          },
        }
      );

      return LLMResponseSchema.parse({
        text: response.data.response,
        metadata: {
          model: options.model || this.config.model,
          totalTokens: response.data.eval_count || 0,
          duration: response.data.total_duration || 0,
        },
      });
    } catch (error) {
      throw new Error(`Generation failed: ${error.message}`);
    }
  }

  async stream(prompt, options, callbacks) {
    if (!this.config) {
      throw new Error("Strategy not initialized. Call init() first.");
    }

    return new Promise((resolve, reject) => {
      let fullText = "";
      // ✅ FIX: Initialize metadata with model upfront
      let metadata = {
        model: options.model || this.config.model,
        totalTokens: 0,
        duration: 0,
      };

      axios
        .post(
          `${this.baseUrl}/api/generate`,
          {
            model: options.model || this.config.model,
            prompt: prompt,
            stream: true,
            options: {
              temperature: options.temperature || this.config.temperature,
            },
          },
          { responseType: "stream" }
        )
        .then((response) => {
          callbacks.onStart?.();

          response.data.on("data", (chunk) => {
            const lines = chunk.toString().trim().split("\n");

            for (const line of lines) {
              try {
                const json = JSON.parse(line);

                if (json.response) {
                  fullText += json.response;
                  callbacks.onChunk?.(json.response);
                }

                if (json.done) {
                  // Update metadata when stream completes
                  metadata.totalTokens = json.eval_count || 0;
                  metadata.duration = json.total_duration || 0;
                }
              } catch (err) {
                // Ignore incomplete JSON chunks
              }
            }
          });

          response.data.on("end", () => {
            callbacks.onEnd?.(fullText);
            
            // ✅ FIX: Ensure metadata is complete before validation
            const responseData = {
              text: fullText,
              metadata: metadata,
            };

            try {
              const validated = LLMResponseSchema.parse(responseData);
              resolve(validated);
            } catch (validationError) {
              console.error("⚠️  Response validation failed:", validationError.message);
              // Return unvalidated but structured response as fallback
              resolve(responseData);
            }
          });

          response.data.on("error", (error) => {
            callbacks.onError?.(error);
            reject(new Error(`Streaming failed: ${error.message}`));
          });
        })
        .catch((error) => {
          callbacks.onError?.(error);
          reject(new Error(`Streaming failed: ${error.message}`));
        });
    });
  }
}

/* ------------------------------------------------------------------------
   STRUCTURED OUTPUT STRATEGY WITH ZOD VALIDATION
------------------------------------------------------------------------ */

class StructuredOllamaStrategy extends DirectOllamaStrategy {
  constructor(outputSchema = StructuredResponseSchema) {
    super();
    this.outputSchema = outputSchema;
  }

  async generate(prompt, options = {}) {
    if (!this.config) {
      throw new Error("Strategy not initialized. Call init() first.");
    }

    try {
      const formatInstructions = `
You must respond with ONLY valid JSON that matches this structure:
${JSON.stringify(this.outputSchema.shape, null, 2)}

Do not include any text before or after the JSON.
`;

      const structuredPrompt = `${prompt}\n\n${formatInstructions}`;

      const response = await axios.post(
        `${this.baseUrl}/api/generate`,
        {
          model: options.model || this.config.model,
          prompt: structuredPrompt,
          stream: false,
          options: {
            temperature: options.temperature || this.config.temperature,
          },
        }
      );

      let parsedData;
      try {
        const cleaned = response.data.response.trim();
        const jsonMatch = cleaned.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || 
                         cleaned.match(/(\{[\s\S]*\})/);
        const jsonStr = jsonMatch ? jsonMatch[1] : cleaned;
        parsedData = JSON.parse(jsonStr);
        
        const validated = this.outputSchema.parse(parsedData);
        
        return {
          text: JSON.stringify(validated, null, 2),
          structured: validated,
          metadata: {
            model: options.model || this.config.model,
            parsed: true,
            totalTokens: response.data.eval_count || 0,
          },
        };
      } catch (parseError) {
        console.warn("⚠️  Failed to parse structured output:", parseError.message);
        return {
          text: response.data.response,
          structured: null,
          metadata: {
            model: options.model || this.config.model,
            parsed: false,
            parseError: parseError.message,
          },
        };
      }
    } catch (error) {
      throw new Error(`Structured generation failed: ${error.message}`);
    }
  }
}

/* ------------------------------------------------------------------------
   FACTORY
------------------------------------------------------------------------ */

class LLMFactory {
  static getStrategy(provider = "ollama", useStructured = false) {
    switch (provider) {
      case "ollama":
        return useStructured
          ? new StructuredOllamaStrategy()
          : new DirectOllamaStrategy();
      default:
        throw new Error(`Unknown LLM provider: ${provider}`);
    }
  }
}

/* ------------------------------------------------------------------------
   LLM SERVICE
------------------------------------------------------------------------ */

class LLMService {
  constructor(provider = "ollama", useStructured = false) {
    this.strategy = LLMFactory.getStrategy(provider, useStructured);
    this.stateManager = new LLMStateManager();
    this.observerManager = new LLMObserverManager();
    this.initialized = false;
  }

  addObserver(observer) {
    this.observerManager.subscribe(observer);
  }

  removeObserver(observer) {
    this.observerManager.unsubscribe(observer);
  }

  async initialize(config = {}) {
    try {
      await this.strategy.init(config);
      this.initialized = true;
      return true;
    } catch (error) {
      throw new Error(`Initialization failed: ${error.message}`);
    }
  }

  async generate(prompt, options = {}) {
    if (!this.initialized) {
      await this.initialize(options);
    }

    try {
      const validated = PromptInputSchema.parse({ prompt, ...options });

      this.stateManager.setState({
        loading: true,
        started: true,
        startTime: Date.now(),
      });
      this.observerManager.notify("start", { prompt: validated.prompt });

      const response = await this.strategy.generate(validated.prompt, validated);

      this.stateManager.setState({
        loading: false,
        ended: true,
        finalText: response.text,
        endTime: Date.now(),
      });
      this.observerManager.notify("end", response);

      return response;
    } catch (error) {
      this.stateManager.setState({
        loading: false,
        errors: [...this.stateManager.getState().errors, error.message],
      });
      this.observerManager.notify("error", error);
      throw error;
    }
  }

  async stream(prompt, options = {}) {
    if (!this.initialized) {
      await this.initialize(options);
    }

    try {
      const validated = PromptInputSchema.parse({ prompt, ...options });

      this.stateManager.setState({
        loading: true,
        started: true,
        startTime: Date.now(),
      });

      const callbacks = {
        onStart: () => {
          this.observerManager.notify("start", { prompt: validated.prompt });
        },
        onChunk: (chunk) => {
          const current = this.stateManager.getState().finalText + chunk;
          this.stateManager.setState({
            finalText: current,
            receivedChunks: this.stateManager.getState().receivedChunks + 1,
          });
          this.observerManager.notify("chunk", chunk);
        },
        onEnd: (fullText) => {
          this.stateManager.setState({
            loading: false,
            ended: true,
            finalText: fullText,
            endTime: Date.now(),
          });
          this.observerManager.notify("end", fullText);
        },
        onError: (error) => {
          this.stateManager.setState({
            loading: false,
            errors: [...this.stateManager.getState().errors, error.message],
          });
          this.observerManager.notify("error", error);
        },
      };

      return await this.strategy.stream(validated.prompt, validated, callbacks);
    } catch (error) {
      this.observerManager.notify("error", error);
      throw error;
    }
  }

  getMetrics() {
    const state = this.stateManager.getState();
    return {
      duration: this.stateManager.getDuration(),
      chunks: state.receivedChunks,
      errors: state.errors.length,
      textLength: state.finalText.length,
    };
  }

  reset() {
    this.stateManager.reset();
  }
}

/* ------------------------------------------------------------------------
   OBSERVERS
------------------------------------------------------------------------ */

class ConsoleLoggerObserver extends IObserver {
  update(event, data) {
    const timestamp = new Date().toISOString();
    switch (event) {
      case "start":
        console.log(`🔵 [${timestamp}] Stream started`);
        break;
      case "chunk":
        process.stdout.write(data);
        break;
      case "end":
        console.log(`\n🔴 [${timestamp}] Stream ended\n`);
        break;
      case "error":
        console.error(`❌ [${timestamp}] Error:`, data.message);
        break;
    }
  }
}

class MetricsObserver extends IObserver {
  constructor() {
    super();
    this.metrics = {
      startTime: null,
      endTime: null,
      chunks: 0,
      errors: 0,
    };
  }

  update(event, data) {
    switch (event) {
      case "start":
        this.metrics.startTime = Date.now();
        break;
      case "chunk":
        this.metrics.chunks++;
        break;
      case "end":
        this.metrics.endTime = Date.now();
        const duration = this.metrics.endTime - this.metrics.startTime;
        console.log("\n📊 Metrics:", {
          duration: `${duration}ms (${(duration / 1000).toFixed(2)}s)`,
          chunks: this.metrics.chunks,
          errors: this.metrics.errors,
        });
        break;
      case "error":
        this.metrics.errors++;
        break;
    }
  }
}

/* ------------------------------------------------------------------------
   CUSTOM PROMPT PROCESSING
------------------------------------------------------------------------ */

export async function processWithCustomPrompt(promptFunction, jsonData, options = {}) {
  try {
    const validatedData = InputDataSchema.parse(jsonData);

    console.log("📦 Input JSON Preview:");
    const preview = JSON.stringify(validatedData.actualjson, null, 2);
    console.log(preview.length > 500 ? preview.substring(0, 500) + "..." : preview);

    const prompt = promptFunction(JSON.stringify(validatedData.actualjson));
    console.log("\n📝 Generated Prompt:");
    console.log(`   Length: ${prompt.length} characters`);
    console.log(`   Preview: ${prompt.substring(0, 200)}...`);

    // ✅ FIX: Destructure options properly
    const {
      mode = "basic",
      model = "llama3.2:3b",
      temperature = 0.7,
      useStructured = false,
    } = options;

    console.log('Options:', options);

    const llm = new LLMService("ollama", useStructured);
    llm.addObserver(new ConsoleLoggerObserver());
    llm.addObserver(new MetricsObserver());

    await llm.initialize({ model, temperature });

    let response;

    console.log(`\n🚀 Starting ${mode} mode with model: ${model}\n`);
    console.log("─".repeat(60));

    switch (mode) {
      case "stream":
        response = await llm.stream(prompt, { model, temperature });
        break;

      case "structured":
        response = await llm.generate(prompt, { model, temperature });
        if (response.structured) {
          console.log("\n✅ Parsed Structured Output:");
          console.log(JSON.stringify(response.structured, null, 2));
        }
        break;

      default:
        response = await llm.generate(prompt, { model, temperature });
        console.log("\n📄 Response:", response.text);
        break;
    }

    console.log("\n─".repeat(60));
    console.log("✅ Generation Complete!");
    console.log("📈 Final Metrics:", llm.getMetrics());

    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error("❌ Validation Error:", error.errors);
    } else {
      console.error("❌ Error:", error.message);
    }
    throw error;
  }
}

/* ------------------------------------------------------------------------
   MAIN EXECUTION
------------------------------------------------------------------------ */

import { newPromt_5 } from "./ai/promt/p2.js";
import data_1 from "./ai/json/json.js";

async function main() {
  console.log("╔═════════════════════════════════════════════════════════╗");
  console.log("║  LangChain + Zod Enhanced LLM Service (Ollama)         ║");
  console.log("╚═════════════════════════════════════════════════════════╝\n");

  try {
    await processWithCustomPrompt(newPromt_5, data_1, {
      mode: "stream",
      model: "llama3.1:latest",
      temperature: 1.0,
    });
  } catch (error) {
    console.error("\n❌ Main execution failed:", error);
    process.exit(1);
  }
}

main().catch(console.error);

/* ------------------------------------------------------------------------
   UTILITY FUNCTIONS
------------------------------------------------------------------------ */

export async function simpleUsage() {
  const prompt = newPrompt_4(JSON.stringify(data_1.actualjson));
  const llm = new LLMService("ollama");
  llm.addObserver(new ConsoleLoggerObserver());
  const response = await llm.generate(prompt);
  return response.text;
}

export async function batchProcess(promptDataPairs, options = {}) {
  const results = [];
  for (const { promptFn, data } of promptDataPairs) {
    console.log(`\n${"═".repeat(60)}`);
    console.log("Processing batch item...");
    try {
      const result = await processWithCustomPrompt(promptFn, data, options);
      results.push({ success: true, result });
    } catch (error) {
      results.push({ success: false, error: error.message });
    }
  }
  return results;
}