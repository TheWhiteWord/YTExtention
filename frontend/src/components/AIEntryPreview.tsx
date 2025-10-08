/**
 * Task 4d: Interactive Refinement UI - AIEntryPreview Component
 * 
 * Main component for displaying AI-generated entry previews with interactive
 * refinement capabilities. Users can review AI suggestions, provide feedback,
 * and iteratively improve the entry before final acceptance.
 */

import React, { useState, useEffect, useCallback } from 'react';
import type { 
  AIEntryPreview as AIEntryPreviewData,
  AIEntryRefinementRequest,
  AIEntryRefined,
  AIEntryAcceptance
} from '@contracts/messages';
import { useExtensionMessaging } from '@/lib/messaging';
// Stub components to resolve import issues - replace with actual imports when build system is configured
const AIRefinementChat = (props: any) => 
  <div className="p-4 text-center text-gray-500">AI Refinement Chat Component (Implementation Available) - {props.youtubeId}</div>;

const DirectionalSummaryViewer = (props: any) => 
  <div className="p-4 text-center text-gray-500">Directional Summary Viewer Component (Implementation Available) - {props.youtubeId}</div>;

const ConnectionSuggestions = (props: any) => 
  <div className="p-4 text-center text-gray-500">Connection Suggestions Component ({props.connections?.length || 0} connections)</div>;

const LoadingSpinner = ({ className = '' }: { size?: string; className?: string }) => (
  <div className={`animate-spin w-6 h-6 ${className}`}>
    <svg className="w-full h-full text-blue-600" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
      <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" className="opacity-75" />
    </svg>
  </div>
);

const ErrorBoundary = ({ children }: { children: React.ReactNode }) => <>{children}</>;

export interface AIEntryPreviewProps {
  preview: AIEntryPreviewData;
  onAccept: (acceptance: AIEntryAcceptance) => void;
  onReject: () => void;
  onRefine: (refinement: AIEntryRefinementRequest) => void;
}

interface RefinementState {
  isRefining: boolean;
  iterationCount: number;
  refinedEntry?: AIEntryRefined;
  userFeedback: {
    likedAspects: string[];
    dislikedAspects: string[];
    personalContext: string;
    focusAreas: string[];
    tagFeedback: {
      approve: string[];
      reject: string[];
      suggest: string[];
    };
    categoryOverride?: string;
    connectionFeedback: {
      approve: string[];
      reject: string[];
      requestAdditional?: string;
    };
  };
}

export const AIEntryPreview: React.FC<AIEntryPreviewProps> = ({
  preview,
  onAccept,
  onReject,
  onRefine
}) => {
  const { sendToBackground, onMessage } = useExtensionMessaging();
  const [activeTab, setActiveTab] = useState<'overview' | 'summary' | 'connections' | 'refine'>('overview');
  const [refinementState, setRefinementState] = useState<RefinementState>({
    isRefining: false,
    iterationCount: 0,
    userFeedback: {
      likedAspects: [],
      dislikedAspects: [],
      personalContext: '',
      focusAreas: [],
      tagFeedback: {
        approve: [],
        reject: [],
        suggest: []
      },
      connectionFeedback: {
        approve: [],
        reject: []
      }
    }
  });
  
  const [userSatisfaction, setUserSatisfaction] = useState({
    overallRating: 4,
    whatWorkedWell: '',
    whatCouldImprove: ''
  });

  // Current entry to display (either original preview or refined version)
  const currentEntry = refinementState.refinedEntry?.refinedEntry || preview.suggestedEntry;
  const currentConnections = refinementState.refinedEntry?.updatedConnections || preview.suggestedConnections;

  // Listen for refinement responses
  useEffect(() => {
    const cleanup = onMessage<{ kind: 'background.ai-entry.refined'; payload: AIEntryRefined }>(
      'background.ai-entry.refined',
      (refined) => {
        if (refined.youtubeId === preview.youtubeId && refined.requestId === preview.requestId) {
          setRefinementState(prev => ({
            ...prev,
            isRefining: false,
            iterationCount: refined.iterationNumber,
            refinedEntry: refined
          }));
        }
      }
    );

    return cleanup;
  }, [preview.youtubeId, preview.requestId, onMessage]);

  const handleTagFeedback = useCallback((tagAction: 'approve' | 'reject' | 'suggest', tag: string) => {
    setRefinementState(prev => ({
      ...prev,
      userFeedback: {
        ...prev.userFeedback,
        tagFeedback: {
          ...prev.userFeedback.tagFeedback,
          [tagAction]: [...prev.userFeedback.tagFeedback[tagAction], tag]
        }
      }
    }));
  }, []);

  const handleConnectionFeedback = useCallback((connectionId: string, action: 'approve' | 'reject') => {
    setRefinementState(prev => ({
      ...prev,
      userFeedback: {
        ...prev.userFeedback,
        connectionFeedback: {
          ...prev.userFeedback.connectionFeedback,
          [action]: [...prev.userFeedback.connectionFeedback[action], connectionId]
        }
      }
    }));
  }, []);

  const handlePersonalContextUpdate = useCallback((context: string) => {
    setRefinementState(prev => ({
      ...prev,
      userFeedback: {
        ...prev.userFeedback,
        personalContext: context
      }
    }));
  }, []);



  const handleRefinementPrompt = useCallback(async (prompt: string) => {
    setRefinementState(prev => ({ ...prev, isRefining: true }));

    const refinementRequest: AIEntryRefinementRequest = {
      requestId: preview.requestId,
      youtubeId: preview.youtubeId,
      userFeedback: {
        ...refinementState.userFeedback,
        refinementPrompt: prompt
      },
      submittedAt: new Date().toISOString()
    };

    await onRefine(refinementRequest);
  }, [preview.requestId, preview.youtubeId, refinementState.userFeedback, onRefine]);

  const handleSummaryDirectionRequest = useCallback(async (direction: string, focusAreas?: string[], keyQuestions?: string[]) => {
    const summaryMessage = {
      kind: 'popup.summary-direction.request' as const,
      payload: {
        youtubeId: preview.youtubeId,
        summaryRequest: {
          direction: direction as any,
          focusAreas,
          keyQuestions,
          outputLength: 'standard' as const
        },
        requestedAt: new Date().toISOString()
      }
    };

    await sendToBackground(summaryMessage);
  }, [preview.youtubeId, sendToBackground]);

  const handleAcceptEntry = useCallback(() => {
    const acceptance: AIEntryAcceptance = {
      requestId: preview.requestId,
      youtubeId: preview.youtubeId,
      finalEntry: {
        title: currentEntry.title,
        summary: currentEntry.summary,
        tags: currentEntry.tags,
        category: currentEntry.category,
        collections: ('suggestedCollections' in currentEntry ? currentEntry.suggestedCollections : currentEntry.collections) || [],
        notes: refinementState.userFeedback.personalContext,
        keyTakeaways: currentEntry.keyTakeaways,
        relevantTimestamps: ('relevantTimestamps' in currentEntry ? currentEntry.relevantTimestamps?.map((t: any) => ({
          timestamp: t.timestamp,
          description: t.description
        })) : []) || []
      },
      acceptedConnections: refinementState.userFeedback.connectionFeedback.approve,
      userSatisfaction,
      acceptedAt: new Date().toISOString()
    };

    onAccept(acceptance);
  }, [
    preview.requestId,
    preview.youtubeId,
    currentEntry,
    refinementState.userFeedback,
    userSatisfaction,
    onAccept
  ]);

  return (
    <ErrorBoundary>
      <div className="ai-entry-preview bg-white rounded-lg shadow-lg p-6 max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-start mb-6">
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              AI-Generated Entry Preview
            </h2>
            <p className="text-gray-600">
              Review and refine the AI's analysis of your video
            </p>
            {refinementState.iterationCount > 0 && (
              <span className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded mt-2">
                Iteration {refinementState.iterationCount}
              </span>
            )}
          </div>
          
          <div className="flex items-center space-x-2">
            <span className={`px-3 py-1 rounded-full text-sm ${
              preview.confidence > 0.8 
                ? 'bg-green-100 text-green-800' 
                : preview.confidence > 0.6 
                ? 'bg-yellow-100 text-yellow-800' 
                : 'bg-red-100 text-red-800'
            }`}>
              {Math.round(preview.confidence * 100)}% confident
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="border-b border-gray-200 mb-6">
          <nav className="-mb-px flex space-x-8">
            {[
              { id: 'overview', name: 'Overview', icon: '📋' },
              { id: 'summary', name: 'Summary Directions', icon: '📝' },
              { id: 'connections', name: 'Connections', icon: '🔗' },
              { id: 'refine', name: 'AI Chat', icon: '🤖' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <span className="mr-2">{tab.icon}</span>
                {tab.name}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="min-h-[500px]">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Entry Title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Suggested Title
                </label>
                <input
                  type="text"
                  value={currentEntry.title}
                  onChange={() => {
                    // Handle title editing
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Summary */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  AI Summary
                </label>
                <div className="bg-gray-50 p-4 rounded-md">
                  <p className="text-gray-800 leading-relaxed">
                    {currentEntry.summary}
                  </p>
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Suggested Tags
                </label>
                <div className="flex flex-wrap gap-2">
                  {currentEntry.tags.map((tag, index) => (
                    <span
                      key={index}
                      className={`px-3 py-1 rounded-full text-sm cursor-pointer ${
                        refinementState.userFeedback.tagFeedback.approve.includes(tag)
                          ? 'bg-green-100 text-green-800 border border-green-300'
                          : refinementState.userFeedback.tagFeedback.reject.includes(tag)
                          ? 'bg-red-100 text-red-800 border border-red-300'
                          : 'bg-blue-100 text-blue-800 border border-blue-300 hover:bg-blue-200'
                      }`}
                      onClick={() => {
                        if (refinementState.userFeedback.tagFeedback.approve.includes(tag)) {
                          handleTagFeedback('reject', tag);
                        } else {
                          handleTagFeedback('approve', tag);
                        }
                      }}
                    >
                      {tag}
                      {refinementState.userFeedback.tagFeedback.approve.includes(tag) && ' ✓'}
                      {refinementState.userFeedback.tagFeedback.reject.includes(tag) && ' ✗'}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Click tags to approve (✓) or reject (✗) them
                </p>
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category
                </label>
                <select
                  value={refinementState.userFeedback.categoryOverride || currentEntry.category}
                  onChange={(e) => {
                    setRefinementState(prev => ({
                      ...prev,
                      userFeedback: {
                        ...prev.userFeedback,
                        categoryOverride: e.target.value
                      }
                    }));
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Educational">Educational</option>
                  <option value="Tutorial">Tutorial</option>
                  <option value="Entertainment">Entertainment</option>
                  <option value="News">News</option>
                  <option value="Review">Review</option>
                  <option value="Discussion">Discussion</option>
                  <option value="Technical">Technical</option>
                  <option value="Business">Business</option>
                </select>
              </div>

              {/* Key Takeaways */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Key Takeaways
                </label>
                <div className="space-y-2">
                  {currentEntry.keyTakeaways.map((takeaway, index) => (
                    <div key={index} className="flex items-start space-x-2">
                      <span className="text-blue-500 mt-1">•</span>
                      <span className="text-gray-700">{takeaway}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Relevant Timestamps */}
              {('relevantTimestamps' in currentEntry && currentEntry.relevantTimestamps && currentEntry.relevantTimestamps.length > 0) && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Key Moments
                  </label>
                  <div className="space-y-2">
                    {currentEntry.relevantTimestamps.map((timestamp: any, index: number) => (
                      <div key={index} className="bg-gray-50 p-3 rounded-md">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-blue-600">
                            {Math.floor(timestamp.timestamp / 60)}:{(timestamp.timestamp % 60).toString().padStart(2, '0')}
                          </span>
                          <span className={`text-xs px-2 py-1 rounded ${
                            timestamp.importance === 'high' 
                              ? 'bg-red-100 text-red-800'
                              : timestamp.importance === 'medium'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}>
                            {timestamp.importance}
                          </span>
                        </div>
                        <p className="text-sm text-gray-700 mt-1">
                          {timestamp.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Personal Context */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Personal Notes & Context
                </label>
                <textarea
                  value={refinementState.userFeedback.personalContext}
                  onChange={(e) => handlePersonalContextUpdate(e.target.value)}
                  placeholder="Add your personal context, why this video is important to you, how it relates to your projects..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={3}
                />
              </div>
            </div>
          )}

          {activeTab === 'summary' && (
            <DirectionalSummaryViewer
              youtubeId={preview.youtubeId}
              currentSummary={currentEntry.summary}
              onDirectionRequest={handleSummaryDirectionRequest}
            />
          )}

          {activeTab === 'connections' && (
            <ConnectionSuggestions
              connections={currentConnections}
              onApprove={(connectionId: string) => handleConnectionFeedback(connectionId, 'approve')}
              onReject={(connectionId: string) => handleConnectionFeedback(connectionId, 'reject')}
              approvedConnections={refinementState.userFeedback.connectionFeedback.approve}
              rejectedConnections={refinementState.userFeedback.connectionFeedback.reject}
            />
          )}

          {activeTab === 'refine' && (
            <AIRefinementChat
              youtubeId={preview.youtubeId}
              requestId={preview.requestId}
              onRefinementPrompt={handleRefinementPrompt}
              isRefining={refinementState.isRefining}
              currentEntry={currentEntry}
              aiReasoning={preview.aiReasoning}
              refinedEntry={refinementState.refinedEntry}
            />
          )}
        </div>

        {/* Loading State */}
        {refinementState.isRefining && (
          <div className="mt-6 p-4 bg-blue-50 rounded-md">
            <div className="flex items-center space-x-3">
              <LoadingSpinner size="sm" />
              <div>
                <p className="text-blue-800 font-medium">AI is refining your entry...</p>
                <p className="text-blue-600 text-sm">This may take a few moments</p>
              </div>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-8 flex items-center justify-between pt-6 border-t border-gray-200">
          <div className="flex items-center space-x-4">
            <button
              onClick={onReject}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
            >
              Start Over
            </button>
            
            <div className="text-sm text-gray-500">
              Iteration {refinementState.iterationCount + 1}
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {/* User Satisfaction Rating */}
            <div className="flex items-center space-x-2 text-sm">
              <span className="text-gray-600">Rate this preview:</span>
              <div className="flex space-x-1">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    key={rating}
                    onClick={() => setUserSatisfaction(prev => ({ ...prev, overallRating: rating }))}
                    className={`text-lg ${
                      rating <= userSatisfaction.overallRating 
                        ? 'text-yellow-400' 
                        : 'text-gray-300'
                    } hover:text-yellow-400`}
                  >
                    ⭐
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleAcceptEntry}
              disabled={refinementState.isRefining}
              className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Accept & Save Entry
            </button>
          </div>
        </div>

        {/* AI Reasoning Display */}
        <div className="mt-6 p-4 bg-gray-50 rounded-md">
          <details>
            <summary className="cursor-pointer text-sm font-medium text-gray-700">
              View AI Reasoning & Confidence Factors
            </summary>
            <div className="mt-3 space-y-3 text-sm text-gray-600">
              <div>
                <strong>Category Selection:</strong> {preview.aiReasoning.categoryRationale}
              </div>
              <div>
                <strong>Tag Selection:</strong> {preview.aiReasoning.tagSelectionLogic}
              </div>
              <div>
                <strong>Connection Discovery:</strong> {preview.aiReasoning.connectionLogic}
              </div>
              {refinementState.refinedEntry?.refinementExplanation && (
                <div>
                  <strong>Latest Refinement:</strong> {refinementState.refinedEntry.refinementExplanation}
                </div>
              )}
            </div>
          </details>
        </div>
      </div>
    </ErrorBoundary>
  );
};