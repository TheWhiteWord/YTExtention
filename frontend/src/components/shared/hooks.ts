/**
 * Shared UI Hooks for AI Interactions
 * Custom React hooks for managing AI-powered workflows and states
 */

import { useState, useEffect, useCallback } from 'react';
import { useExtensionMessaging } from '@/lib/messaging';
import type { 
  AIEntryRefined,
  AIAnalysisProgress,
  AIConnectionsDiscovered,
  SummaryDirectionGenerated 
} from '@contracts/messages';

/**
 * Hook for managing AI entry refinement workflow
 */
export function useAIEntryRefinement(youtubeId: string, requestId: string) {
  const { onMessage } = useExtensionMessaging();
  const [isRefining, setIsRefining] = useState(false);
  const [refinedEntry, setRefinedEntry] = useState<AIEntryRefined | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cleanup = onMessage<{ kind: 'background.ai-entry.refined'; payload: AIEntryRefined }>(
      'background.ai-entry.refined',
      (refined) => {
        if (refined.youtubeId === youtubeId && refined.requestId === requestId) {
          setRefinedEntry(refined);
          setIsRefining(false);
          setError(null);
        }
      }
    );

    return cleanup;
  }, [youtubeId, requestId, onMessage]);

  const startRefinement = useCallback(() => {
    setIsRefining(true);
    setError(null);
  }, []);

  const handleError = useCallback((errorMessage: string) => {
    setIsRefining(false);
    setError(errorMessage);
  }, []);

  const reset = useCallback(() => {
    setIsRefining(false);
    setRefinedEntry(null);
    setError(null);
  }, []);

  return {
    isRefining,
    refinedEntry,
    error,
    startRefinement,
    handleError,
    reset
  };
}

/**
 * Hook for tracking AI analysis progress
 */
export function useAIAnalysisProgress(youtubeId: string) {
  const { onMessage } = useExtensionMessaging();
  const [progress, setProgress] = useState<AIAnalysisProgress | null>(null);
  const [isComplete, setIsComplete] = useState(false);

  useEffect(() => {
    const cleanup = onMessage<{ kind: 'background.ai-analysis.progress'; payload: AIAnalysisProgress }>(
      'background.ai-analysis.progress',
      (progressUpdate) => {
        if (progressUpdate.youtubeId === youtubeId) {
          setProgress(progressUpdate);
          setIsComplete(progressUpdate.stage === 'completed');
        }
      }
    );

    return cleanup;
  }, [youtubeId, onMessage]);

  const reset = useCallback(() => {
    setProgress(null);
    setIsComplete(false);
  }, []);

  return { progress, isComplete, reset };
}

/**
 * Hook for managing directional summaries
 */
export function useDirectionalSummaries(youtubeId: string) {
  const { onMessage } = useExtensionMessaging();
  const [summaries, setSummaries] = useState<Map<string, SummaryDirectionGenerated>>(new Map());
  const [loadingSummaries, setLoadingSummaries] = useState<Set<string>>(new Set());

  useEffect(() => {
    const cleanup = onMessage<{ kind: 'background.summary-direction.generated'; payload: SummaryDirectionGenerated }>(
      'background.summary-direction.generated',
      (generated) => {
        if (generated.youtubeId === youtubeId) {
          setSummaries(prev => {
            const updated = new Map(prev);
            updated.set(generated.summary.direction, generated);
            return updated;
          });
          
          setLoadingSummaries(prev => {
            const updated = new Set(prev);
            updated.delete(generated.summary.direction);
            return updated;
          });
        }
      }
    );

    return cleanup;
  }, [youtubeId, onMessage]);

  const startSummaryGeneration = useCallback((direction: string) => {
    setLoadingSummaries(prev => new Set(prev).add(direction));
  }, []);

  const getSummary = useCallback((direction: string) => {
    return summaries.get(direction);
  }, [summaries]);

  const isLoading = useCallback((direction: string) => {
    return loadingSummaries.has(direction);
  }, [loadingSummaries]);

  const reset = useCallback(() => {
    setSummaries(new Map());
    setLoadingSummaries(new Set());
  }, []);

  return {
    summaries,
    getSummary,
    isLoading,
    startSummaryGeneration,
    reset
  };
}

/**
 * Hook for managing connection discovery
 */
export function useConnectionDiscovery(youtubeId: string) {
  const { onMessage } = useExtensionMessaging();
  const [newConnections, setNewConnections] = useState<AIConnectionsDiscovered | null>(null);
  const [approvedConnections, setApprovedConnections] = useState<string[]>([]);
  const [rejectedConnections, setRejectedConnections] = useState<string[]>([]);

  useEffect(() => {
    const cleanup = onMessage<{ kind: 'background.ai-connections.discovered'; payload: AIConnectionsDiscovered }>(
      'background.ai-connections.discovered',
      (discovered) => {
        if (discovered.youtubeId === youtubeId) {
          setNewConnections(discovered);
        }
      }
    );

    return cleanup;
  }, [youtubeId, onMessage]);

  const approveConnection = useCallback((connectionId: string) => {
    setApprovedConnections(prev => [...prev.filter(id => id !== connectionId), connectionId]);
    setRejectedConnections(prev => prev.filter(id => id !== connectionId));
  }, []);

  const rejectConnection = useCallback((connectionId: string) => {
    setRejectedConnections(prev => [...prev.filter(id => id !== connectionId), connectionId]);
    setApprovedConnections(prev => prev.filter(id => id !== connectionId));
  }, []);

  const resetConnections = useCallback(() => {
    setApprovedConnections([]);
    setRejectedConnections([]);
  }, []);

  return {
    newConnections,
    approvedConnections,
    rejectedConnections,
    approveConnection,
    rejectConnection,
    resetConnections
  };
}

/**
 * Hook for managing AI interaction state across components
 */
export function useAIInteractionState(youtubeId: string, requestId: string) {
  const refinement = useAIEntryRefinement(youtubeId, requestId);
  const progress = useAIAnalysisProgress(youtubeId);
  const summaries = useDirectionalSummaries(youtubeId);
  const connections = useConnectionDiscovery(youtubeId);

  const resetAll = useCallback(() => {
    refinement.reset();
    progress.reset();
    summaries.reset();
    connections.resetConnections();
  }, [refinement, progress, summaries, connections]);

  return {
    refinement,
    progress,
    summaries,
    connections,
    resetAll
  };
}

/**
 * Hook for debouncing user input
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

/**
 * Hook for managing async operations with loading states
 */
export function useAsyncOperation<T = any>() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<T | null>(null);

  const execute = useCallback(async (operation: () => Promise<T>) => {
    setLoading(true);
    setError(null);

    try {
      const result = await operation();
      setData(result);
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setLoading(false);
    setError(null);
    setData(null);
  }, []);

  return { loading, error, data, execute, reset };
}

/**
 * Hook for managing local storage state
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  const setValue = useCallback((value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(`Error setting localStorage key "${key}":`, error);
    }
  }, [key, storedValue]);

  return [storedValue, setValue] as const;
}