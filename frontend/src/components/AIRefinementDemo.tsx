/**
 * Task 4d: Interactive Refinement UI - Demo Component
 * 
 * Demonstrates the complete AI-powered refinement workflow with sample data
 */

import React, { useState } from 'react';
import type { 
  AIEntryPreview as AIEntryPreviewData,
  AIEntryRefinementRequest,
  AIEntryAcceptance 
} from '@contracts/messages';
import { AIEntryPreview } from './AIEntryPreview';
import { ErrorBoundary } from './shared/ErrorBoundary';

// Sample data for demonstration
const SAMPLE_AI_PREVIEW: AIEntryPreviewData = {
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
      {
        timestamp: 300,
        description: 'Introduction to compound components pattern',
        importance: 'high' as const
      },
      {
        timestamp: 720,
        description: 'Implementing render props for data fetching',
        importance: 'high' as const
      },
      {
        timestamp: 1080,
        description: 'Custom hooks composition strategies',
        importance: 'medium' as const
      },
      {
        timestamp: 1440,
        description: 'Performance optimization techniques',
        importance: 'high' as const
      }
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
    },
    {
      targetVideoId: 'component-architecture',
      targetTitle: 'Building Scalable Component Architecture in React',
      connectionReason: 'Similar architectural patterns and design principles',
      confidence: 0.78
    },
    {
      targetVideoId: 'design-systems-react',
      targetTitle: 'Creating Design Systems with React and Storybook',
      connectionReason: 'Related approach to building reusable component libraries',
      confidence: 0.71
    }
  ],
  
  aiReasoning: {
    categoryRationale: 'Classified as Educational based on structured tutorial format, clear learning objectives, and instructional content delivery. The video follows a pedagogical structure with examples and explanations.',
    tagSelectionLogic: 'Tags selected based on primary technologies mentioned (React, JavaScript), content type (Web Development), and specific techniques covered (Component Patterns, Performance). Priority given to searchable and commonly used terms.',
    connectionLogic: 'Connections identified through content analysis focusing on prerequisite relationships (Hooks fundamentals), complementary topics (Performance), and similar architectural approaches (Component Architecture, Design Systems). Confidence scores reflect semantic similarity and logical learning progressions.'
  },
  
  confidence: 0.87,
  generatedAt: new Date().toISOString()
};

export const AIRefinementDemo: React.FC = () => {
  const [currentPreview, setCurrentPreview] = useState<AIEntryPreviewData>(SAMPLE_AI_PREVIEW);
  const [showDemo, setShowDemo] = useState(true);

  const handleRefine = async (refinement: AIEntryRefinementRequest) => {
    console.log('Refinement request:', refinement);
    // In a real implementation, this would send to the background script
    
    // Simulate AI refinement response
    setTimeout(() => {
      // Update preview with refined content based on user feedback
      setCurrentPreview(prev => ({
        ...prev,
        suggestedEntry: {
          ...prev.suggestedEntry,
          // Example refinement based on feedback
          summary: refinement.userFeedback.refinementPrompt?.includes('technical')
            ? 'This in-depth technical tutorial dives into advanced React patterns with detailed code examples. Focus on implementation details of compound components, render props, and performance optimization techniques using React.memo, useMemo, and useCallback.'
            : prev.suggestedEntry.summary
        },
        confidence: 0.91 // Improved confidence after refinement
      }));
    }, 2000);
  };

  const handleAccept = (acceptance: AIEntryAcceptance) => {
    console.log('Entry accepted:', acceptance);
    alert(`✅ Entry accepted! Title: "${acceptance.finalEntry.title}"\n\nThis would normally save the entry to your collection.`);
  };

  const handleReject = () => {
    console.log('Entry rejected');
    alert('❌ Entry rejected. This would restart the AI analysis process.');
  };

  const handleResetDemo = () => {
    setCurrentPreview(SAMPLE_AI_PREVIEW);
  };

  if (!showDemo) {
    return (
      <div className="p-8 text-center">
        <div className="max-w-md mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            AI Refinement UI Demo
          </h2>
          <p className="text-gray-600 mb-6">
            This demo showcases the interactive AI-powered video entry refinement workflow.
          </p>
          <button
            onClick={() => setShowDemo(true)}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Launch Demo
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-6xl mx-auto px-4">
          {/* Demo Header */}
          <div className="bg-blue-600 text-white rounded-lg p-6 mb-8">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold mb-2">
                  🤖 AI-Powered Video Entry Refinement
                </h1>
                <p className="text-blue-100">
                  Interactive demo of Task 4d: AI refinement UI components working together
                </p>
              </div>
              
              <div className="flex space-x-3">
                <button
                  onClick={handleResetDemo}
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-300"
                >
                  Reset Demo
                </button>
                <button
                  onClick={() => setShowDemo(false)}
                  className="px-4 py-2 bg-white text-blue-600 rounded hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  Close Demo
                </button>
              </div>
            </div>
          </div>

          {/* Sample Video Context */}
          <div className="bg-white rounded-lg shadow p-6 mb-8">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">
              📺 Sample Video Context
            </h3>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-gray-600 mb-2">
                  <strong>YouTube URL:</strong> https://youtube.com/watch?v={currentPreview.youtubeId}
                </p>
                <p className="text-sm text-gray-600 mb-2">
                  <strong>Original Title:</strong> Advanced React Patterns Tutorial
                </p>
                <p className="text-sm text-gray-600">
                  <strong>Channel:</strong> React Mastery
                </p>
              </div>
              <div className="text-sm text-gray-600">
                <p className="mb-1">
                  <strong>Analysis Status:</strong> 
                  <span className="ml-2 px-2 py-1 bg-green-100 text-green-800 rounded">
                    ✓ Complete
                  </span>
                </p>
                <p className="mb-1">
                  <strong>AI Confidence:</strong> {Math.round(currentPreview.confidence * 100)}%
                </p>
                <p>
                  <strong>Generated:</strong> {new Date(currentPreview.generatedAt).toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* Main AI Entry Preview Component */}
          <AIEntryPreview
            preview={currentPreview}
            onRefine={handleRefine}
            onAccept={handleAccept}
            onReject={handleReject}
          />

          {/* Demo Instructions */}
          <div className="mt-8 bg-yellow-50 border border-yellow-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-yellow-800 mb-3">
              🎯 Try These Interactions
            </h3>
            <div className="grid md:grid-cols-2 gap-6 text-sm text-yellow-700">
              <div>
                <h4 className="font-medium mb-2">Overview Tab:</h4>
                <ul className="space-y-1 list-disc list-inside">
                  <li>Click tags to approve/reject them</li>
                  <li>Edit the category dropdown</li>
                  <li>Add personal notes and context</li>
                  <li>Review key takeaways and timestamps</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">AI Chat Tab:</h4>
                <ul className="space-y-1 list-disc list-inside">
                  <li>Try: "Focus more on technical implementation"</li>
                  <li>Try: "Make this more business-focused"</li>
                  <li>Try: "Add more beginner-friendly explanations"</li>
                  <li>Use quick suggestion buttons</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Summary Directions Tab:</h4>
                <ul className="space-y-1 list-disc list-inside">
                  <li>Generate technical/business/educational summaries</li>
                  <li>Add custom focus areas and questions</li>
                  <li>Compare different AI perspectives</li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Connections Tab:</h4>
                <ul className="space-y-1 list-disc list-inside">
                  <li>Approve/reject suggested connections</li>
                  <li>Filter by confidence level</li>
                  <li>Use bulk actions for efficiency</li>
                  <li>Expand details for more context</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
};