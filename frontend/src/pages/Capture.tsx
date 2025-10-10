/**
 * Task 7: Frontend React Foundation - Capture Page
 * Main video capture interface for the popup
 */
import React, { useState, useEffect } from 'react';
import { useExtensionMessaging } from '../lib/messaging';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Button } from '../components/shared/Button';

const Capture: React.FC = () => {
  const { isYouTubePage, getYouTubeVideoId, sendToBackground } = useExtensionMessaging();
  const [isYouTube, setIsYouTube] = useState(false);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState('default');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');
  
  useEffect(() => {
    const checkPage = async () => {
      const isYT = await isYouTubePage();
      const id = await getYouTubeVideoId();
      setIsYouTube(isYT);
      setVideoId(id);
    };
    
    checkPage();
  }, [isYouTubePage, getYouTubeVideoId]);
  
  const handleCapture = async () => {
    if (!videoId) return;
    
    setLoading(true);
    try {
      await sendToBackground({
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
      
      // Reset form after successful capture
      setNotes('');
      setTags('');
      
      // Show success feedback (could be improved with toast notifications)
      alert('Video captured successfully!');
    } catch (error) {
      console.error('Failed to capture video:', error);
      alert('Failed to capture video. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  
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
        <Button 
          variant="ghost" 
          onClick={() => chrome.tabs.create({ url: 'https://www.youtube.com' })}
        >
          Open YouTube
        </Button>
      </div>
    );
  }
  
  return (
    <div className="space-y-4">
      <div className="card">
        <div className="card-header">
          Capture YouTube Video
        </div>
        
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
              />
            </div>
            
            <Button 
              variant="primary" 
              onClick={handleCapture}
              disabled={loading}
              className="w-full"
            >
              {loading ? (
                <>
                  <LoadingSpinner className="mr-2" />
                  Capturing...
                </>
              ) : (
                'Capture Video'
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