// ============================================================================
// LLM SERVICE (ES MODULE)
// Ollama-backed, observer-based, metrics-aware
// ============================================================================
import axios from "axios";
const OLLAMA_ENDPOINT = 'http://localhost:11434/api/generate';

// ============================================================================
// LLM SERVICE
// ============================================================================

class LLMService {
  constructor(provider = 'ollama', debug = false) {
    this.provider = provider;
    this.debug = debug;

    this.model = null;
    this.temperature = 0.3;

    this.observers = [];

    this.metrics = {
      requests: 0,
      totalDurationMs: 0,
      lastDurationMs: 0
    };
  }

  addObserver(observer) {
    this.observers.push(observer);
  }

  notify(event, payload) {
    for (const observer of this.observers) {
      if (typeof observer[event] === 'function') {
        observer[event](payload);
      }
    }
  }

  async initialize({ model, temperature }) {
    this.model = model;
    this.temperature = temperature ?? this.temperature;
  }

  // --------------------------------------------------------------------------
  // NON-STREAMING GENERATION
  // --------------------------------------------------------------------------

  async generate(prompt, options = {}) {
    const start = Date.now();
    this.metrics.requests++;

    this.notify('onRequestStart', { prompt });

    const res = await fetch(OLLAMA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      stream: false,
      body: JSON.stringify({
        model: options.model || this.model,
        prompt,
        temperature: options.temperature ?? this.temperature,
        stream: false
      })
    });

    if (!res.ok) {
      throw new Error(`LLM generate failed (${res.status})`);
    }

    const data = await res.json();
    const duration = Date.now() - start;

    this.metrics.lastDurationMs = duration;
    this.metrics.totalDurationMs += duration;

    this.notify('onRequestEnd', { duration });

    return {
      text: data.response,
      raw: data
    };
  }

  // --------------------------------------------------------------------------
  // STREAMING GENERATION
  // --------------------------------------------------------------------------

  async stream(prompt, options = {}) {
    const start = Date.now();
    this.metrics.requests++;

    this.notify('onRequestStart', { prompt });

    const res = await axios
      .post(
        OLLAMA_ENDPOINT,
        {
          model: options.model || this.model,
          prompt,
          stream: true,
          options: {
            temperature: options.temperature || this.temperature,
          },
        },
        { responseType: "stream" }
      )

    if (!res.ok || !res.body) {
      throw new Error(`LLM stream failed (${res.status})`);
    }

    let fullText = '';

    for await (const chunk of res.body) {
      const lines = chunk
        .toString()
        .split('\n')
        .filter(Boolean);

      for (const line of lines) {
        const parsed = JSON.parse(line);

        if (parsed.response) {
          fullText += parsed.response;
          this.notify('onToken', parsed.response);
        }
      }
    }

    const duration = Date.now() - start;

    this.metrics.lastDurationMs = duration;
    this.metrics.totalDurationMs += duration;

    this.notify('onRequestEnd', { duration });

    return { text: fullText };
  }

  // --------------------------------------------------------------------------
  // METRICS
  // --------------------------------------------------------------------------

  getMetrics() {
    return {
      ...this.metrics,
      averageDurationMs:
        this.metrics.requests === 0
          ? 0
          : Math.round(this.metrics.totalDurationMs / this.metrics.requests)
    };
  }
}

// ============================================================================
// OBSERVERS
// ============================================================================

class ConsoleLoggerObserver {
  onRequestStart() {
    console.log('🧠 LLM request started');
  }

  onToken(token) {
    process.stdout.write(token);
  }

  onRequestEnd({ duration }) {
    console.log(`\n🕒 LLM completed in ${duration} ms`);
  }

  onError(error) {
    console.error('❌ LLM error:', error);
  }
}

class MetricsObserver {
  onRequestEnd({ duration }) {
    console.log(`📊 Metrics captured (duration=${duration}ms)`);
  }
}

// ============================================================================
// ES-MODULE EXPORTS
// ============================================================================

export {
  LLMService,
  ConsoleLoggerObserver,
  MetricsObserver
};
