/**
 * Task 7: Frontend React Foundation - Popup Entry Point
 * Main entry point for the popup React application
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles.css';

// Initialize React app
const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

const root = createRoot(container);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Handle extension context cleanup
if (typeof window !== 'undefined') {
  // Cleanup when popup is closed
  window.addEventListener('beforeunload', () => {
    // Any cleanup logic can go here
  });
}