import type {
  AppSettings,
  BenchmarkRun,
  CityGraph,
  CompareResponse,
  GraphEdge,
  GraphNode,
  GraphStats,
  GraphSummary,
  HealthStatus,
  MultiStopResponse,
  OptimizationObjective,
  RouteHistoryItem,
  RouteMetrics,
  TraceEvent,
  TrafficEvent,
  TrafficLevel,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '') + '/api';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const text = await resp.text();
    let data: any;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new ApiError('Invalid JSON response from server', resp.status);
    }
    if (!resp.ok) {
      throw new ApiError(data.error || `Request failed (${resp.status})`, resp.status, data.code);
    }
    return data as T;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new ApiError('Request timed out', 504, 'TIMEOUT');
    }
    if (err instanceof ApiError) throw err;
    throw new ApiError(err.message || 'Backend API unreachable', 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: () => request<HealthStatus>('/health'),
  getGraph: () => request<{ ok: boolean; graph: CityGraph }>('/graph'),
  listGraphs: () => request<{ ok: boolean; graphs: GraphSummary[] }>('/graphs'),
  activateGraph: (id: number) =>
    request<{ ok: boolean; graph: CityGraph }>(`/graph/${id}/activate`, { method: 'POST' }),
  resetGraph: () => request<{ ok: boolean; graph: CityGraph }>('/graph/reset', { method: 'POST' }),
  getStats: () => request<{ ok: boolean; stats: GraphStats }>('/graph/stats'),
  getComponents: (ignoreBlocked = false) =>
    request<{ ok: boolean; count: number; isConnected: boolean; components: string[][]; executionTimeMs: number }>(
      `/graph/components?ignoreBlocked=${ignoreBlocked}`
    ),
  runTraversal: (algorithm: 'bfs' | 'dfs', start: string, ignoreBlocked = false) =>
    request<{ ok: boolean; algorithm: string; order: string[]; executionTimeMs: number }>('/graph/traversal', {
      method: 'POST',
      body: JSON.stringify({ algorithm, start, ignoreBlocked }),
    }),
  addNode: (node: { name: string; lat: number; lng: number; zone?: string }) =>
    request<{ ok: boolean; node: GraphNode; graph: CityGraph }>('/graph/nodes', {
      method: 'POST',
      body: JSON.stringify(node),
    }),
  removeNode: (id: string) =>
    request<{ ok: boolean; graph: CityGraph }>(`/graph/nodes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addEdge: (edge: {
    from: string;
    to: string;
    distanceKm?: number;
    baseTimeMin?: number;
    roadName?: string;
    trafficLevel?: TrafficLevel;
    bidirectional?: boolean;
  }) =>
    request<{ ok: boolean; edge: GraphEdge; graph: CityGraph }>('/graph/edges', {
      method: 'POST',
      body: JSON.stringify(edge),
    }),
  updateEdge: (id: string, updates: Partial<GraphEdge>) =>
    request<{ ok: boolean; edge: GraphEdge; graph: CityGraph }>(`/graph/edges/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
  removeEdge: (id: string) =>
    request<{ ok: boolean; graph: CityGraph }>(`/graph/edges/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateTraffic: (edgeId: string, trafficLevel: TrafficLevel, trafficFactor?: number) =>
    request<{ ok: boolean; edge: GraphEdge; graph: CityGraph }>('/traffic/update', {
      method: 'POST',
      body: JSON.stringify({ edgeId, trafficLevel, trafficFactor }),
    }),
  blockRoad: (edgeId: string, blocked: boolean) =>
    request<{ ok: boolean; edge: GraphEdge; graph: CityGraph }>('/roads/block', {
      method: 'POST',
      body: JSON.stringify({ edgeId, blocked }),
    }),
  getTrafficEvents: (limit = 25) =>
    request<{ ok: boolean; events: TrafficEvent[] }>(`/traffic/events?limit=${limit}`),
  importOsm: (payload: { data?: any; bbox?: [number, number, number, number]; name?: string; city?: string }) =>
    request<{ ok: boolean; graph: CityGraph }>(
      '/graph/import/osm',
      { method: 'POST', body: JSON.stringify(payload) },
      28000
    ),
  dijkstra: (body: { source: string; target: string; objective: OptimizationObjective; trace?: boolean }) =>
    request<{ ok: boolean; route: RouteMetrics; trace?: TraceEvent[]; historyId?: number }>('/route/dijkstra', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  astar: (body: { source: string; target: string; objective: OptimizationObjective; trace?: boolean }) =>
    request<{ ok: boolean; route: RouteMetrics; trace?: TraceEvent[]; historyId?: number }>('/route/astar', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  compare: (body: { source: string; target: string; objective: OptimizationObjective; trace?: boolean }) =>
    request<CompareResponse>('/route/compare', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  alternatives: (body: { source: string; target: string; objective: OptimizationObjective; maxRoutes?: number }) =>
    request<{ ok: boolean; routes: RouteMetrics[] }>('/route/alternatives', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  multiStop: (body: { stops: string[]; objective: OptimizationObjective; returnToStart?: boolean }) =>
    request<MultiStopResponse>('/route/multistop', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  runBenchmark: (body: {
    mode: 'scaling' | 'active';
    source?: string;
    target?: string;
    objective: OptimizationObjective;
    iterations?: number;
    gridSizes?: number[];
  }) =>
    request<BenchmarkRun & { ok: boolean }>(
      '/benchmark',
      { method: 'POST', body: JSON.stringify(body) },
      30000
    ),
  getBenchmarks: (limit = 20) =>
    request<{ ok: boolean; benchmarks: BenchmarkRun[] }>(`/benchmarks?limit=${limit}`),
  getHistory: (savedOnly = false, limit = 50) =>
    request<{ ok: boolean; history: RouteHistoryItem[] }>(`/history?saved=${savedOnly}&limit=${limit}`),
  saveHistory: (id: number, saved: boolean, label?: string) =>
    request<{ ok: boolean }>(`/history/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ saved, label }),
    }),
  deleteHistory: (id: number) =>
    request<{ ok: boolean }>(`/history/${id}`, { method: 'DELETE' }),
  getSettings: () => request<{ ok: boolean; settings: AppSettings }>('/settings'),
  updateSettings: (settings: AppSettings) =>
    request<{ ok: boolean; settings: AppSettings }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
};
