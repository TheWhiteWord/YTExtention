/**
 * Task 4d: Interactive Refinement UI - ConnectionSuggestions Component
 * 
 * Displays AI-suggested connections between videos with interactive approval/rejection
 * workflow. Allows users to manage relationship discovery and build knowledge graphs.
 */

import React, { useState, useMemo } from 'react';
import type { AIEntryPreview } from '@contracts/messages';

export interface ConnectionSuggestionsProps {
  connections: AIEntryPreview['suggestedConnections'];
  onApprove: (connectionId: string) => void;
  onReject: (connectionId: string) => void;
  approvedConnections: string[];
  rejectedConnections: string[];
}

interface ConnectionWithId {
  targetVideoId: string;
  targetTitle: string;
  connectionReason: string;
  confidence: number;
  id: string;
  status: 'pending' | 'approved' | 'rejected';
}

interface ConnectionFilter {
  type: 'all' | 'high-confidence' | 'medium-confidence' | 'low-confidence' | 'approved' | 'rejected';
  minConfidence: number;
}

const CONNECTION_TYPE_ICONS = {
  'thematic': '🧠',
  'sequential': '📖',
  'complementary': '🔄',
  'contrasting': '⚖️',
  'author': '👨‍💻',
  'topical': '🏷️',
  'behavioral': '📊'
};

const CONNECTION_TYPE_DESCRIPTIONS = {
  'thematic': 'Similar topics and themes',
  'sequential': 'Prerequisite or follow-up content', 
  'complementary': 'Enhanced understanding together',
  'contrasting': 'Different perspectives on same topic',
  'author': 'Same creator or related content',
  'topical': 'Specific subject matter overlap',
  'behavioral': 'Based on viewing patterns'
};

export const ConnectionSuggestions: React.FC<ConnectionSuggestionsProps> = ({
  connections,
  onApprove,
  onReject,
  approvedConnections,
  rejectedConnections
}) => {
  const [filter, setFilter] = useState<ConnectionFilter>({
    type: 'all',
    minConfidence: 0
  });
  const [expandedConnections, setExpandedConnections] = useState<Set<string>>(new Set());

  // Add IDs and status to connections
  const connectionsWithStatus = useMemo((): ConnectionWithId[] => {
    return connections.map((connection, index) => {
      const id = `${connection.targetVideoId}-${index}`;
      let status: 'pending' | 'approved' | 'rejected' = 'pending';
      
      if (approvedConnections.includes(id)) {
        status = 'approved';
      } else if (rejectedConnections.includes(id)) {
        status = 'rejected';
      }

      return {
        ...connection,
        id,
        status
      };
    });
  }, [connections, approvedConnections, rejectedConnections]);

  // Filter connections based on current filter
  const filteredConnections = useMemo(() => {
    return connectionsWithStatus.filter(connection => {
      // Filter by confidence
      if (connection.confidence < filter.minConfidence) {
        return false;
      }

      // Filter by type/status
      switch (filter.type) {
        case 'high-confidence':
          return connection.confidence >= 0.8;
        case 'medium-confidence':
          return connection.confidence >= 0.5 && connection.confidence < 0.8;
        case 'low-confidence':
          return connection.confidence < 0.5;
        case 'approved':
          return connection.status === 'approved';
        case 'rejected':
          return connection.status === 'rejected';
        default:
          return true;
      }
    });
  }, [connectionsWithStatus, filter]);

  // Statistics
  const stats = useMemo(() => {
    const total = connectionsWithStatus.length;
    const approved = connectionsWithStatus.filter(c => c.status === 'approved').length;
    const rejected = connectionsWithStatus.filter(c => c.status === 'rejected').length;
    const pending = total - approved - rejected;
    const avgConfidence = total > 0 
      ? connectionsWithStatus.reduce((sum, c) => sum + c.confidence, 0) / total
      : 0;

    return { total, approved, rejected, pending, avgConfidence };
  }, [connectionsWithStatus]);

  const handleToggleExpanded = (connectionId: string) => {
    setExpandedConnections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(connectionId)) {
        newSet.delete(connectionId);
      } else {
        newSet.add(connectionId);
      }
      return newSet;
    });
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.8) return 'text-green-600 bg-green-100';
    if (confidence >= 0.5) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  const getStatusColor = (status: ConnectionWithId['status']) => {
    switch (status) {
      case 'approved': return 'border-green-300 bg-green-50';
      case 'rejected': return 'border-red-300 bg-red-50';
      default: return 'border-gray-200 bg-white';
    }
  };

  if (connections.length === 0) {
    return (
      <div className="connection-suggestions">
        <div className="text-center py-12">
          <div className="text-gray-400 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No Connections Found</h3>
          <p className="text-gray-500">
            The AI hasn't discovered any connections to your existing videos yet. 
            Try refining your entry or adding more content to your library.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="connection-suggestions space-y-6">
      {/* Header & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Suggested Connections
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            AI discovered {stats.total} potential relationships with your existing videos
          </p>
        </div>
        
        <div className="flex items-center space-x-4 mt-3 sm:mt-0 text-sm">
          <span className="text-gray-600">
            Avg. Confidence: {Math.round(stats.avgConfidence * 100)}%
          </span>
          <span className="text-green-600">
            ✓ {stats.approved}
          </span>
          <span className="text-red-600">
            ✗ {stats.rejected}
          </span>
          <span className="text-gray-600">
            ⏳ {stats.pending}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 p-4 rounded-lg">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Filter by Type
            </label>
            <select
              value={filter.type}
              onChange={(e) => setFilter(prev => ({ ...prev, type: e.target.value as any }))}
              className="block w-full px-3 py-1 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Connections</option>
              <option value="high-confidence">High Confidence (80%+)</option>
              <option value="medium-confidence">Medium Confidence (50-80%)</option>
              <option value="low-confidence">Low Confidence (&lt;50%)</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Min. Confidence
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={filter.minConfidence}
              onChange={(e) => setFilter(prev => ({ ...prev, minConfidence: parseFloat(e.target.value) }))}
              className="w-24"
            />
            <span className="text-xs text-gray-500 ml-2">
              {Math.round(filter.minConfidence * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Connection List */}
      <div className="space-y-3">
        {filteredConnections.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500">No connections match your current filters.</p>
          </div>
        ) : (
          filteredConnections.map((connection) => {
            const isExpanded = expandedConnections.has(connection.id);
            const connectionTypeIcon = CONNECTION_TYPE_ICONS[connection.connectionReason?.split(' ')[0]?.toLowerCase() as keyof typeof CONNECTION_TYPE_ICONS] || '🔗';

            return (
              <div
                key={connection.id}
                className={`border rounded-lg p-4 transition-all ${getStatusColor(connection.status)}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-start space-x-3">
                      <span className="text-xl mt-1">{connectionTypeIcon}</span>
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900 mb-1">
                          {connection.targetTitle}
                        </h4>
                        <p className="text-sm text-gray-600 mb-2">
                          {connection.connectionReason}
                        </p>
                        
                        <div className="flex items-center space-x-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getConfidenceColor(connection.confidence)}`}>
                            {Math.round(connection.confidence * 100)}% confidence
                          </span>
                          
                          {connection.status === 'approved' && (
                            <span className="text-green-600 text-sm flex items-center">
                              <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                              Approved
                            </span>
                          )}
                          
                          {connection.status === 'rejected' && (
                            <span className="text-red-600 text-sm flex items-center">
                              <svg className="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                              </svg>
                              Rejected
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="mt-4 pl-8 space-y-3">
                        <div className="bg-white bg-opacity-50 p-3 rounded">
                          <h5 className="font-medium text-sm text-gray-800 mb-2">Connection Details</h5>
                          <div className="space-y-2 text-sm text-gray-600">
                            <div>
                              <span className="font-medium">Video ID:</span> {connection.targetVideoId}
                            </div>
                            <div>
                              <span className="font-medium">Connection Type:</span> {
                                CONNECTION_TYPE_DESCRIPTIONS[connection.connectionReason?.split(' ')[0]?.toLowerCase() as keyof typeof CONNECTION_TYPE_DESCRIPTIONS] 
                                || 'Related content'
                              }
                            </div>
                            <div>
                              <span className="font-medium">Discovery Method:</span> AI analysis of content similarity
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end space-y-2 ml-4">
                    {/* Action Buttons */}
                    {connection.status === 'pending' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => onReject(connection.id)}
                          className="px-3 py-1 text-sm bg-red-100 text-red-800 rounded hover:bg-red-200 focus:outline-none focus:ring-2 focus:ring-red-500"
                          title="Reject this connection"
                        >
                          ✗
                        </button>
                        <button
                          onClick={() => onApprove(connection.id)}
                          className="px-3 py-1 text-sm bg-green-100 text-green-800 rounded hover:bg-green-200 focus:outline-none focus:ring-2 focus:ring-green-500"
                          title="Approve this connection"
                        >
                          ✓
                        </button>
                      </div>
                    )}

                    {/* Expand/Collapse Button */}
                    <button
                      onClick={() => handleToggleExpanded(connection.id)}
                      className="text-gray-400 hover:text-gray-600 focus:outline-none"
                      title={isExpanded ? 'Show less' : 'Show more details'}
                    >
                      <svg
                        className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bulk Actions */}
      {stats.pending > 0 && (
        <div className="bg-blue-50 p-4 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-medium text-blue-900">Bulk Actions</h4>
              <p className="text-sm text-blue-700">
                {stats.pending} connections pending review
              </p>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => {
                  filteredConnections
                    .filter(c => c.status === 'pending' && c.confidence >= 0.8)
                    .forEach(c => onApprove(c.id));
                }}
                className="px-3 py-2 text-sm bg-green-600 text-white rounded hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                Approve High Confidence
              </button>
              <button
                onClick={() => {
                  filteredConnections
                    .filter(c => c.status === 'pending' && c.confidence < 0.3)
                    .forEach(c => onReject(c.id));
                }}
                className="px-3 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                Reject Low Confidence
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};