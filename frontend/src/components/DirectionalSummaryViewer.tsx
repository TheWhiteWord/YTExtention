/**
 * Task 4d: Interactive Refinement UI - DirectionalSummaryViewer Component
 * 
 * Displays and manages different summary directions (technical, educational, business, etc.)
 * allowing users to request AI-generated summaries tailored to specific contexts.
 */

import React, { useState, useEffect } from 'react';
import type { 
  SummaryDirectionGenerated 
} from '@contracts/messages';
import { useExtensionMessaging } from '@/lib/messaging';
import { LoadingSpinner } from './shared/LoadingSpinner';

export interface DirectionalSummaryViewerProps {
  youtubeId: string;
  currentSummary: string;
  onDirectionRequest: (direction: string, focusAreas?: string[], keyQuestions?: string[]) => Promise<void>;
}

interface SummaryDirection {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  focusAreas: string[];
}

interface GeneratedSummary {
  direction: string;
  summary: SummaryDirectionGenerated['summary'];
  generatedAt: string;
  isLoading: boolean;
}

const SUMMARY_DIRECTIONS: SummaryDirection[] = [
  {
    id: 'technical',
    name: 'Technical',
    description: 'Implementation details, code patterns, and methodologies',
    icon: '🔧',
    color: 'blue',
    focusAreas: ['Implementation approaches', 'Technical tools & frameworks', 'Code patterns', 'Performance considerations']
  },
  {
    id: 'educational',
    name: 'Educational',
    description: 'Learning objectives, concepts, and knowledge transfer',
    icon: '📚',
    color: 'green',
    focusAreas: ['Learning outcomes', 'Key concepts', 'Prerequisites', 'Practice exercises']
  },
  {
    id: 'business',
    name: 'Business',
    description: 'Strategic insights, ROI, and business applications',
    icon: '💼',
    color: 'purple',
    focusAreas: ['Business value', 'ROI considerations', 'Strategic insights', 'Implementation costs']
  },
  {
    id: 'research',
    name: 'Research',
    description: 'Methodology, findings, evidence, and academic rigor',
    icon: '🔬',
    color: 'red',
    focusAreas: ['Research methodology', 'Key findings', 'Evidence quality', 'Limitations']
  },
  {
    id: 'personal',
    name: 'Personal',
    description: 'Individual relevance, growth opportunities, and applications',
    icon: '🎯',
    color: 'orange',
    focusAreas: ['Personal takeaways', 'Skill development', 'Action items', 'Reflection questions']
  },
  {
    id: 'creative',
    name: 'Creative',
    description: 'Innovation, inspiration, and creative thinking approaches',
    icon: '🎨',
    color: 'pink',
    focusAreas: ['Creative techniques', 'Innovation insights', 'Inspiration sources', 'Novel approaches']
  }
];

export const DirectionalSummaryViewer: React.FC<DirectionalSummaryViewerProps> = ({
  youtubeId,
  currentSummary,
  onDirectionRequest
}) => {
  const { onMessage } = useExtensionMessaging();
  const [activeDirection, setActiveDirection] = useState<string>('technical');
  const [generatedSummaries, setGeneratedSummaries] = useState<Map<string, GeneratedSummary>>(new Map());
  const [customFocusAreas, setCustomFocusAreas] = useState<string[]>([]);
  const [customQuestions, setCustomQuestions] = useState<string[]>([]);
  const [newFocusArea, setNewFocusArea] = useState('');
  const [newQuestion, setNewQuestion] = useState('');

  // Listen for summary generation responses
  useEffect(() => {
    const cleanup = onMessage<{ kind: 'background.summary-direction.generated'; payload: SummaryDirectionGenerated }>(
      'background.summary-direction.generated',
      (generated) => {
        if (generated.youtubeId === youtubeId) {
          setGeneratedSummaries(prev => {
            const updated = new Map(prev);
            updated.set(generated.summary.direction, {
              direction: generated.summary.direction,
              summary: generated.summary,
              generatedAt: generated.generatedAt,
              isLoading: false
            });
            return updated;
          });
        }
      }
    );

    return cleanup;
  }, [youtubeId, onMessage]);

  const handleDirectionSelect = (directionId: string) => {
    setActiveDirection(directionId);
  };

  const handleGenerateSummary = async (directionId: string) => {
    const direction = SUMMARY_DIRECTIONS.find(d => d.id === directionId);
    if (!direction) return;

    // Mark as loading
    setGeneratedSummaries(prev => {
      const updated = new Map(prev);
      updated.set(directionId, {
        direction: directionId,
        summary: {} as any,
        generatedAt: new Date().toISOString(),
        isLoading: true
      });
      return updated;
    });

    // Combine default focus areas with custom ones
    const allFocusAreas = [...direction.focusAreas, ...customFocusAreas].filter(Boolean);
    const allQuestions = [...customQuestions].filter(Boolean);

    try {
      await onDirectionRequest(directionId, allFocusAreas, allQuestions);
    } catch (error) {
      // Remove loading state on error
      setGeneratedSummaries(prev => {
        const updated = new Map(prev);
        updated.delete(directionId);
        return updated;
      });
    }
  };

  const handleAddFocusArea = () => {
    if (newFocusArea.trim()) {
      setCustomFocusAreas(prev => [...prev, newFocusArea.trim()]);
      setNewFocusArea('');
    }
  };

  const handleAddQuestion = () => {
    if (newQuestion.trim()) {
      setCustomQuestions(prev => [...prev, newQuestion.trim()]);
      setNewQuestion('');
    }
  };

  const handleRemoveFocusArea = (index: number) => {
    setCustomFocusAreas(prev => prev.filter((_, i) => i !== index));
  };

  const handleRemoveQuestion = (index: number) => {
    setCustomQuestions(prev => prev.filter((_, i) => i !== index));
  };

  const activeDirectionData = SUMMARY_DIRECTIONS.find(d => d.id === activeDirection);
  const activeSummary = generatedSummaries.get(activeDirection);

  const getColorClasses = (color: string, variant: 'bg' | 'border' | 'text') => {
    const colorMap = {
      blue: { bg: 'bg-blue-100', border: 'border-blue-300', text: 'text-blue-800' },
      green: { bg: 'bg-green-100', border: 'border-green-300', text: 'text-green-800' },
      purple: { bg: 'bg-purple-100', border: 'border-purple-300', text: 'text-purple-800' },
      red: { bg: 'bg-red-100', border: 'border-red-300', text: 'text-red-800' },
      orange: { bg: 'bg-orange-100', border: 'border-orange-300', text: 'text-orange-800' },
      pink: { bg: 'bg-pink-100', border: 'border-pink-300', text: 'text-pink-800' }
    };
    return colorMap[color as keyof typeof colorMap]?.[variant] || '';
  };

  return (
    <div className="directional-summary-viewer space-y-6">
      {/* Direction Selector */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Summary Directions
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {SUMMARY_DIRECTIONS.map((direction) => {
            const isActive = direction.id === activeDirection;
            const hasGenerated = generatedSummaries.has(direction.id);
            const isLoading = generatedSummaries.get(direction.id)?.isLoading;
            
            return (
              <button
                key={direction.id}
                onClick={() => handleDirectionSelect(direction.id)}
                className={`relative p-4 rounded-lg border-2 text-left transition-all ${
                  isActive
                    ? `${getColorClasses(direction.color, 'bg')} ${getColorClasses(direction.color, 'border')} ${getColorClasses(direction.color, 'text')}`
                    : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-start space-x-2">
                  <span className="text-lg">{direction.icon}</span>
                  <div className="flex-1">
                    <h4 className="font-medium">{direction.name}</h4>
                    <p className="text-xs mt-1 opacity-75">
                      {direction.description}
                    </p>
                  </div>
                  {isLoading && (
                    <LoadingSpinner size="sm" />
                  )}
                  {hasGenerated && !isLoading && (
                    <span className="text-green-500">✓</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Direction Details */}
      {activeDirectionData && (
        <div className="bg-gray-50 rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <span className="text-2xl">{activeDirectionData.icon}</span>
              <div>
                <h4 className="text-lg font-semibold text-gray-900">
                  {activeDirectionData.name} Summary
                </h4>
                <p className="text-sm text-gray-600">
                  {activeDirectionData.description}
                </p>
              </div>
            </div>
            
            <button
              onClick={() => handleGenerateSummary(activeDirection)}
              disabled={activeSummary?.isLoading}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors ${
                activeSummary?.isLoading
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : `bg-${activeDirectionData.color}-600 hover:bg-${activeDirectionData.color}-700 text-white`
              }`}
            >
              {activeSummary?.isLoading ? (
                <span className="flex items-center space-x-2">
                  <LoadingSpinner size="sm" color="gray" />
                  <span>Generating...</span>
                </span>
              ) : activeSummary ? (
                'Regenerate'
              ) : (
                'Generate Summary'
              )}
            </button>
          </div>

          {/* Focus Areas Configuration */}
          <div className="mb-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Focus Areas
              </label>
              <div className="flex flex-wrap gap-2 mb-2">
                {activeDirectionData.focusAreas.map((area, index) => (
                  <span
                    key={index}
                    className={`px-3 py-1 rounded-full text-sm ${getColorClasses(activeDirectionData.color, 'bg')} ${getColorClasses(activeDirectionData.color, 'text')}`}
                  >
                    {area}
                  </span>
                ))}
                {customFocusAreas.map((area, index) => (
                  <span
                    key={`custom-${index}`}
                    className="px-3 py-1 rounded-full text-sm bg-gray-200 text-gray-800 flex items-center space-x-1"
                  >
                    <span>{area}</span>
                    <button
                      onClick={() => handleRemoveFocusArea(index)}
                      className="text-gray-500 hover:text-gray-700"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
              
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newFocusArea}
                  onChange={(e) => setNewFocusArea(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAddFocusArea()}
                  placeholder="Add custom focus area..."
                  className="flex-1 px-3 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  onClick={handleAddFocusArea}
                  className="px-3 py-1 text-sm bg-gray-600 text-white rounded hover:bg-gray-700"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Key Questions */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Key Questions to Address
              </label>
              <div className="space-y-2 mb-2">
                {customQuestions.map((question, index) => (
                  <div
                    key={index}
                    className="flex items-start justify-between bg-white p-2 rounded border"
                  >
                    <span className="text-sm text-gray-700 flex-1">{question}</span>
                    <button
                      onClick={() => handleRemoveQuestion(index)}
                      className="text-gray-400 hover:text-gray-600 ml-2"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAddQuestion()}
                  placeholder="What specific question should this summary answer?"
                  className="flex-1 px-3 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  onClick={handleAddQuestion}
                  className="px-3 py-1 text-sm bg-gray-600 text-white rounded hover:bg-gray-700"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Generated Summary Display */}
          {activeSummary?.isLoading && (
            <div className="bg-white rounded-lg p-4 border">
              <div className="flex items-center justify-center py-8">
                <div className="text-center">
                  <LoadingSpinner size="md" />
                  <p className="mt-2 text-gray-600">Generating {activeDirectionData.name.toLowerCase()} summary...</p>
                  <p className="text-sm text-gray-500">This may take a few moments</p>
                </div>
              </div>
            </div>
          )}

          {activeSummary && !activeSummary.isLoading && (
            <div className="bg-white rounded-lg p-4 border">
              <div className="space-y-4">
                {/* Executive Summary */}
                <div>
                  <h5 className="font-medium text-gray-900 mb-2">Executive Summary</h5>
                  <p className="text-gray-700 leading-relaxed">
                    {activeSummary.summary.executiveSummary}
                  </p>
                </div>

                {/* Key Points */}
                {activeSummary.summary.keyPoints && activeSummary.summary.keyPoints.length > 0 && (
                  <div>
                    <h5 className="font-medium text-gray-900 mb-2">Key Points</h5>
                    <ul className="space-y-1">
                      {activeSummary.summary.keyPoints.map((point, index) => (
                        <li key={index} className="flex items-start space-x-2">
                          <span className="text-blue-500 mt-1">•</span>
                          <span className="text-gray-700">{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Actionable Insights */}
                {activeSummary.summary.actionableInsights && activeSummary.summary.actionableInsights.length > 0 && (
                  <div>
                    <h5 className="font-medium text-gray-900 mb-2">Actionable Insights</h5>
                    <ul className="space-y-1">
                      {activeSummary.summary.actionableInsights.map((insight, index) => (
                        <li key={index} className="flex items-start space-x-2">
                          <span className="text-green-500 mt-1">→</span>
                          <span className="text-gray-700">{insight}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Relevant Timestamps */}
                {activeSummary.summary.relevantTimestamps && activeSummary.summary.relevantTimestamps.length > 0 && (
                  <div>
                    <h5 className="font-medium text-gray-900 mb-2">Key Moments</h5>
                    <div className="space-y-2">
                      {activeSummary.summary.relevantTimestamps.map((timestamp, index) => (
                        <div key={index} className="bg-gray-50 p-3 rounded">
                          <div className="flex items-center justify-between mb-1">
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
                          <p className="text-sm text-gray-700">{timestamp.description}</p>
                          {timestamp.relevanceReason && (
                            <p className="text-xs text-gray-500 mt-1 italic">
                              Relevant because: {timestamp.relevanceReason}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quality Metrics */}
                <div className="bg-gray-50 p-3 rounded text-sm">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Summary Quality</span>
                    <div className="flex space-x-4 text-xs">
                      <span>Generated: {new Date(activeSummary.generatedAt).toLocaleTimeString()}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Default Summary Fallback */}
          {!activeSummary && (
            <div className="bg-white rounded-lg p-4 border">
              <h5 className="font-medium text-gray-900 mb-2">Current Summary</h5>
              <p className="text-gray-700 leading-relaxed">
                {currentSummary}
              </p>
              <p className="text-sm text-gray-500 mt-3">
                Generate a {activeDirectionData.name.toLowerCase()}-focused summary to see AI-powered insights tailored to this perspective.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};