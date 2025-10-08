/**
 * Contracts for interacting with the local Ollama HTTP API.
 */
export interface OllamaOptions {
  temperature?: number;
  top_p?: number;
  top_k?: number;
  repeat_penalty?: number;
  num_predict?: number;
}

export interface OllamaGenerateRequestPayload {
  model: string;
  prompt: string;
  stream?: boolean;
  options?: OllamaOptions;
  context?: number[];
  vars?: Record<string, string>;
  metadata: InsightPromptMetadata;
}

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaChatRequestPayload {
  model: string;
  messages: OllamaChatMessage[];
  stream?: boolean;
  options?: OllamaOptions;
  metadata: InsightPromptMetadata;
}

export interface InsightPromptMetadata {
  videoEntryId: string;
  youtubeId: string;
  insightDepth: 'concise' | 'standard' | 'extended';
  requestedAt: string; // ISO timestamp
}

export interface OllamaStreamChunk {
  model: string;
  created_at: string; // ISO timestamp from Ollama
  response: string;
  done: boolean;
  total_duration?: number;
  eval_count?: number;
  is_cached?: boolean;
  error?: string;
}
