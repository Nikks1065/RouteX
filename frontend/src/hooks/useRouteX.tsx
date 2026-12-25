import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { AppSettings, CityGraph, GraphStats, HealthStatus } from '../types';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface RouteXContextValue {
  graph: CityGraph | null;
  stats: GraphStats | null;
  health: HealthStatus | null;
  settings: AppSettings;
  loading: boolean;
  error: string | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: number) => void;
  refreshAll: () => Promise<void>;
  refreshGraph: (nextGraph?: CityGraph) => Promise<void>;
  updateSettings: (next: AppSettings) => Promise<void>;
  nodeName: (id: string) => string;
  formatDistance: (km: number) => string;
}

const RouteXContext = createContext<RouteXContextValue | undefined>(undefined);

export const RouteXProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [graph, setGraph] = useState<CityGraph | null>(null);
  const [stats, setStats] = useState<GraphStats | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    defaultAlgorithm: 'astar',
    defaultObjective: 'distance',
    defaultSpeedMs: 420,
    distanceUnit: 'km',
    showTrafficOverlay: true,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshGraph = useCallback(async (nextGraph?: CityGraph) => {
    try {
      if (nextGraph) {
        setGraph(nextGraph);
      } else {
        const gRes = await api.getGraph();
        setGraph(gRes.graph);
      }
      const sRes = await api.getStats();
      setStats(sRes.stats);
    } catch (err: any) {
      setError(err.message || 'Unable to load graph stats');
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, gRes, sRes, setRes] = await Promise.allSettled([
        api.health(),
        api.getGraph(),
        api.getStats(),
        api.getSettings(),
      ]);

      if (hRes.status === 'fulfilled') {
        setHealth(hRes.value);
      } else {
        setHealth(null);
      }
      if (gRes.status === 'fulfilled') {
        setGraph(gRes.value.graph);
      } else {
        setError('Backend API is unreachable. Start backend server on port 4000.');
      }
      if (sRes.status === 'fulfilled') {
        setStats(sRes.value.stats);
      }
      if (setRes.status === 'fulfilled' && Object.keys(setRes.value.settings || {}).length > 0) {
        setSettings((prev) => ({ ...prev, ...setRes.value.settings }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const updateSettings = useCallback(
    async (next: AppSettings) => {
      const merged = { ...settings, ...next };
      setSettings(merged);
      try {
        await api.updateSettings(merged);
        notify('success', 'Preferences saved to SQLite');
      } catch (err: any) {
        notify('error', err.message || 'Failed to save preferences');
      }
    },
    [settings, notify]
  );

  const nodeName = useCallback(
    (id: string) => {
      const found = graph?.nodes.find((n) => n.id === id);
      return found ? found.name : id;
    },
    [graph]
  );

  const formatDistance = useCallback(
    (km: number) => {
      if (settings.distanceUnit === 'mi') {
        return `${(km * 0.621371).toFixed(2)} mi`;
      }
      return `${km.toFixed(2)} km`;
    },
    [settings.distanceUnit]
  );

  return (
    <RouteXContext.Provider
      value={{
        graph,
        stats,
        health,
        settings,
        loading,
        error,
        searchQuery,
        setSearchQuery,
        toasts,
        notify,
        dismissToast,
        refreshAll,
        refreshGraph,
        updateSettings,
        nodeName,
        formatDistance,
      }}
    >
      {children}
    </RouteXContext.Provider>
  );
};

export function useRouteX() {
  const ctx = useContext(RouteXContext);
  if (!ctx) throw new Error('useRouteX must be used inside RouteXProvider');
  return ctx;
}
