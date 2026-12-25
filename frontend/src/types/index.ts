export type TrafficLevel = 'low' | 'moderate' | 'heavy' | 'blocked';
export type OptimizationObjective = 'distance' | 'time' | 'traffic';
export type RoutingAlgorithm = 'dijkstra' | 'astar' | 'compare';

export interface GraphNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  zone: string;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  distanceKm: number;
  baseTimeMin: number;
  trafficFactor: number;
  trafficLevel: TrafficLevel;
  blocked: boolean;
  roadName: string;
  bidirectional: boolean;
}

export interface CityGraph {
  id: number;
  name: string;
  source: string;
  description: string;
  city: string;
  center: { lat: number; lng: number };
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphSummary {
  id: number;
  name: string;
  source: string;
  city: string;
  is_active: number;
  node_count: number;
  edge_count: number;
  created_at: string;
  updated_at: string;
}

export interface GraphStats {
  graphId: number;
  graphName: string;
  source: string;
  city: string;
  nodeCount: number;
  edgeCount: number;
  directedEdgeCount: number;
  blockedRoads: number;
  heavyTrafficRoads: number;
  moderateTrafficRoads: number;
  lowTrafficRoads: number;
  totalRoadLengthKm: number;
  averageDegree: number;
  connectedComponents: number;
  isConnected: boolean;
  physicalComponents: number;
  estimatedMemoryBytes: number;
  components: string[][];
  activeRoutesCalculated: number;
  savedRoutesCount: number;
  avgRouteDistanceKm: number;
}

export interface RouteMetrics {
  found: boolean;
  algorithm: string;
  objective: OptimizationObjective;
  totalCost: number;
  totalDistanceKm: number;
  totalTimeMin: number;
  totalTrafficExposure: number;
  visitedNodes: number;
  edgesRelaxed: number;
  executionTimeMs: number;
  estimatedMemoryBytes: number;
  path: string[];
  edgeIds: string[];
  error?: string;
}

export interface TraceEvent {
  step: number;
  type: 'visit' | 'relax' | 'skip_blocked' | 'pop_stale' | 'found' | 'unreachable';
  node: string;
  from?: string;
  to?: string;
  distance: number;
  heuristic: number;
  fScore: number;
  edgeWeight?: number;
  queueSize: number;
  visitedCount: number;
  pqSnapshot: { node: string; score: number }[];
}

export interface CompareResponse {
  ok: boolean;
  dijkstra: RouteMetrics;
  astar: RouteMetrics;
  dijkstraTrace?: TraceEvent[];
  astarTrace?: TraceEvent[];
  optimalCostMatch: boolean;
  peakRssBytes?: number;
  historyId?: number;
}

export interface MultiStopResponse {
  ok: boolean;
  method: string;
  limitations: string;
  orderedStops: string[];
  path: string[];
  edgeIds: string[];
  totalCost: number;
  totalDistanceKm: number;
  totalTimeMin: number;
  totalTrafficExposure: number;
  visitedNodes: number;
  executionTimeMs: number;
  error?: string;
}

export interface RouteHistoryItem {
  id: number;
  graphId: number;
  algorithm: string;
  objective: OptimizationObjective;
  source: string;
  target: string;
  path: string[];
  edgeIds: string[];
  totalDistanceKm: number;
  totalTimeMin: number;
  totalTrafficExposure: number;
  totalCost: number;
  visitedNodes: number;
  edgesRelaxed: number;
  executionTimeMs: number;
  saved: boolean;
  label: string;
  createdAt: string;
}

export interface TrafficEvent {
  id: number;
  edgeId: string;
  roadName: string;
  trafficLevel: TrafficLevel;
  trafficFactor: number;
  blocked: boolean;
  createdAt: string;
}

export interface BenchmarkPoint {
  gridSize?: number;
  nodes: number;
  edges: number;
  source: string;
  target: string;
  objective: OptimizationObjective;
  iterations: number;
  optimalCostMatch: boolean;
  peakRssBytes: number;
  dijkstra: RouteMetrics;
  astar: RouteMetrics;
}

export interface BenchmarkRun {
  id: number;
  graphId: number | null;
  mode: string;
  objective: OptimizationObjective;
  iterations: number;
  hardwareInfo: {
    platform: string;
    arch: string;
    cpuModel: string;
    cpuCores: number;
    totalMemMb: number;
    nodeVersion: string;
  };
  results: BenchmarkPoint[];
  peakRssBytes: number;
  createdAt: string;
}

export interface HealthStatus {
  ok: boolean;
  service: string;
  version: string;
  timestamp: string;
  database: { connected: boolean; engine: string; path: string };
  engine: {
    available: boolean;
    binaryPath: string;
    engine?: string;
    version?: string;
    compiler?: string;
    algorithms?: string[];
    error?: string;
  };
  activeDataset: {
    id: number;
    name: string;
    source: string;
    nodeCount: number;
    edgeCount: number;
  };
}

export interface AppSettings {
  defaultAlgorithm?: RoutingAlgorithm;
  defaultObjective?: OptimizationObjective;
  defaultSpeedMs?: number;
  distanceUnit?: 'km' | 'mi';
  showTrafficOverlay?: boolean;
}
