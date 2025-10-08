/**
 * Task 1: Contract Validation Setup
 * JSON Schema validation for all message contracts using Ajv
 */
import Ajv, { ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

// Import contract schemas
import messagesSchema from '../../../specs/001-working-youtube-chrome/contracts/messages.schema.json';
import contentScriptSchema from '../../../specs/001-working-youtube-chrome/contracts/content-script.schema.json';
import ollamaSchema from '../../../specs/001-working-youtube-chrome/contracts/ollama.schema.json';
import syncExportSchema from '../../../specs/001-working-youtube-chrome/contracts/sync-export.schema.json';

// Import contract types
import type { ExtensionMessage } from '../../../specs/001-working-youtube-chrome/contracts/messages';
import type { ContentScriptEvent } from '../../../specs/001-working-youtube-chrome/contracts/content-script';
import type { SyncExportDocument } from '../../../specs/001-working-youtube-chrome/contracts/sync-export';
import type { 
  OllamaGenerateRequestPayload, 
  OllamaChatRequestPayload,
  OllamaStreamChunk 
} from '../../../specs/001-working-youtube-chrome/contracts/ollama';

class ContractValidator {
  private ajv: Ajv;
  private validators: Map<string, ValidateFunction> = new Map();

  constructor() {
    this.ajv = new Ajv({ 
      allErrors: true, 
      verbose: true,
      strict: false // Allow additional properties for flexibility
    });
    addFormats(this.ajv); // Add date-time, uri, etc. formats
    
    this.setupValidators();
  }

  private setupValidators(): void {
    // Add the full ollama schema first to resolve $refs
    this.ajv.addSchema(ollamaSchema, 'ollama');
    
    // Register all contract schemas
    this.validators.set('messages', this.ajv.compile(messagesSchema));
    this.validators.set('content-script', this.ajv.compile(contentScriptSchema));
    this.validators.set('sync-export', this.ajv.compile(syncExportSchema));
    
    // Now compile Ollama sub-schemas with proper $refs resolution
    if (ollamaSchema.$defs) {
      this.validators.set('ollama-generate', this.ajv.compile({
        $ref: 'ollama#/$defs/ollamaGenerateRequestPayload'
      }));
      this.validators.set('ollama-chat', this.ajv.compile({
        $ref: 'ollama#/$defs/ollamaChatRequestPayload'
      }));
      this.validators.set('ollama-chunk', this.ajv.compile({
        $ref: 'ollama#/$defs/ollamaStreamChunk'
      }));
    }
  }

  /**
   * Validate extension runtime messages (popup ↔ background ↔ content)
   */
  validateMessage(message: unknown): message is ExtensionMessage {
    const validator = this.validators.get('messages');
    if (!validator) throw new Error('Messages validator not found');
    
    const isValid = validator(message);
    if (!isValid) {
      console.error('Message validation failed:', validator.errors);
      return false;
    }
    return true;
  }

  /**
   * Validate content script events from YouTube pages
   */
  validateContentScriptEvent(event: unknown): event is ContentScriptEvent {
    const validator = this.validators.get('content-script');
    if (!validator) throw new Error('Content script validator not found');
    
    const isValid = validator(event);
    if (!isValid) {
      console.error('Content script event validation failed:', validator.errors);
      return false;
    }
    return true;
  }

  /**
   * Validate Ollama API requests
   */
  validateOllamaGenerate(payload: unknown): payload is OllamaGenerateRequestPayload {
    const validator = this.validators.get('ollama-generate');
    if (!validator) throw new Error('Ollama generate validator not found');
    
    const isValid = validator(payload);
    if (!isValid) {
      console.error('Ollama generate validation failed:', validator.errors);
      return false;
    }
    return true;
  }

  validateOllamaChat(payload: unknown): payload is OllamaChatRequestPayload {
    const validator = this.validators.get('ollama-chat');
    if (!validator) throw new Error('Ollama chat validator not found');
    
    const isValid = validator(payload);
    if (!isValid) {
      console.error('Ollama chat validation failed:', validator.errors);
      return false;
    }
    return true;
  }

  validateOllamaChunk(chunk: unknown): chunk is OllamaStreamChunk {
    const validator = this.validators.get('ollama-chunk');
    if (!validator) throw new Error('Ollama chunk validator not found');
    
    const isValid = validator(chunk);
    if (!isValid) {
      console.error('Ollama chunk validation failed:', validator.errors);
      return false;
    }
    return true;
  }

  /**
   * Validate cloud sync export documents
   */
  validateSyncExport(document: unknown): document is SyncExportDocument {
    const validator = this.validators.get('sync-export');
    if (!validator) throw new Error('Sync export validator not found');
    
    const isValid = validator(document);
    if (!isValid) {
      console.error('Sync export validation failed:', validator.errors);
      return false;
    }
    return true;
  }

  /**
   * Get detailed validation errors for debugging
   */
  getLastErrors(validatorName: string): string[] {
    const validator = this.validators.get(validatorName);
    if (!validator || !validator.errors) return [];
    
    return validator.errors.map(error => 
      `${error.instancePath}: ${error.message} (received: ${JSON.stringify(error.data)})`
    );
  }
}

// Export singleton instance
export const contractValidator = new ContractValidator();

// Export validation functions for convenience
export const {
  validateMessage,
  validateContentScriptEvent,
  validateOllamaGenerate,
  validateOllamaChat,
  validateOllamaChunk,
  validateSyncExport
} = contractValidator;