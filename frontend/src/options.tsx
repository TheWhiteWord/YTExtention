/**
 * Task 7: Frontend React Foundation - Options Page Entry Point
 * Entry point for the Chrome extension options page
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import Settings from './pages/Settings.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
import './styles.css';

// Initialize React app for options page
const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

const root = createRoot(container);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-2xl mx-auto px-4">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h1 className="text-2xl font-bold text-gray-900 mb-6">
              YouTube Collections - Settings
            </h1>
            <Settings />
          </div>
        </div>
      </div>
    </ErrorBoundary>
  </React.StrictMode>
);

// Handle page cleanup
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    // Any cleanup logic for options page
  });
}