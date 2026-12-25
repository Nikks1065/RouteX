import React, { useEffect, useState } from 'react';
import {
  Navigation,
  Bookmark,
  Download,
  Plus,
  MapPin,
  Ban,
  RefreshCw,
  ArrowRight,
  GitBranch,
  Layers,
  Route as RouteIcon,
} from 'lucide-react';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type {
  CompareResponse,
  GraphEdge,
  GraphNode,
  MultiStopResponse,
  OptimizationObjective,
  RouteMetrics,
  RoutingAlgorithm,
  TrafficLevel,
} from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, LoadingState } from '../components/ui/States';
import { RouteMap } from '../components/map/RouteMap';

type PlannerMode = 'single' | 'multistop';
type MapClickMode = 'select' | 'add_node';

export const RoutePlannerPage: React.FC = () => {
  const { graph, settings, loading, notify, refreshGraph, nodeName, formatDistance } = useRouteX();

  const [mode, setMode] = useState<PlannerMode>('single');
  const [mapClickMode, setMapClickMode] = useState<MapClickMode>('select');
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [algorithm, setAlgorithm] = useState<RoutingAlgorithm>(settings.defaultAlgorithm || 'compare');
  const [objective, setObjective] = useState<OptimizationObjective>(settings.defaultObjective || 'distance');
  const [calculating, setCalculating] = useState(false);

  // Results
  const [primaryRoute, setPrimaryRoute] = useState<RouteMetrics | null>(null);
  const [compareResult, setCompareResult] = useState<CompareResponse | null>(null);
  const [altRoutes, setAltRoutes] = useState<RouteMetrics[]>([]);
  const [lastHistoryId, setLastHistoryId] = useState<number | null>(null);

  // Multi-stop TSP
  const [stops, setStops] = useState<string[]>([]);
  const [returnToStart, setReturnToStart] = useState(false);
  const [multiStopRes, setMultiStopRes] = useState<MultiStopResponse | null>(null);

  // Custom node & road forms
  const [newNodePos, setNewNodePos] = useState<{ lat: number; lng: number } | null>(null);
  const [newNodeName, setNewNodeName] = useState('');
  const [newNodeZone, setNewNodeZone] = useState('Custom');
  const [showAddEdge, setShowAddEdge] = useState(false);
  const [edgeFrom, setEdgeFrom] = useState('');
  const [edgeTo, setEdgeTo] = useState('');
  const [edgeName, setEdgeName] = useState('');
  const [edgeDist, setEdgeDist] = useState('');

  // Selected edge for quick traffic simulation
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);

  useEffect(() => {
    if (graph && graph.nodes.length >= 2) {
      if (!source || !graph.nodes.some((n) => n.id === source)) {
        setSource(graph.nodes.find((n) => n.id === 'vijay_nagar')?.id || graph.nodes[0].id);
      }
      if (!target || !graph.nodes.some((n) => n.id === target)) {
        setTarget(graph.nodes.find((n) => n.id === 'airport')?.id || graph.nodes[1].id);
      }
    }
  }, [graph, source, target]);

  const handleCalculate = async () => {
    if (!graph) return;
    if (mode === 'multistop') {
      if (stops.length < 2) {
        notify('error', 'Select at least 2 stops for multi-stop optimization.');
        return;
      }
      setCalculating(true);
      try {
        const res = await api.multiStop({ stops, objective, returnToStart });
        setMultiStopRes(res);
        setPrimaryRoute(null);
        setCompareResult(null);
        setAltRoutes([]);
        notify('success', `Optimized ${res.orderedStops.length} stops via ${res.method}`);
      } catch (err: any) {
        notify('error', err.message);
      } finally {
        setCalculating(false);
      }
      return;
    }

    if (!source || !target) {
      notify('error', 'Select both source and destination locations.');
      return;
    }
    setCalculating(true);
    setMultiStopRes(null);
    try {
      if (algorithm === 'compare') {
        const [cmp, alts] = await Promise.all([
          api.compare({ source, target, objective }),
          api.alternatives({ source, target, objective, maxRoutes: 3 }).catch(() => null),
        ]);
        setCompareResult(cmp);
        setPrimaryRoute(cmp.astar.found ? cmp.astar : cmp.dijkstra);
        setLastHistoryId(cmp.historyId || null);
        setAltRoutes(alts?.routes ? alts.routes.slice(1) : []);
      } else {
        const fn = algorithm === 'astar' ? api.astar : api.dijkstra;
        const [res, alts] = await Promise.all([
          fn({ source, target, objective }),
          api.alternatives({ source, target, objective, maxRoutes: 3 }).catch(() => null),
        ]);
        setCompareResult(null);
        setPrimaryRoute(res.route);
        setLastHistoryId(res.historyId || null);
        setAltRoutes(alts?.routes ? alts.routes.slice(1) : []);
      }
      notify('success', 'Route computed by C++ engine');
    } catch (err: any) {
      setPrimaryRoute(null);
      setCompareResult(null);
      setAltRoutes([]);
      notify('error', err.message || 'No valid route found');
    } finally {
      setCalculating(false);
    }
  };

  const handleNodeClick = (node: GraphNode) => {
    if (mode === 'multistop') {
      setStops((prev) => (prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]));
      return;
    }
    if (!source || (source && target && node.id !== source)) {
      setSource(node.id);
      setTarget('');
    } else {
      setTarget(node.id);
    }
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (mapClickMode === 'add_node') {
      setNewNodePos({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
    }
  };

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodePos || !newNodeName.trim()) return;
    try {
      const res = await api.addNode({
        name: newNodeName.trim(),
        lat: newNodePos.lat,
        lng: newNodePos.lng,
        zone: newNodeZone.trim() || 'Custom',
      });
      await refreshGraph(res.graph);
      setNewNodeName('');
      setNewNodePos(null);
      setMapClickMode('select');
      notify('success', `Added location "${res.node.name}"`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edgeFrom || !edgeTo) return;
    try {
      const res = await api.addEdge({
        from: edgeFrom,
        to: edgeTo,
        roadName: edgeName.trim() || undefined,
        distanceKm: edgeDist ? Number(edgeDist) : undefined,
      });
      await refreshGraph(res.graph);
      setShowAddEdge(false);
      setEdgeName('');
      setEdgeDist('');
      notify('success', 'New road segment added to SQLite');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleTrafficChange = async (edgeId: string, level: TrafficLevel) => {
    try {
      const res = await api.updateTraffic(edgeId, level);
      setSelectedEdge(res.edge);
      await refreshGraph(res.graph);
      notify('info', `Updated traffic to ${level}. Recalculate to see rerouting.`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSaveRoute = async () => {
    if (!lastHistoryId) return;
    try {
      const label = `${nodeName(source)} → ${nodeName(target)}`;
      await api.saveHistory(lastHistoryId, true, label);
      notify('success', 'Route bookmarked to SQLite history');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleExportJson = () => {
    const payload = multiStopRes || compareResult || primaryRoute;
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `routex-${mode}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !graph) return <LoadingState label="Loading interactive route map..." />;

  const activePath = multiStopRes?.path || primaryRoute?.path || [];
  const activeEdgeIds = multiStopRes?.edgeIds || primaryRoute?.edgeIds || [];

  return (
    <div className="space-y-5">
      {/* Top mode & actions bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-white border border-borderwarm">
          <button
            onClick={() => setMode('single')}
            className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-colors ${
              mode === 'single' ? 'bg-sage-light text-sage-dark' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Point-to-Point
          </button>
          <button
            onClick={() => setMode('multistop')}
            className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-colors ${
              mode === 'multistop' ? 'bg-sage-light text-sage-dark' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Multi-Stop (TSP)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={mapClickMode === 'add_node' ? 'accent' : 'secondary'}
            onClick={() => setMapClickMode((m) => (m === 'add_node' ? 'select' : 'add_node'))}
          >
            <MapPin className="w-3.5 h-3.5" />
            {mapClickMode === 'add_node' ? 'Click Map to Place...' : 'Add Location'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowAddEdge((v) => !v)}>
            <Plus className="w-3.5 h-3.5" /> Add Road
          </Button>
        </div>
      </div>

      {/* Optional Add Node inline form */}
      {newNodePos && (
        <Card className="border-terracotta/40 bg-terracotta-light/30">
          <form onSubmit={handleAddNode} className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Location Name</label>
              <input
                required
                value={newNodeName}
                onChange={(e) => setNewNodeName(e.target.value)}
                placeholder="e.g. Chhappan Dukan"
                className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-sage"
              />
            </div>
            <div className="w-36">
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Zone</label>
              <input
                value={newNodeZone}
                onChange={(e) => setNewNodeZone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-sage"
              />
            </div>
            <div className="text-xs text-ink-secondary tabular-nums pb-2">
              {newNodePos.lat}, {newNodePos.lng}
            </div>
            <Button type="submit" size="sm">Save Location</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setNewNodePos(null)}>Cancel</Button>
          </form>
        </Card>
      )}

      {/* Optional Add Road inline form */}
      {showAddEdge && graph && (
        <Card>
          <form onSubmit={handleAddEdge} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">From</label>
              <select
                required
                value={edgeFrom}
                onChange={(e) => setEdgeFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              >
                <option value="">Select node</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">To</label>
              <select
                required
                value={edgeTo}
                onChange={(e) => setEdgeTo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              >
                <option value="">Select node</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Road Name</label>
              <input
                value={edgeName}
                onChange={(e) => setEdgeName(e.target.value)}
                placeholder="Optional label"
                className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Distance (km)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={edgeDist}
                onChange={(e) => setEdgeDist(e.target.value)}
                placeholder="Auto Haversine"
                className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="flex-1">Add Road</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddEdge(false)}>Close</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Main Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Controls Panel */}
        <div className="xl:col-span-4 space-y-4">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-ink">
                {mode === 'single' ? 'Route Configuration' : 'Multi-Stop Optimizer'}
              </h3>
              <Badge variant="sage">C++ Engine</Badge>
            </div>

            {mode === 'single' ? (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Source Location</label>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-borderwarm bg-ivory text-sm text-ink focus:outline-none focus:border-sage"
                  >
                    <option value="">Select source...</option>
                    {graph?.nodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Destination Location</label>
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-borderwarm bg-ivory text-sm text-ink focus:outline-none focus:border-sage"
                  >
                    <option value="">Select destination...</option>
                    {graph?.nodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Algorithm</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'dijkstra', label: 'Dijkstra' },
                        { id: 'astar', label: 'A* Search' },
                        { id: 'compare', label: 'Compare' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAlgorithm(opt.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-medium border transition-colors ${
                          algorithm === opt.id
                            ? 'bg-sage-dark text-white border-sage-dark'
                            : 'bg-white text-ink-secondary border-borderwarm hover:bg-ivory'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-ink-secondary">
                  Click nodes on the map or toggle below. Uses exact Held-Karp DP for ≤ 10 stops, Nearest Neighbor + 2-opt beyond.
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-ivory border border-borderwarm">
                  {graph?.nodes.map((n) => {
                    const selected = stops.includes(n.id);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() =>
                          setStops((prev) =>
                            prev.includes(n.id) ? prev.filter((id) => id !== n.id) : [...prev, n.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                          selected
                            ? 'bg-sage-dark text-white border-sage-dark'
                            : 'bg-white text-ink-secondary border-borderwarm hover:border-sage'
                        }`}
                      >
                        {n.name}
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={returnToStart}
                    onChange={(e) => setReturnToStart(e.target.checked)}
                    className="rounded accent-sage-dark"
                  />
                  Return to starting location (round trip)
                </label>
              </div>
            )}

            {/* Shared Objective */}
            <div className="mt-4">
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Optimization Objective</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'distance', label: 'Distance' },
                    { id: 'time', label: 'Travel Time' },
                    { id: 'traffic', label: 'Min Traffic' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setObjective(opt.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-medium border transition-colors ${
                      objective === opt.id
                        ? 'bg-terracotta-light text-terracotta-dark border-[#E7C6B9]'
                        : 'bg-white text-ink-secondary border-borderwarm hover:bg-ivory'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <Button onClick={handleCalculate} loading={calculating} className="w-full mt-5" size="lg">
              <Navigation className="w-4 h-4" />
              {mode === 'single' ? 'Calculate Optimal Route' : `Optimize ${stops.length} Stops`}
            </Button>
          </Card>

          {/* Dynamic Traffic Edge Inspector */}
          {selectedEdge && (
            <Card>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-ink">
                    {selectedEdge.roadName || 'Selected Road Segment'}
                  </h4>
                  <p className="text-xs text-ink-secondary">
                    {nodeName(selectedEdge.from)} ↔ {nodeName(selectedEdge.to)}
                  </p>
                </div>
                <Badge variant={selectedEdge.blocked ? 'red' : 'outline'}>
                  {selectedEdge.blocked ? 'Blocked' : selectedEdge.trafficLevel}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['low', 'moderate', 'heavy', 'blocked'] as TrafficLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => handleTrafficChange(selectedEdge.id, lvl)}
                    className={`py-1.5 px-3 rounded-xl text-xs font-medium capitalize border transition-colors ${
                      (lvl === 'blocked' && selectedEdge.blocked) ||
                      (!selectedEdge.blocked && selectedEdge.trafficLevel === lvl)
                        ? lvl === 'blocked'
                          ? 'bg-[#F8EAE9] text-[#A4423C] border-[#EBCAC8]'
                          : 'bg-sage-light text-sage-dark border-[#D4E2D4]'
                        : 'bg-white text-ink-secondary border-borderwarm hover:bg-ivory'
                    }`}
                  >
                    {lvl === 'blocked' ? (
                      <span className="inline-flex items-center gap-1">
                        <Ban className="w-3 h-3" /> Block Road
                      </span>
                    ) : (
                      lvl
                    )}
                  </button>
                ))}
              </div>
              {(primaryRoute || multiStopRes) && (
                <Button size="sm" variant="secondary" className="w-full mt-3" onClick={handleCalculate}>
                  <RefreshCw className="w-3.5 h-3.5" /> Recalculate with Traffic
                </Button>
              )}
            </Card>
          )}

          {/* Results Summary */}
          {primaryRoute && (
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-semibold text-ink">Route Summary</h3>
                <div className="flex items-center gap-1.5">
                  {lastHistoryId && (
                    <button
                      onClick={handleSaveRoute}
                      className="p-1.5 rounded-lg hover:bg-ivory text-ink-secondary hover:text-sage-dark"
                      title="Save to history"
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={handleExportJson}
                    className="p-1.5 rounded-lg hover:bg-ivory text-ink-secondary hover:text-ink"
                    title="Download JSON"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="p-3 rounded-xl bg-sage-light/70">
                  <p className="text-[10px] uppercase tracking-wider text-sage-dark">Distance</p>
                  <p className="text-lg font-display font-semibold text-ink tabular-nums">
                    {formatDistance(primaryRoute.totalDistanceKm)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-terracotta-light/70">
                  <p className="text-[10px] uppercase tracking-wider text-terracotta-dark">Est. Time</p>
                  <p className="text-lg font-display font-semibold text-ink tabular-nums">
                    {primaryRoute.totalTimeMin.toFixed(1)} min
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-ivory border border-borderwarm">
                  <p className="text-[10px] uppercase tracking-wider text-ink-secondary">Nodes Visited</p>
                  <p className="text-sm font-semibold text-ink tabular-nums">{primaryRoute.visitedNodes}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-ivory border border-borderwarm">
                  <p className="text-[10px] uppercase tracking-wider text-ink-secondary">C++ Exec Time</p>
                  <p className="text-sm font-semibold text-ink tabular-nums">
                    {primaryRoute.executionTimeMs.toFixed(3)} ms
                  </p>
                </div>
              </div>

              {/* Path Breadcrumb */}
              <div>
                <p className="text-[11px] font-medium text-ink-secondary mb-2">
                  Complete Path ({primaryRoute.path.length} stops · {primaryRoute.algorithm})
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {primaryRoute.path.map((id, idx) => (
                    <React.Fragment key={`${id}_${idx}`}>
                      <span className="px-2 py-1 rounded-lg bg-ivory border border-borderwarm font-medium text-ink">
                        {nodeName(id)}
                      </span>
                      {idx < primaryRoute.path.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-ink-muted" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Comparison card when in Compare mode */}
              {compareResult && (
                <div className="mt-4 pt-4 border-t border-borderwarm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-sage-dark" /> Dijkstra vs A*
                    </span>
                    <Badge variant={compareResult.optimalCostMatch ? 'sage' : 'red'}>
                      {compareResult.optimalCostMatch ? 'Optimal Match' : 'Mismatch'}
                    </Badge>
                  </div>
                  <table className="w-full text-xs tabular-nums">
                    <thead>
                      <tr className="text-ink-secondary border-b border-borderwarm">
                        <th className="py-1.5 text-left font-medium">Metric</th>
                        <th className="py-1.5 text-right font-medium">Dijkstra</th>
                        <th className="py-1.5 text-right font-medium">A*</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-borderwarm">
                      <tr>
                        <td className="py-1.5 text-ink-secondary">Visited Nodes</td>
                        <td className="py-1.5 text-right font-medium">{compareResult.dijkstra.visitedNodes}</td>
                        <td className="py-1.5 text-right font-semibold text-sage-dark">
                          {compareResult.astar.visitedNodes}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-ink-secondary">Edges Relaxed</td>
                        <td className="py-1.5 text-right">{compareResult.dijkstra.edgesRelaxed}</td>
                        <td className="py-1.5 text-right">{compareResult.astar.edgesRelaxed}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-ink-secondary">Time (ms)</td>
                        <td className="py-1.5 text-right">{compareResult.dijkstra.executionTimeMs.toFixed(3)}</td>
                        <td className="py-1.5 text-right">{compareResult.astar.executionTimeMs.toFixed(3)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* Alternative Routes */}
              {altRoutes.length > 0 && (
                <div className="mt-4 pt-4 border-t border-borderwarm space-y-2">
                  <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-terracotta" /> Alternative Corridors (Yen&apos;s k-shortest)
                  </p>
                  {altRoutes.map((alt, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-terracotta-light/40 border border-[#ECD3C8] text-xs"
                    >
                      <div className="flex items-center justify-between font-medium text-ink">
                        <span>Alternative #{i + 1}</span>
                        <span className="tabular-nums">
                          {formatDistance(alt.totalDistanceKm)} · {alt.totalTimeMin.toFixed(1)} min
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-secondary mt-1 truncate">
                        {alt.path.map(nodeName).join(' → ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Multi-stop Result */}
          {multiStopRes && (
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-semibold text-ink">Multi-Stop Tour</h3>
                <button
                  onClick={handleExportJson}
                  className="p-1.5 rounded-lg hover:bg-ivory text-ink-secondary"
                  title="Download JSON"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
              <Badge variant="sage" className="mb-3">{multiStopRes.method}</Badge>
              <div className="grid grid-cols-2 gap-2.5 mb-3 tabular-nums">
                <div className="p-2.5 rounded-xl bg-sage-light/70">
                  <p className="text-[10px] uppercase text-sage-dark">Total Distance</p>
                  <p className="text-base font-semibold text-ink">{formatDistance(multiStopRes.totalDistanceKm)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-terracotta-light/70">
                  <p className="text-[10px] uppercase text-terracotta-dark">Total Time</p>
                  <p className="text-base font-semibold text-ink">{multiStopRes.totalTimeMin.toFixed(1)} min</p>
                </div>
              </div>
              <p className="text-xs font-medium text-ink mb-1">Optimal Stop Sequence:</p>
              <p className="text-xs text-ink-secondary">{multiStopRes.orderedStops.map(nodeName).join(' → ')}</p>
              <p className="text-[11px] text-ink-muted mt-3 pt-2 border-t border-borderwarm">
                {multiStopRes.limitations}
              </p>
            </Card>
          )}
        </div>

        {/* Interactive Map Column */}
        <div className="xl:col-span-8 space-y-3">
          <Card padding="sm">
            {graph ? (
              <RouteMap
                nodes={graph.nodes}
                edges={graph.edges}
                center={graph.center}
                height="620px"
                primaryPath={activePath}
                primaryEdgeIds={activeEdgeIds}
                alternativePaths={altRoutes.map((r) => r.path)}
                selectedSource={mode === 'single' ? source : stops[0]}
                selectedTarget={mode === 'single' ? target : undefined}
                multiStops={mode === 'multistop' ? stops : []}
                showTrafficColors={settings.showTrafficOverlay !== false}
                onNodeClick={handleNodeClick}
                onMapClick={handleMapClick}
                onEdgeClick={(edge) => setSelectedEdge(edge)}
              />
            ) : (
              <EmptyState
                icon={RouteIcon}
                title="Map Unavailable"
                description="Ensure the RouteX backend is running to load geographic road geometry."
              />
            )}
            <div className="px-2 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sage-dark" /> Source
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-terracotta" /> Destination
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-1 rounded-full bg-sage-dark" /> Primary
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-1 rounded-full bg-terracotta" /> Alternative
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-1 rounded-full bg-roadred" /> Blocked
                </span>
              </div>
              <span>Click any road segment to adjust traffic or block it</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
