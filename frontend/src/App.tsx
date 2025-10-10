/**
 * Task 7: Frontend React Foundation - Main App Component
 * Root application component with React Router for popup navigation
 */
import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Navigation from './components/Navigation.tsx';
import Capture from './pages/Capture.tsx';
import Library from './pages/Library.tsx';
import Settings from './pages/Settings.tsx';
import { useExtensionMessaging } from './lib/messaging';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { LoadingSpinner } from './components/shared/LoadingSpinner';

const App: React.FC = () => {
  const { isConnected } = useExtensionMessaging();
  const [connectionRetries, setConnectionRetries] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  const MAX_RETRIES = 3;
  
  // Handle popup lifecycle events
  useEffect(() => {
    // Store initial popup state
    const initialState = {
      openedAt: Date.now(),
      url: window.location.href
    };
    
    // Save state to sessionStorage for potential restoration
    sessionStorage.setItem('youtube-collections-popup-state', JSON.stringify(initialState));
    
    // Cleanup function for when popup is closed
    const handleBeforeUnload = () => {
      // Clear any pending operations or state
      sessionStorage.removeItem('youtube-collections-popup-state');
    };
    
    // Handle visibility changes (popup focus/blur)
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Popup lost focus - pause any non-critical operations
        console.log('Popup backgrounded');
      } else {
        // Popup regained focus - resume operations
        console.log('Popup foregrounded');
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);
  
  // Connection retry logic
  const retryConnection = useCallback(async () => {
    if (connectionRetries < MAX_RETRIES && !isConnected) {
      setIsRetrying(true);
      setConnectionRetries(prev => prev + 1);
      
      // Wait a bit before retrying
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      try {
        // Force a reconnection attempt by reloading the popup
        window.location.reload();
      } catch (error) {
        console.error('Failed to retry connection:', error);
      } finally {
        setIsRetrying(false);
      }
    }
  }, [connectionRetries, isConnected]);
  
  // Auto-retry connection after a delay
  useEffect(() => {
    if (!isConnected && connectionRetries === 0) {
      const timer = setTimeout(() => {
        retryConnection();
      }, 3000); // Wait 3 seconds before first retry
      
      return () => clearTimeout(timer);
    }
  }, [isConnected, connectionRetries, retryConnection]);
  
  if (!isConnected) {
    return (
      <div className="popup-container flex items-center justify-center bg-gray-50">
        <div className="text-center p-6 max-w-sm">
          <div className="mb-4">
            <LoadingSpinner size="lg" className="mx-auto mb-4" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {connectionRetries === 0 ? 'Connecting to Extension' : 'Connection Lost'}
          </h3>
          <p className="text-sm text-gray-600 mb-4">
            {connectionRetries === 0 
              ? 'Please wait while we establish connection...'
              : `Retrying connection (${connectionRetries}/${MAX_RETRIES})...`
            }
          </p>
          
          {connectionRetries >= MAX_RETRIES && (
            <div className="space-y-3">
              <p className="text-sm text-red-600">
                Unable to connect to the extension background script.
              </p>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-youtube-red text-white rounded-md hover:bg-red-700 transition-colors text-sm"
              >
                Reload Extension
              </button>
            </div>
          )}
          
          {connectionRetries > 0 && connectionRetries < MAX_RETRIES && !isRetrying && (
            <button
              onClick={retryConnection}
              className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors text-sm"
            >
              Retry Now
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary
      onError={(error, errorInfo) => {
        console.error('App Error:', error, errorInfo);
        // Could send to analytics service here
      }}
    >
      <div className="popup-container bg-gray-50">
        <Router>
          <div className="h-full flex flex-col">
            {/* Navigation Header */}
            <div className="popup-header bg-white">
              <div className="flex items-center justify-between mb-3">
                <h1 className="text-lg font-bold text-gray-900">
                  YouTube Collections
                </h1>
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-xs text-gray-500">Connected</span>
                </div>
              </div>
              <Navigation />
            </div>

            {/* Main Content */}
            <div className="popup-content flex-1">
              <div className="popup-safe-area">
                <ErrorBoundary>
                  <Routes>
                    <Route path="/capture" element={<Capture />} />
                    <Route path="/library" element={<Library />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/" element={<Navigate to="/capture" replace />} />
                  </Routes>
                </ErrorBoundary>
              </div>
            </div>
          </div>
        </Router>
      </div>
    </ErrorBoundary>
  );
};

export default App;