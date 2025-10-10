/**
 * Task 7: Frontend React Foundation - Library Page
 * Browse and manage saved videos and collections
 */
import React, { useState, useEffect } from 'react';
import { useExtensionMessaging } from '../lib/messaging';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Button } from '../components/shared/Button';

interface VideoEntry {
  id: string;
  youtubeId: string;
  title: string;
  channelName: string;
  duration: number;
  thumbnailUrl: string;
  watchStatus: 'unwatched' | 'in-progress' | 'watched';
  collections: string[];
  capturedAt: string;
  notes?: string;
  tags: string[];
}

const Library: React.FC = () => {
  const { sendToBackground } = useExtensionMessaging();
  const [videos, setVideos] = useState<VideoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('all');
  const [watchFilter, setWatchFilter] = useState('all');
  
  useEffect(() => {
    const loadVideos = async () => {
      setLoading(true);
      try {
        // This would be implemented when the backend is ready
        // const response = await sendToBackground({ 
        //   kind: 'popup.library.fetch',
        //   payload: {} 
        // });
        // setVideos(response.videos);
        
        // Mock data for now
        setVideos([
          {
            id: '1',
            youtubeId: 'dQw4w9WgXcQ',
            title: 'Sample Video Tutorial',
            channelName: 'Tech Channel',
            duration: 300,
            thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
            watchStatus: 'unwatched',
            collections: ['tutorials'],
            capturedAt: new Date().toISOString(),
            tags: ['react', 'tutorial']
          }
        ]);
      } catch (error) {
        console.error('Failed to load videos:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadVideos();
  }, [sendToBackground]);
  
  const filteredVideos = videos.filter(video => {
    const matchesSearch = searchTerm === '' || 
      video.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      video.channelName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      video.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()));
      
    const matchesCollection = selectedCollection === 'all' || 
      video.collections.includes(selectedCollection);
      
    const matchesWatch = watchFilter === 'all' || 
      video.watchStatus === watchFilter;
      
    return matchesSearch && matchesCollection && matchesWatch;
  });
  
  const formatDuration = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };
  
  const getWatchStatusColor = (status: string): string => {
    switch (status) {
      case 'watched': return 'text-green-600';
      case 'in-progress': return 'text-yellow-600';
      case 'unwatched': return 'text-gray-400';
      default: return 'text-gray-400';
    }
  };
  
  if (loading) {
    return (
      <div className="text-center py-8">
        <LoadingSpinner className="mx-auto mb-4" />
        <p className="text-sm text-gray-600">Loading your library...</p>
      </div>
    );
  }
  
  return (
    <div className="space-y-4">
      {/* Search and Filters */}
      <div className="card">
        <div className="space-y-3">
          <div>
            <input 
              type="text"
              className="form-input"
              placeholder="Search videos, channels, or tags..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          <div className="flex space-x-2">
            <select 
              className="form-input flex-1 text-sm"
              value={selectedCollection}
              onChange={(e) => setSelectedCollection(e.target.value)}
            >
              <option value="all">All Collections</option>
              <option value="default">Default</option>
              <option value="tutorials">Tutorials</option>
              <option value="learning">Learning</option>
              <option value="entertainment">Entertainment</option>
            </select>
            
            <select 
              className="form-input flex-1 text-sm"
              value={watchFilter}
              onChange={(e) => setWatchFilter(e.target.value)}
            >
              <option value="all">All Videos</option>
              <option value="unwatched">Unwatched</option>
              <option value="in-progress">In Progress</option>
              <option value="watched">Watched</option>
            </select>
          </div>
        </div>
      </div>
      
      {/* Results Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600">
          {filteredVideos.length} video{filteredVideos.length !== 1 ? 's' : ''} found
        </p>
        <Button variant="ghost" className="text-xs">
          Sort by Date
        </Button>
      </div>
      
      {/* Video List */}
      <div className="space-y-3">
        {filteredVideos.length === 0 ? (
          <div className="text-center py-8">
            <div className="text-gray-400 mb-4">
              <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No videos found
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              {searchTerm ? 'Try adjusting your search or filters' : 'Start building your video collection'}
            </p>
            {!searchTerm && (
              <Button variant="primary" onClick={() => window.location.hash = '/capture'}>
                Capture Your First Video
              </Button>
            )}
          </div>
        ) : (
          filteredVideos.map(video => (
            <div key={video.id} className="card hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex space-x-3">
                <div className="flex-shrink-0">
                  <img 
                    src={video.thumbnailUrl}
                    alt={video.title}
                    className="w-16 h-12 rounded object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA2NCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjQ4IiBmaWxsPSIjRjNGNEY2Ii8+CjxwYXRoIGQ9Ik0yNCAyMEwyNCAyOEwyOCAyNEwyNCAyMFoiIGZpbGw9IiM5Q0E2QUYiLz4KPC9zdmc+';
                    }}
                  />
                  <div className="text-xs text-gray-500 mt-1 text-center">
                    {formatDuration(video.duration)}
                  </div>
                </div>
                
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-medium text-gray-900 truncate">
                    {video.title}
                  </h4>
                  <p className="text-xs text-gray-600 truncate">
                    {video.channelName}
                  </p>
                  
                  <div className="flex items-center space-x-2 mt-2">
                    <span className={`text-xs ${getWatchStatusColor(video.watchStatus)}`}>
                      ● {video.watchStatus.replace('-', ' ')}
                    </span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-500">
                      {new Date(video.capturedAt).toLocaleDateString()}
                    </span>
                  </div>
                  
                  {video.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {video.tags.slice(0, 3).map(tag => (
                        <span key={tag} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                          {tag}
                        </span>
                      ))}
                      {video.tags.length > 3 && (
                        <span className="text-xs text-gray-400">
                          +{video.tags.length - 3} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="flex-shrink-0">
                  <button className="text-gray-400 hover:text-gray-600 p-1">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Library;