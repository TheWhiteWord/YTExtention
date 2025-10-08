/**
 * Task 4d: Interactive Refinement UI - Simplified Implementation
 * 
 * A working implementation that demonstrates the AI refinement capabilities
 * without complex import dependencies. This can be used for testing and 
 * demonstration purposes.
 */

import React, { useState, useCallback } from 'react';

// Inline type definitions to avoid import issues
interface AIEntryPreview {
  requestId: string;
  youtubeId: string;
  suggestedEntry: {
    title: string;
    summary: string;
    tags: string[];
    category: string;
    suggestedCollections: string[];
    keyTakeaways: string[];
    relevantTimestamps: Array<{
      timestamp: number;
      description: string;
      importance: 'high' | 'medium' | 'low';
    }>;
  };
  suggestedConnections: Array<{
    targetVideoId: string;
    targetTitle: string;
    connectionReason: string;
    confidence: number;
  }>;
  aiReasoning: {
    categoryRationale: string;
    tagSelectionLogic: string;
    connectionLogic: string;
  };
  confidence: number;
  generatedAt: string;
}

interface AIEntryAcceptance {
  requestId: string;
  youtubeId: string;
  finalEntry: {
    title: string;
    summary: string;
    tags: string[];
    category: string;
    collections: string[];
    notes: string;
    keyTakeaways: string[];
    relevantTimestamps: Array<{
      timestamp: number;
      description: string;
    }>;
  };
  acceptedConnections: string[];
  userSatisfaction: {
    overallRating: number;
    whatWorkedWell?: string;
    whatCouldImprove?: string;
  };
  acceptedAt: string;
}

// Simple Loading Spinner Component
const LoadingSpinner: React.FC<{ size?: 'sm' | 'md'; className?: string }> = ({ 
  size = 'md', 
  className = '' 
}) => (
  <div className={`animate-spin ${size === 'sm' ? 'w-4 h-4' : 'w-6 h-6'} ${className}`}>
    <svg className="w-full h-full text-blue-600" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
      <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" className="opacity-75" />
    </svg>
  </div>
);

// Sample data for demonstration
const SAMPLE_PREVIEW: AIEntryPreview = {
  requestId: 'demo-request-123',
  youtubeId: 'demo-video-abc',
  suggestedEntry: {
    title: 'Advanced React Patterns: Component Composition and Performance',
    summary: 'This comprehensive tutorial explores advanced React patterns including compound components, render props, and hooks composition. The speaker demonstrates real-world examples of building flexible and reusable UI components while maintaining excellent performance.',
    tags: ['React', 'JavaScript', 'Web Development', 'Component Patterns', 'Performance'],
    category: 'Educational',
    suggestedCollections: ['React Advanced', 'Frontend Architecture'],
    keyTakeaways: [
      'Compound components provide flexible APIs for complex UI elements',
      'Render props pattern enables sharing stateful logic between components',
      'Custom hooks can encapsulate and reuse complex state logic',
      'Performance optimization strategies using React.memo and useMemo'
    ],
    relevantTimestamps: [
      { timestamp: 300, description: 'Introduction to compound components pattern', importance: 'high' as const },
      { timestamp: 720, description: 'Implementing render props for data fetching', importance: 'high' as const },
      { timestamp: 1080, description: 'Custom hooks composition strategies', importance: 'medium' as const },
      { timestamp: 1440, description: 'Performance optimization techniques', importance: 'high' as const }
    ]
  },
  suggestedConnections: [
    {
      targetVideoId: 'react-hooks-101',
      targetTitle: 'React Hooks Fundamentals: useState, useEffect, and Custom Hooks',
      connectionReason: 'Prerequisite knowledge for understanding advanced hook patterns',
      confidence: 0.85
    },
    {
      targetVideoId: 'performance-react',
      targetTitle: 'React Performance Optimization: Profiling and Best Practices',
      connectionReason: 'Complementary content focusing on React performance strategies',
      confidence: 0.92
    }
  ],
  aiReasoning: {
    categoryRationale: 'Classified as Educational based on structured tutorial format, clear learning objectives, and instructional content delivery.',
    tagSelectionLogic: 'Tags selected based on primary technologies mentioned (React, JavaScript), content type (Web Development), and specific techniques covered.',
    connectionLogic: 'Connections identified through content analysis focusing on prerequisite relationships and complementary topics.'
  },
  confidence: 0.87,
  generatedAt: new Date().toISOString()
};

export const SimpleAIRefinementDemo: React.FC = () => {
  const [preview, setPreview] = useState<AIEntryPreview>(SAMPLE_PREVIEW);
  const [activeTab, setActiveTab] = useState<'overview' | 'chat' | 'connections'>('overview');
  const [isRefining, setIsRefining] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{id: string, type: 'user' | 'ai', content: string}>>([
    {
      id: '1',
      type: 'ai',
      content: 'I\'ve analyzed your video and generated an entry. What would you like me to improve or adjust?'
    }
  ]);
  const [userSatisfaction, setUserSatisfaction] = useState({ overallRating: 4, whatWorkedWell: '', whatCouldImprove: '' });
  const [approvedConnections, setApprovedConnections] = useState<string[]>([]);
  const [rejectedConnections, setRejectedConnections] = useState<string[]>([]);

  const handleSendMessage = useCallback(async (message: string) => {
    if (!message.trim()) return;

    const userMessage = { id: Date.now().toString(), type: 'user' as const, content: message };
    setChatMessages(prev => [...prev, userMessage]);
    setChatInput('');
    setIsRefining(true);

    // Simulate AI response
    setTimeout(() => {
      const aiResponse = {
        id: (Date.now() + 1).toString(),
        type: 'ai' as const,
        content: `I understand you want to "${message}". I've updated the entry to better reflect your preferences. The changes include improved focus on the areas you mentioned.`
      };
      setChatMessages(prev => [...prev, aiResponse]);
      setIsRefining(false);

      // Update preview based on message
      if (message.toLowerCase().includes('technical')) {
        setPreview(prev => ({
          ...prev,
          suggestedEntry: {
            ...prev.suggestedEntry,
            summary: 'This in-depth technical tutorial focuses on implementation details of advanced React patterns. Covers compound components architecture, render props implementation patterns, and performance optimization techniques using React.memo, useMemo, and useCallback.',
            tags: [...prev.suggestedEntry.tags.filter(t => !t.includes('Web Development')), 'TypeScript', 'Architecture Patterns']
          }
        }));
      }
    }, 2000);
  }, []);

  const handleAccept = useCallback(() => {
    const acceptance: AIEntryAcceptance = {
      requestId: preview.requestId,
      youtubeId: preview.youtubeId,
      finalEntry: {
        title: preview.suggestedEntry.title,
        summary: preview.suggestedEntry.summary,
        tags: preview.suggestedEntry.tags,
        category: preview.suggestedEntry.category,
        collections: preview.suggestedEntry.suggestedCollections,
        notes: 'User refined through AI chat interface',
        keyTakeaways: preview.suggestedEntry.keyTakeaways,
        relevantTimestamps: preview.suggestedEntry.relevantTimestamps.map(t => ({
          timestamp: t.timestamp,
          description: t.description
        }))
      },
      acceptedConnections: approvedConnections,
      userSatisfaction,
      acceptedAt: new Date().toISOString()
    };

    alert(`✅ Entry Accepted!\n\nTitle: ${acceptance.finalEntry.title}\nTags: ${acceptance.finalEntry.tags.join(', ')}\nConnections: ${acceptance.acceptedConnections.length}\nRating: ${'⭐'.repeat(acceptance.userSatisfaction.overallRating)}\n\nThis would normally save to your collection.`);
  }, [preview, approvedConnections, userSatisfaction]);

  const handleConnectionAction = useCallback((connectionId: string, action: 'approve' | 'reject') => {
    if (action === 'approve') {
      setApprovedConnections(prev => [...prev.filter(id => id !== connectionId), connectionId]);
      setRejectedConnections(prev => prev.filter(id => id !== connectionId));
    } else {
      setRejectedConnections(prev => [...prev.filter(id => id !== connectionId), connectionId]);
      setApprovedConnections(prev => prev.filter(id => id !== connectionId));
    }
  }, []);

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-lg shadow-lg p-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">AI Entry Preview</h2>
          <p className="text-gray-600">Review and refine your AI-generated video entry</p>
        </div>
        <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm">
          {Math.round(preview.confidence * 100)}% confident
        </span>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'overview', name: 'Overview', icon: '📋' },
            { id: 'chat', name: 'AI Chat', icon: '🤖' },
            { id: 'connections', name: 'Connections', icon: '🔗' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.icon} {tab.name}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="min-h-[400px]">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Title</label>
              <input 
                type="text" 
                value={preview.suggestedEntry.title}
                readOnly
                className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Summary</label>
              <div className="bg-gray-50 p-4 rounded-md">
                <p className="text-gray-800">{preview.suggestedEntry.summary}</p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Tags</label>
              <div className="flex flex-wrap gap-2">
                {preview.suggestedEntry.tags.map((tag, index) => (
                  <span key={index} className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Key Takeaways</label>
              <ul className="space-y-2">
                {preview.suggestedEntry.keyTakeaways.map((takeaway, index) => (
                  <li key={index} className="flex items-start space-x-2">
                    <span className="text-blue-500 mt-1">•</span>
                    <span className="text-gray-700">{takeaway}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="space-y-4">
            <div className="bg-blue-50 p-4 rounded-lg">
              <h3 className="font-medium text-blue-900 mb-2">🤖 AI Refinement Assistant</h3>
              <p className="text-sm text-blue-700">Chat with AI to improve your entry</p>
            </div>

            <div className="border rounded-lg p-4 h-64 overflow-y-auto space-y-4">
              {chatMessages.map((message) => (
                <div key={message.id} className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-xs px-4 py-2 rounded-lg ${
                    message.type === 'user' 
                      ? 'bg-blue-600 text-white' 
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {message.content}
                  </div>
                </div>
              ))}
              {isRefining && (
                <div className="flex justify-start">
                  <div className="bg-gray-100 px-4 py-2 rounded-lg flex items-center space-x-2">
                    <LoadingSpinner size="sm" />
                    <span className="text-sm text-gray-600">AI is thinking...</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex space-x-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendMessage(chatInput)}
                placeholder="Tell AI what to improve... (try: 'focus more on technical details')"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md"
                disabled={isRefining}
              />
              <button
                onClick={() => handleSendMessage(chatInput)}
                disabled={!chatInput.trim() || isRefining}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>
        )}

        {activeTab === 'connections' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Suggested Connections</h3>
            {preview.suggestedConnections.map((connection, index) => {
              const connectionId = `${connection.targetVideoId}-${index}`;
              const isApproved = approvedConnections.includes(connectionId);
              const isRejected = rejectedConnections.includes(connectionId);
              
              return (
                <div key={connectionId} className={`border rounded-lg p-4 ${
                  isApproved ? 'border-green-300 bg-green-50' : 
                  isRejected ? 'border-red-300 bg-red-50' : 
                  'border-gray-200 bg-white'
                }`}>
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900 mb-1">{connection.targetTitle}</h4>
                      <p className="text-sm text-gray-600 mb-2">{connection.connectionReason}</p>
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                        {Math.round(connection.confidence * 100)}% confidence
                      </span>
                    </div>
                    <div className="flex space-x-2 ml-4">
                      <button
                        onClick={() => handleConnectionAction(connectionId, 'reject')}
                        className={`px-3 py-1 rounded text-sm ${
                          isRejected ? 'bg-red-200 text-red-800' : 'bg-red-100 text-red-700 hover:bg-red-200'
                        }`}
                      >
                        ✗
                      </button>
                      <button
                        onClick={() => handleConnectionAction(connectionId, 'approve')}
                        className={`px-3 py-1 rounded text-sm ${
                          isApproved ? 'bg-green-200 text-green-800' : 'bg-green-100 text-green-700 hover:bg-green-200'
                        }`}
                      >
                        ✓
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="mt-8 flex items-center justify-between pt-6 border-t">
        <div className="flex items-center space-x-4">
          <button className="px-4 py-2 text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200">
            Start Over
          </button>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">Rate:</span>
            {[1, 2, 3, 4, 5].map((rating) => (
              <button
                key={rating}
                onClick={() => setUserSatisfaction(prev => ({ ...prev, overallRating: rating }))}
                className={`text-lg ${rating <= userSatisfaction.overallRating ? 'text-yellow-400' : 'text-gray-300'}`}
              >
                ⭐
              </button>
            ))}
          </div>

          <button
            onClick={handleAccept}
            disabled={isRefining}
            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            Accept & Save Entry
          </button>
        </div>
      </div>

      {/* AI Reasoning */}
      <div className="mt-6 p-4 bg-gray-50 rounded-md">
        <details>
          <summary className="cursor-pointer text-sm font-medium text-gray-700">
            View AI Reasoning & Analysis
          </summary>
          <div className="mt-3 space-y-2 text-sm text-gray-600">
            <div><strong>Category:</strong> {preview.aiReasoning.categoryRationale}</div>
            <div><strong>Tags:</strong> {preview.aiReasoning.tagSelectionLogic}</div>
            <div><strong>Connections:</strong> {preview.aiReasoning.connectionLogic}</div>
          </div>
        </details>
      </div>
    </div>
  );
};

export default SimpleAIRefinementDemo;