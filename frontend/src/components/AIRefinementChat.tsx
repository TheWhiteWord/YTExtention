/**
 * Task 4d: Interactive Refinement UI - AIRefinementChat Component
 * 
 * Provides a natural language chat interface for users to iteratively refine
 * AI-generated entries through conversational interactions.
 */

import React, { useState, useRef, useEffect } from 'react';
import type { 
  AIEntryPreview as AIEntryPreviewData,
  AIEntryRefined 
} from '@contracts/messages';
import { LoadingSpinner } from './shared/LoadingSpinner';

export interface AIRefinementChatProps {
  youtubeId: string;
  requestId: string;
  onRefinementPrompt: (prompt: string) => Promise<void>;
  isRefining: boolean;
  currentEntry: any;
  aiReasoning: AIEntryPreviewData['aiReasoning'];
  refinedEntry?: AIEntryRefined;
}

interface ChatMessage {
  id: string;
  type: 'user' | 'ai' | 'system';
  content: string;
  timestamp: Date;
  metadata?: {
    confidence?: number;
    refinementType?: string;
    changesApplied?: string[];
  };
}

interface RefinementSuggestion {
  id: string;
  text: string;
  category: 'content' | 'tags' | 'connections' | 'summary' | 'general';
  icon: string;
}

const REFINEMENT_SUGGESTIONS: RefinementSuggestion[] = [
  {
    id: 'focus-technical',
    text: 'Focus more on technical details and implementation',
    category: 'content',
    icon: '🔧'
  },
  {
    id: 'educational-context',
    text: 'Emphasize learning objectives and educational value', 
    category: 'content',
    icon: '📚'
  },
  {
    id: 'business-value',
    text: 'Highlight business applications and ROI',
    category: 'content', 
    icon: '💼'
  },
  {
    id: 'personal-relevance',
    text: 'Make this more relevant to my current projects',
    category: 'content',
    icon: '🎯'
  },
  {
    id: 'improve-tags',
    text: 'Suggest better tags based on the content',
    category: 'tags',
    icon: '🏷️'
  },
  {
    id: 'find-connections',
    text: 'Find more connections to my existing videos',
    category: 'connections',
    icon: '🔗'
  },
  {
    id: 'shorter-summary',
    text: 'Make the summary more concise',
    category: 'summary',
    icon: '📝'
  },
  {
    id: 'detailed-summary',
    text: 'Provide more detailed analysis and insights',
    category: 'summary',
    icon: '📋'
  }
];

export const AIRefinementChat: React.FC<AIRefinementChatProps> = ({
  requestId,
  onRefinementPrompt,
  isRefining,
  aiReasoning,
  refinedEntry
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [selectedSuggestion, setSelectedSuggestion] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Initialize conversation with AI reasoning
  useEffect(() => {
    if (messages.length === 0) {
      const initialMessage: ChatMessage = {
        id: 'initial-reasoning',
        type: 'ai',
        content: `I've analyzed your video and here's my reasoning:

**Category Selection:** ${aiReasoning.categoryRationale}

**Tag Selection:** ${aiReasoning.tagSelectionLogic}

**Connection Discovery:** ${aiReasoning.connectionLogic}

What would you like me to improve or adjust? You can use the suggestions below or describe what changes you'd like to see.`,
        timestamp: new Date()
      };
      setMessages([initialMessage]);
    }
  }, [aiReasoning, messages.length]);

  // Add refined entry response when available
  useEffect(() => {
    if (refinedEntry && refinedEntry.requestId === requestId) {
      const refinementMessage: ChatMessage = {
        id: `refinement-${refinedEntry.iterationNumber}`,
        type: 'ai', 
        content: `I've updated your entry based on your feedback:

${refinedEntry.refinementExplanation}

The changes have been applied to your entry. Is there anything else you'd like me to adjust?`,
        timestamp: new Date(),
        metadata: {
          confidence: 0.85,
          refinementType: 'user-feedback',
          changesApplied: ['content', 'tags', 'connections']
        }
      };
      
      setMessages(prev => {
        // Avoid duplicating the message
        if (prev.some(msg => msg.id === refinementMessage.id)) {
          return prev;
        }
        return [...prev, refinementMessage];
      });
    }
  }, [refinedEntry, requestId]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (content: string) => {
    if (!content.trim() || isRefining) return;

    // Add user message
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      type: 'user',
      content: content.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setSelectedSuggestion(null);

    // Add thinking indicator
    const thinkingMessage: ChatMessage = {
      id: `thinking-${Date.now()}`,
      type: 'system',
      content: 'AI is thinking...',
      timestamp: new Date()
    };

    setMessages(prev => [...prev, thinkingMessage]);

    try {
      await onRefinementPrompt(content);
      
      // Remove thinking message
      setMessages(prev => prev.filter(msg => msg.id !== thinkingMessage.id));
    } catch (error) {
      // Remove thinking message and add error
      setMessages(prev => {
        const filtered = prev.filter(msg => msg.id !== thinkingMessage.id);
        return [...filtered, {
          id: `error-${Date.now()}`,
          type: 'system',
          content: 'Sorry, there was an error processing your request. Please try again.',
          timestamp: new Date()
        }];
      });
    }
  };

  const handleSuggestionClick = (suggestion: RefinementSuggestion) => {
    setSelectedSuggestion(suggestion.id);
    setInputValue(suggestion.text);
    inputRef.current?.focus();
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(inputValue);
    }
  };

  return (
    <div className="ai-refinement-chat h-full flex flex-col">
      {/* Chat Header */}
      <div className="bg-blue-50 p-4 rounded-t-lg border-b">
        <h3 className="font-semibold text-blue-900 flex items-center">
          <span className="mr-2">🤖</span>
          AI Refinement Assistant
        </h3>
        <p className="text-sm text-blue-700 mt-1">
          Chat with AI to improve and personalize your video entry
        </p>
      </div>

      {/* Messages Area */}
      <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-96 min-h-[300px]">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`max-w-[80%] rounded-lg px-4 py-3 ${
              message.type === 'user'
                ? 'bg-blue-600 text-white'
                : message.type === 'ai'
                ? 'bg-gray-100 text-gray-800'
                : 'bg-yellow-50 text-yellow-800'
            }`}>
              {/* Message content */}
              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {message.content}
              </div>
              
              {/* Metadata */}
              {message.metadata && (
                <div className="mt-2 pt-2 border-t border-gray-200 text-xs opacity-75">
                  {message.metadata.confidence && (
                    <span>Confidence: {Math.round(message.metadata.confidence * 100)}%</span>
                  )}
                </div>
              )}
              
              {/* Timestamp */}
              <div className={`text-xs mt-2 opacity-75 ${
                message.type === 'user' ? 'text-blue-100' : 'text-gray-500'
              }`}>
                {message.timestamp.toLocaleTimeString()}
              </div>
            </div>
          </div>
        ))}
        
        {/* Loading indicator */}
        {isRefining && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-lg px-4 py-3 flex items-center space-x-2">
              <LoadingSpinner size="sm" />
              <span className="text-sm text-gray-600">AI is working on your refinement...</span>
            </div>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Suggestions */}
      <div className="p-4 border-t bg-gray-50">
        <div className="mb-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Quick Suggestions
          </label>
          <div className="grid grid-cols-2 gap-2">
            {REFINEMENT_SUGGESTIONS.slice(0, 6).map((suggestion) => (
              <button
                key={suggestion.id}
                onClick={() => handleSuggestionClick(suggestion)}
                disabled={isRefining}
                className={`text-left p-2 rounded-md text-sm transition-colors ${
                  selectedSuggestion === suggestion.id
                    ? 'bg-blue-100 border border-blue-300 text-blue-800'
                    : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                } disabled:opacity-50`}
              >
                <span className="mr-1">{suggestion.icon}</span>
                {suggestion.text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Input Area */}
      <div className="p-4 border-t">
        <div className="flex space-x-2">
          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Describe what you'd like me to change or improve... (Press Enter to send, Shift+Enter for new line)"
            disabled={isRefining}
            className="flex-1 resize-none border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 disabled:bg-gray-100"
            rows={2}
          />
          <button
            onClick={() => handleSendMessage(inputValue)}
            disabled={!inputValue.trim() || isRefining}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isRefining ? (
              <LoadingSpinner size="sm" color="white" />
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            )}
          </button>
        </div>
        
        <div className="mt-2 text-xs text-gray-500">
          Chat with the AI to refine your entry. Be specific about what you want to change.
        </div>
      </div>
    </div>
  );
};