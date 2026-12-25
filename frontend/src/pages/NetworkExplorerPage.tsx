import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Ban,
  CheckCircle2,
  Upload,
  Search,
  Network,
  Compass,
} from 'lucide-react';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type { GraphEdge, TrafficLevel } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { LoadingState } from '../components/ui/States';

const SAMPLE_OSM_JSON = `{
  "name": "Indore Rajwada Micro-Corridor (OSM Sample)",
  "elements": [
    { "type": "node", "id": 1001, "lat": 22.7186, "lon": 75.8555, "tags": { "name": "Rajwada Gate" } },
    { "type": "node", "id": 1002, "lat": 22.7204, "lon": 75.8628, "tags": { "name": "Krishnapura Chhatri" } },
    { "type": "node", "id": 1003, "lat": 22.7182, "lon": 75.8725, "tags": { "name": "Regal Square" } },
    { "type": "node", "id": 1004, "lat": 22.7244, "lon": 75.8839, "tags": { "name": "Palasia Square" } },
    { "type": "node", "id": 1005, "lat": 22.7128, "lon": 75.8615, "tags": { "name": "Subhash Chowk" } },
    { "type": "way", "id": 5001, "nodes": [1001, 1002, 1003, 1004], "tags": { "highway": "primary", "name": "MG Road" } },
    { "type": "way", "id": 5002, "nodes": [1001, 1005, 1003], "tags": { "highway": "secondary", "name": "Jawahar Marg Bypass" } }
  ]
}`;

export const NetworkExplorerPage: React.FC = () => {
  const { graph, stats, loading, searchQuery, notify, refreshGraph, nodeName } = useRouteX();

  const [tab, setTab] = useState<'roads' | 'nodes' | 'adjacency' | 'osm'>('roads');
  const [localSearch, setLocalSearch] = useState('');
  const [selectedStart, setSelectedStart] = useState('');
  const [traversalResult, setTraversalResult] = useState<{ algorithm: string; order: string[]; executionTimeMs: number } | null>(null);

  // Add node form
  const [nodeNameInput, setNodeNameInput] = useState('');
  const [nodeLat, setNodeLat] = useState('22.7250');
  const [nodeLng, setNodeLng] = useState('75.8700');
  const [nodeZone, setNodeZone] = useState('Central');

  // Add edge form
  const [edgeFrom, setEdgeFrom] = useState('');
  const [edgeTo, setEdgeTo] = useState('');
  const [edgeRoadName, setEdgeRoadName] = useState('');
  const [edgeDist, setEdgeDist] = useState('');

  // OSM Import
  const [osmText, setOsmText] = useState(SAMPLE_OSM_JSON);
  const [importing, setImporting] = useState(false);

  // Weight edit inline
  const [editingEdge, setEditingEdge] = useState<GraphEdge | null>(null);
  const [editDist, setEditDist] = useState('');
  const [editTime, setEditTime] = useState('');

  const filterTerm = (localSearch || searchQuery).trim().toLowerCase();

  const filteredNodes = useMemo(() => {
    if (!graph) return [];
    if (!filterTerm) return graph.nodes;
    return graph.nodes.filter(
      (n) =>
        n.name.toLowerCase().includes(filterTerm) ||
        n.id.toLowerCase().includes(filterTerm) ||
        n.zone.toLowerCase().includes(filterTerm)
    );
  }, [graph, filterTerm]);

  const filteredEdges = useMemo(() => {
    if (!graph) return [];
    if (!filterTerm) return graph.edges;
    return graph.edges.filter(
      (e) =>
        e.roadName.toLowerCase().includes(filterTerm) ||
        nodeName(e.from).toLowerCase().includes(filterTerm) ||
        nodeName(e.to).toLowerCase().includes(filterTerm)
    );
  }, [graph, filterTerm, nodeName]);

  const adjacency = useMemo(() => {
    const map = new Map<string, { to: string; edge: GraphEdge }[]>();
    if (!graph) return map;
    for (const n of graph.nodes) map.set(n.id, []);
    for (const e of graph.edges) {
      map.get(e.from)?.push({ to: e.to, edge: e });
      if (e.bidirectional) {
        map.get(e.to)?.push({ to: e.from, edge: e });
      }
    }
    return map;
  }, [graph]);

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.addNode({
        name: nodeNameInput.trim(),
        lat: Number(nodeLat),
        lng: Number(nodeLng),
        zone: nodeZone.trim(),
      });
      await refreshGraph(res.graph);
      setNodeNameInput('');
      notify('success', `Location "${res.node.name}" added`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteNode = async (id: string) => {
    try {
      const res = await api.removeNode(id);
      await refreshGraph(res.graph);
      notify('info', `Removed location ${id}`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.addEdge({
        from: edgeFrom,
        to: edgeTo,
        roadName: edgeRoadName.trim() || undefined,
        distanceKm: edgeDist ? Number(edgeDist) : undefined,
      });
      await refreshGraph(res.graph);
      setEdgeRoadName('');
      setEdgeDist('');
      notify('success', 'Road segment created');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteEdge = async (id: string) => {
    try {
      const res = await api.removeEdge(id);
      await refreshGraph(res.graph);
      notify('info', 'Road segment removed');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleTraffic = async (edgeId: string, level: TrafficLevel) => {
    try {
      const res = await api.updateTraffic(edgeId, level);
      await refreshGraph(res.graph);
      notify('success', `Traffic updated to ${level}`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSaveWeight = async () => {
    if (!editingEdge) return;
    try {
      const res = await api.updateEdge(editingEdge.id, {
        distanceKm: Number(editDist),
        baseTimeMin: Number(editTime),
      });
      await refreshGraph(res.graph);
      setEditingEdge(null);
      notify('success', 'Edge weights updated in SQLite');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleTraversal = async (algo: 'bfs' | 'dfs') => {
    const startId = selectedStart || graph?.nodes[0]?.id;
    if (!startId) return;
    try {
      const res = await api.runTraversal(algo, startId, false);
      setTraversalResult(res);
      notify('success', `${algo.toUpperCase()} executed in C++ (${res.order.length} reachable nodes)`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleImportOsm = async () => {
    setImporting(true);
    try {
      const parsed = JSON.parse(osmText);
      const res = await api.importOsm({ data: parsed });
      await refreshGraph(res.graph);
      notify('success', `Imported OSM road graph (${res.graph.nodes.length} nodes, ${res.graph.edges.length} edges)`);
    } catch (err: any) {
      notify('error', err.message || 'Invalid OSM/GeoJSON payload');
    } finally {
      setImporting(false);
    }
  };

  if (loading && !graph) return <LoadingState label="Loading graph explorer..." />;

  return (
    <div className="space-y-5">
      {/* Header Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-white border border-borderwarm">
          {(
            [
              { id: 'roads', label: `Roads & Traffic (${graph?.edges.length ?? 0})` },
              { id: 'nodes', label: `Locations (${graph?.nodes.length ?? 0})` },
              { id: 'adjacency', label: 'Adjacency & Traversal' },
              { id: 'osm', label: 'OSM Import' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-sage-light text-sage-dark' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 bg-white border border-borderwarm rounded-xl px-3 py-1.5 w-60">
          <Search className="w-3.5 h-3.5 text-ink-muted" />
          <input
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter nodes or roads..."
            className="bg-transparent text-xs focus:outline-none w-full"
          />
        </div>
      </div>

      {/* Roads & Traffic Simulator Tab */}
      {tab === 'roads' && graph && (
        <div className="space-y-4">
          <Card>
            <h3 className="font-display text-sm font-semibold text-ink mb-3">Add New Road Segment</h3>
            <form onSubmit={handleAddEdge} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <select
                required
                value={edgeFrom}
                onChange={(e) => setEdgeFrom(e.target.value)}
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              >
                <option value="">From location...</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
              <select
                required
                value={edgeTo}
                onChange={(e) => setEdgeTo(e.target.value)}
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              >
                <option value="">To location...</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
              <input
                value={edgeRoadName}
                onChange={(e) => setEdgeRoadName(e.target.value)}
                placeholder="Road name (optional)"
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              />
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={edgeDist}
                onChange={(e) => setEdgeDist(e.target.value)}
                placeholder="Distance km (auto)"
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              />
              <Button type="submit" size="sm">
                <Plus className="w-3.5 h-3.5" /> Add Road
              </Button>
            </form>
          </Card>

          <Card padding="none">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-ink-secondary bg-ivory/60 border-b border-borderwarm">
                    <th className="py-3 px-4 text-left font-medium">Road Name</th>
                    <th className="py-3 px-4 text-left font-medium">Corridor</th>
                    <th className="py-3 px-3 text-right font-medium">Dist (km)</th>
                    <th className="py-3 px-3 text-right font-medium">Base / Eff. Time</th>
                    <th className="py-3 px-4 text-left font-medium">Simulated Traffic Level</th>
                    <th className="py-3 px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderwarm">
                  {filteredEdges.map((edge) => (
                    <tr key={edge.id} className="hover:bg-ivory/40">
                      <td className="py-2.5 px-4 font-medium text-ink">
                        {edge.roadName || edge.id}
                      </td>
                      <td className="py-2.5 px-4 text-ink-secondary">
                        {nodeName(edge.from)} ↔ {nodeName(edge.to)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{edge.distanceKm.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {edge.baseTimeMin.toFixed(1)} /{' '}
                        <strong className="text-ink">
                          {(edge.baseTimeMin * edge.trafficFactor).toFixed(1)} min
                        </strong>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="inline-flex gap-1">
                          {(['low', 'moderate', 'heavy', 'blocked'] as TrafficLevel[]).map((lvl) => {
                            const active =
                              (lvl === 'blocked' && edge.blocked) ||
                              (!edge.blocked && edge.trafficLevel === lvl);
                            return (
                              <button
                                key={lvl}
                                onClick={() => handleTraffic(edge.id, lvl)}
                                className={`px-2 py-0.5 rounded-lg capitalize text-[11px] font-medium border transition-colors ${
                                  active
                                    ? lvl === 'blocked'
                                      ? 'bg-[#F8EAE9] text-[#A4423C] border-[#EBCAC8]'
                                      : lvl === 'heavy'
                                      ? 'bg-terracotta-light text-terracotta-dark border-[#ECD3C8]'
                                      : lvl === 'moderate'
                                      ? 'bg-[#FBF3E4] text-[#9A6E29] border-[#EFE0C3]'
                                      : 'bg-sage-light text-sage-dark border-[#D4E2D4]'
                                    : 'bg-white text-ink-muted border-borderwarm hover:text-ink'
                                }`}
                              >
                                {lvl}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => {
                            setEditingEdge(edge);
                            setEditDist(String(edge.distanceKm));
                            setEditTime(String(edge.baseTimeMin));
                          }}
                          className="text-[11px] font-medium text-sage-dark hover:underline px-2 py-1"
                        >
                          Edit Weight
                        </button>
                        <button
                          onClick={() => handleDeleteEdge(edge.id)}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-roadred hover:bg-[#F8EAE9]"
                          title="Delete road"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {editingEdge && (
            <Card className="border-sage">
              <div className="flex flex-wrap items-end gap-3">
                <div className="text-xs font-semibold text-ink mr-2">
                  Editing: {editingEdge.roadName || editingEdge.id}
                </div>
                <div>
                  <label className="block text-[10px] text-ink-secondary mb-1">Distance (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.05"
                    value={editDist}
                    onChange={(e) => setEditDist(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-borderwarm bg-ivory text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-ink-secondary mb-1">Base Time (min)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.1"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-borderwarm bg-ivory text-xs tabular-nums"
                  />
                </div>
                <Button size="sm" onClick={handleSaveWeight}>Save Weights</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditingEdge(null)}>Cancel</Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Locations Tab */}
      {tab === 'nodes' && graph && (
        <div className="space-y-4">
          <Card>
            <h3 className="font-display text-sm font-semibold text-ink mb-3">Add New Location Vertex</h3>
            <form onSubmit={handleAddNode} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <input
                required
                value={nodeNameInput}
                onChange={(e) => setNodeNameInput(e.target.value)}
                placeholder="Location name"
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              />
              <input
                required
                type="number"
                step="0.0001"
                value={nodeLat}
                onChange={(e) => setNodeLat(e.target.value)}
                placeholder="Latitude"
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs tabular-nums"
              />
              <input
                required
                type="number"
                step="0.0001"
                value={nodeLng}
                onChange={(e) => setNodeLng(e.target.value)}
                placeholder="Longitude"
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs tabular-nums"
              />
              <input
                value={nodeZone}
                onChange={(e) => setNodeZone(e.target.value)}
                placeholder="Zone"
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              />
              <Button type="submit" size="sm">
                <Plus className="w-3.5 h-3.5" /> Add Location
              </Button>
            </form>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredNodes.map((n) => (
              <Card key={n.id} padding="sm" className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-ink">{n.name}</p>
                  <p className="text-[11px] text-ink-secondary tabular-nums mt-0.5">
                    {n.lat.toFixed(4)}, {n.lng.toFixed(4)}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2">
                    <Badge variant="outline">{n.zone || 'City'}</Badge>
                    <Badge variant="sage">{adjacency.get(n.id)?.length || 0} roads</Badge>
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteNode(n.id)}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-roadred hover:bg-[#F8EAE9]"
                  title="Remove location"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Adjacency & Traversal Tab */}
      {tab === 'adjacency' && graph && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-ink">
                  C++ Graph Traversal (BFS / DFS)
                </h3>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedStart || graph.nodes[0]?.id || ''}
                    onChange={(e) => setSelectedStart(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-borderwarm bg-ivory text-xs"
                  >
                    {graph.nodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                  <Button size="sm" onClick={() => handleTraversal('bfs')}>Run BFS</Button>
                  <Button size="sm" variant="secondary" onClick={() => handleTraversal('dfs')}>Run DFS</Button>
                </div>
              </div>
              {traversalResult ? (
                <div className="space-y-2">
                  <p className="text-xs text-ink-secondary tabular-nums">
                    <strong className="uppercase text-sage-dark">{traversalResult.algorithm}</strong> visited{' '}
                    {traversalResult.order.length} nodes in {traversalResult.executionTimeMs.toFixed(4)} ms:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {traversalResult.order.map((id, i) => (
                      <span
                        key={`${id}_${i}`}
                        className="px-2.5 py-1 rounded-lg bg-sage-light/70 border border-[#D4E2D4] text-xs font-medium text-ink"
                      >
                        <span className="text-sage-dark mr-1">{i + 1}.</span>
                        {nodeName(id)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-secondary">
                  Select a starting vertex and execute Breadth-First Search or Depth-First Search directly inside the C++ engine.
                </p>
              )}
            </Card>

            <Card>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display text-base font-semibold text-ink">Connected Components</h3>
                <Network className="w-4 h-4 text-sage-dark" />
              </div>
              <div className="flex items-center gap-2 mb-3">
                {stats?.isConnected ? (
                  <Badge variant="sage">
                    <CheckCircle2 className="w-3 h-3" /> Fully Connected (1)
                  </Badge>
                ) : (
                  <Badge variant="red">
                    <Ban className="w-3 h-3" /> {stats?.connectedComponents ?? 0} Components
                  </Badge>
                )}
              </div>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {(stats?.components || []).map((comp, idx) => (
                  <div key={idx} className="p-2 rounded-xl bg-ivory border border-borderwarm text-[11px]">
                    <span className="font-semibold text-ink">Component #{idx + 1}:</span>{' '}
                    <span className="text-ink-secondary">{comp.map(nodeName).join(', ')}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card>
            <h3 className="font-display text-base font-semibold text-ink mb-3">Adjacency List</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {graph.nodes.map((node) => {
                const nbrs = adjacency.get(node.id) || [];
                return (
                  <div key={node.id} className="p-3 rounded-xl bg-ivory border border-borderwarm">
                    <p className="text-xs font-semibold text-ink mb-1.5 flex items-center justify-between">
                      <span>{node.name}</span>
                      <span className="text-[10px] font-normal text-ink-secondary">{nbrs.length} edges</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {nbrs.map(({ to, edge }) => (
                        <span
                          key={`${node.id}_${edge.id}`}
                          className={`px-2 py-0.5 rounded-md text-[11px] border tabular-nums ${
                            edge.blocked
                              ? 'bg-[#F8EAE9] text-[#A4423C] border-[#EBCAC8] line-through'
                              : 'bg-white text-ink border-borderwarm'
                          }`}
                        >
                          {nodeName(to)} ({edge.distanceKm.toFixed(1)}km)
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* OSM Import Pipeline Tab */}
      {tab === 'osm' && (
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-ink inline-flex items-center gap-2">
                <Compass className="w-4 h-4 text-sage-dark" /> OpenStreetMap &amp; GeoJSON Import Pipeline
              </h3>
              <p className="text-xs text-ink-secondary mt-1 max-w-2xl">
                Paste OpenStreetMap Overpass JSON (<code className="bg-ivory px-1 rounded">{`{ elements: [...] }`}</code>) or a GeoJSON <code className="bg-ivory px-1 rounded">FeatureCollection</code> of <code className="bg-ivory px-1 rounded">LineString</code> roads. RouteX converts intersections into graph vertices, preserves geographic coordinates, and computes Haversine edge weights. Traffic remains explicitly labeled as simulated.
              </p>
            </div>
            <Badge variant="sage">Real Geometry</Badge>
          </div>
          <textarea
            value={osmText}
            onChange={(e) => setOsmText(e.target.value)}
            rows={12}
            className="w-full p-3.5 rounded-2xl border border-borderwarm bg-ivory font-mono text-xs text-ink focus:outline-none focus:border-sage"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-ink-secondary">
              You can switch back to the Indore illustrative network anytime from Settings.
            </p>
            <Button onClick={handleImportOsm} loading={importing}>
              <Upload className="w-4 h-4" /> Import Road Graph
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};
