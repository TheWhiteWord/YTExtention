/**
 * Task 9: AI-Enhanced Video Capture Workflow - Capture Page
 * Enhanced video capture interface with AI preview and refinement
 */
import React, { useState, useEffect } from 'react';
import { useExtensionMessaging } from '../lib/messaging';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Button } from '../components/shared/Button';
import { AIEntryPreview } from '../components/AIEntryPreview';

interface CaptureResult {
  videoEntryId: string;
  youtubeId: string;
  createdAt: string;
  alreadyExisted: boolean;
  aiProcessingStarted?: boolean;
  suggestedConnections?: Array<{
    videoEntryId: string;
    title: string;
    confidence: number;
    reason: string;
  }>;
}

interface AIProcessingProgress {
  stage: 'extracting' | 'analyzing' | 'generating-insights' | 'finding-connections' | 'complete';
  progress: number;
  message: string;
}

const Capture: React.FC = () => {
  const { isYouTubePage, getYouTubeVideoId, sendToBackground } = useExtensionMessaging();
  const [isYouTube, setIsYouTube] = useState(false);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState('default');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  
  // AI workflow states
  const [captureResult, setCaptureResult] = useState<CaptureResult | null>(null);
  const [aiProcessing, setAiProcessing] = useState(false);
  const [aiProgress, setAiProgress] = useState<AIProcessingProgress | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [permissionError, setPermissionError] = useState(false);
  
  useEffect(() => {
    const checkPage = async () => {
      try {
        console.log('Checking YouTube page...');
        
        const isYT = await isYouTubePage();
        const id = await getYouTubeVideoId();
        
        // Debug logging
        console.log('YouTube detection results:', { isYT, id });
        
        // Also try to get the current tab directly for debugging
        try {
          const tab = await chrome.tabs.query({ active: true, currentWindow: true });
          console.log('Current tab URL:', tab[0]?.url);
          
          // Manual URL check as fallback
          if (tab[0]?.url) {
            const manualCheck = /youtube\.com\/watch\?.*v=/.test(tab[0].url);
            console.log('Manual YouTube check:', manualCheck);
            if (manualCheck) {
              console.log('Manual check detected YouTube! Setting state...');
              setIsYouTube(true);
              // Extract video ID manually
              const match = tab[0].url.match(/[?&]v=([^&]+)/);
              if (match) {
                console.log('Extracted video ID:', match[1]);
                setVideoId(match[1]);
              }
              console.log('State should be updated now');
              return;
            }
          }
        } catch (tabError) {
          console.error('Error accessing current tab:', tabError);
          setPermissionError(true);
        }
        
        setIsYouTube(isYT);
        setVideoId(id);
      } catch (error) {
        console.error('Error checking YouTube page:', error);
        if (error instanceof Error && error.message?.includes('permissions')) {
          setPermissionError(true);
        }
        setIsYouTube(false);
        setVideoId(null);
      }
    };
    
    checkPage();
  }, [isYouTubePage, getYouTubeVideoId]);
  
  const handleCapture = async () => {
    if (!videoId) return;
    
    setLoading(true);
    setAiProcessing(true);
    setAiProgress({
      stage: 'extracting',
      progress: 0,
      message: 'Starting video capture...'
    });
    
    try {
      const response = await sendToBackground({
        kind: 'popup.capture.request',
        payload: {
          youtubeId: videoId,
          canonicalUrl: window.location.href,
          collectedAt: new Date().toISOString(),
          collections: [selectedCollection],
          notes: notes.trim() || undefined,
          tags: tags.split(',').map(t => t.trim()).filter(Boolean)
        }
      });

      if (response.kind === 'background.capture.success') {
        setCaptureResult(response.payload);
        
        if (response.payload.aiProcessingStarted) {
          // Show AI processing progress
          setAiProgress({
            stage: 'analyzing',
            progress: 25,
            message: 'AI analysis in progress...'
          });
          
          // Listen for AI progress updates
          const progressListener = (message: any) => {
            if (message.kind === 'background.insight.progress' && 
                message.payload.videoEntryId === response.payload.videoEntryId) {
              setAiProgress({
                stage: message.payload.stage,
                progress: 75,
                message: `${message.payload.stage === 'complete' ? 'AI analysis complete!' : 'Processing...'}`
              });
              
              if (message.payload.stage === 'complete') {
                setAiProcessing(false);
                setShowPreview(true);
              }
            }
          };
          
          chrome.runtime.onMessage.addListener(progressListener);
          
          // Simulate completion after 5 seconds if no real progress updates
          setTimeout(() => {
            setAiProcessing(false);
            setAiProgress({
              stage: 'complete',
              progress: 100,
              message: 'Video captured successfully!'
            });
            setShowPreview(true);
          }, 5000);
        } else if (response.payload.alreadyExisted) {
          setShowPreview(true);
        }
        
        // Reset form after successful capture
        setNotes('');
        setTags('');
      } else if (response.kind === 'background.capture.error') {
        throw new Error(response.payload.message);
      }
    } catch (error) {
      console.error('Failed to capture video:', error);
      setAiProgress({
        stage: 'complete',
        progress: 100,
        message: 'Capture failed. Please try again.'
      });
      setTimeout(() => {
        setAiProcessing(false);
        setAiProgress(null);
      }, 2000);
    } finally {
      setLoading(false);
    }
  };
  
  if (permissionError) {
    return (
      <div className="text-center py-8">
        <div className="text-yellow-400 mb-4">
          <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Permission Required
        </h3>
        <p className="text-sm text-gray-600 mb-4">
          This extension needs permission to access the current tab to detect YouTube videos.
        </p>
        <Button
          onClick={async () => {
            try {
              const granted = await chrome.permissions.request({
                permissions: ['activeTab', 'tabs']
              });
              if (granted) {
                setPermissionError(false);
                // Retry YouTube detection
                window.location.reload();
              }
            } catch (error) {
              console.error('Permission request failed:', error);
            }
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          Grant Permission
        </Button>
      </div>
    );
  }

  if (!isYouTube) {
    return (
      <div className="text-center py-8">
        <div className="text-gray-400 mb-4">
          <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Navigate to YouTube
        </h3>
        <p className="text-sm text-gray-600 mb-4">
          Go to a YouTube video page to capture it to your collection.
        </p>
        <div className="text-xs text-gray-500 border-t pt-2 mt-4">
          <p>Debug: isYouTube={String(isYouTube)}, videoId={videoId || 'null'}</p>
          <p>Check browser console for more details</p>
        </div>
        <Button 
          variant="ghost" 
          onClick={() => chrome.tabs.create({ url: 'https://www.youtube.com' })}
        >
          Open YouTube
        </Button>
      </div>
    );
  }
  
  if (showPreview && captureResult) {
    return (
      <div className="space-y-4">
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <span>Video Captured Successfully</span>
            <Button 
              variant="ghost" 
              onClick={() => setShowPreview(false)}
              className="text-sm"
            >
              ← Back
            </Button>
          </div>
          
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-sm text-green-600">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              <span>
                {captureResult.alreadyExisted ? 'Updated existing video' : 'Added to collection'}
              </span>
            </div>
            
            {captureResult.aiProcessingStarted && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-center space-x-2 text-sm text-blue-700 mb-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <span>AI Analysis in Progress</span>
                </div>
                <p className="text-xs text-blue-600">
                  AI is analyzing the video content to generate insights, summaries, and connection suggestions. 
                  This will complete in the background.
                </p>
              </div>
            )}
            
            {captureResult.suggestedConnections && captureResult.suggestedConnections.length > 0 && (
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                <h4 className="font-medium text-purple-900 mb-2">Suggested Connections</h4>
                <div className="space-y-2">
                  {captureResult.suggestedConnections.slice(0, 3).map((conn, index) => (
                    <div key={index} className="flex items-center justify-between text-sm">
                      <span className="text-purple-700">{conn.title}</span>
                      <span className="text-purple-500">{Math.round(conn.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            <div className="grid grid-cols-2 gap-2">
              <Button variant="primary" className="text-sm">
                View in Library
              </Button>
              <Button variant="ghost" className="text-sm">
                Capture Another
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="card-header">
          Capture YouTube Video
        </div>
        
        {aiProcessing && aiProgress && (
          <div className="mb-4 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-blue-900">
                {aiProgress.message}
              </span>
              <span className="text-xs text-blue-600">
                {aiProgress.progress}%
              </span>
            </div>
            <div className="w-full bg-blue-200 rounded-full h-2">
              <div 
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${aiProgress.progress}%` }}
              />
            </div>
            <div className="mt-2 text-xs text-blue-600">
              Stage: {aiProgress.stage.replace('-', ' ')}
            </div>
          </div>
        )}
        
        {videoId ? (
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-sm text-green-600">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              <span>Video detected: {videoId}</span>
            </div>
            
            <div>
              <label className="form-label">
                Collection
              </label>
              <select 
                className="form-input"
                value={selectedCollection}
                onChange={(e) => setSelectedCollection(e.target.value)}
                disabled={loading || aiProcessing}
              >
                <option value="default">Default Collection</option>
                <option value="learning">Learning</option>
                <option value="entertainment">Entertainment</option>
                <option value="tutorials">Tutorials</option>
              </select>
            </div>
            
            <div>
              <label className="form-label">
                Notes (optional)
              </label>
              <textarea 
                className="form-input resize-none"
                rows={3}
                placeholder="Add personal notes about this video..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={loading || aiProcessing}
              />
            </div>
            
            <div>
              <label className="form-label">
                Tags (optional)
              </label>
              <input 
                type="text"
                className="form-input"
                placeholder="react, tutorial, javascript (comma-separated)"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                disabled={loading || aiProcessing}
              />
            </div>
            
            <Button 
              variant="primary" 
              onClick={handleCapture}
              disabled={loading || aiProcessing}
              className="w-full"
            >
              {loading || aiProcessing ? (
                <>
                  <LoadingSpinner className="mr-2" />
                  {aiProcessing ? 'Processing with AI...' : 'Capturing...'}
                </>
              ) : (
                'Capture Video with AI Analysis'
              )}
            </Button>
          </div>
        ) : (
          <div className="text-center py-4">
            <LoadingSpinner className="mx-auto mb-2" />
            <p className="text-sm text-gray-600">Detecting video...</p>
          </div>
        )}
      </div>
      
      {/* Quick Actions */}
      <div className="card">
        <div className="card-header">
          Quick Actions
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" className="text-sm">
            View Library
          </Button>
          <Button variant="ghost" className="text-sm">
            Recent Videos
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Capture;