import React, { useEffect, useState } from 'react';
import { Database, Cpu, RefreshCw, CheckCircle2, RotateCcw } from 'lucide-react';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type { GraphSummary } from '../types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, health, graph, refreshGraph, refreshAll, notify } = useRouteX();
  const [graphs, setGraphs] = useState<GraphSummary[]>([]);
  const [resetting, setResetting] = useState(false);

  const loadGraphs = async () => {
    try {
      const res = await api.listGraphs();
      setGraphs(res.graphs);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadGraphs();
  }, [graph?.id]);

  const handleActivate = async (id: number) => {
    try {
      const res = await api.activateGraph(id);
      await refreshGraph(res.graph);
      await loadGraphs();
      notify('success', `Switched active dataset to "${res.graph.name}"`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await api.resetGraph();
      await refreshGraph(res.graph);
      await loadGraphs();
      notify('success', 'Restored default Indore illustrative dataset');
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Card className="space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Routing Preferences</h2>
          <p className="text-xs text-ink-secondary">Stored persistently inside SQLite.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Default Algorithm</label>
            <select
              value={settings.defaultAlgorithm || 'astar'}
              onChange={(e) => updateSettings({ defaultAlgorithm: e.target.value as any })}
              className="w-full px-3 py-2.5 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              <option value="dijkstra">Dijkstra</option>
              <option value="astar">A* Search</option>
              <option value="compare">Compare Both</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Default Objective</label>
            <select
              value={settings.defaultObjective || 'distance'}
              onChange={(e) => updateSettings({ defaultObjective: e.target.value as any })}
              className="w-full px-3 py-2.5 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              <option value="distance">Shortest Distance</option>
              <option value="time">Fastest Travel Time</option>
              <option value="traffic">Minimum Traffic Exposure</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Distance Unit</label>
            <select
              value={settings.distanceUnit || 'km'}
              onChange={(e) => updateSettings({ distanceUnit: e.target.value as 'km' | 'mi' })}
              className="w-full px-3 py-2.5 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              <option value="km">Kilometers (km)</option>
              <option value="mi">Miles (mi)</option>
            </select>
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl bg-ivory border border-borderwarm mt-auto">
            <div>
              <p className="text-xs font-medium text-ink">Traffic Color Overlay</p>
              <p className="text-[11px] text-ink-secondary">Highlight moderate/heavy edges on map</p>
            </div>
            <input
              type="checkbox"
              checked={settings.showTrafficOverlay !== false}
              onChange={(e) => updateSettings({ showTrafficOverlay: e.target.checked })}
              className="w-4 h-4 accent-sage-dark"
            />
          </div>
        </div>
      </Card>

      {/* Dataset Switcher */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-ink">Saved Datasets (SQLite)</h3>
            <p className="text-xs text-ink-secondary">Switch between Indore default and imported OSM networks.</p>
          </div>
          <Button size="sm" variant="secondary" onClick={handleReset} loading={resetting}>
            <RotateCcw className="w-3.5 h-3.5" /> Reset Indore Dataset
          </Button>
        </div>

        <div className="space-y-2.5">
          {graphs.map((g) => (
            <div
              key={g.id}
              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                g.is_active ? 'bg-sage-light/50 border-[#D4E2D4]' : 'bg-ivory/50 border-borderwarm'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-ink">{g.name}</p>
                  {g.is_active === 1 && <Badge variant="sage">Active</Badge>}
                  <Badge variant="outline">{g.source}</Badge>
                </div>
                <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                  {g.node_count} nodes · {g.edge_count} roads
                </p>
              </div>
              {g.is_active !== 1 && (
                <Button size="sm" variant="secondary" onClick={() => handleActivate(g.id)}>
                  Activate
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Diagnostics */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-ink">Engine &amp; Database Diagnostics</h3>
          <Button size="sm" variant="ghost" onClick={refreshAll}>
            <RefreshCw className="w-3.5 h-3.5" /> Re-check
          </Button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-ivory border border-borderwarm space-y-2">
            <div className="flex items-center gap-2 font-semibold text-ink">
              <Cpu className="w-4 h-4 text-sage-dark" /> C++ Optimization Engine
            </div>
            <p className="flex items-center gap-1.5 text-ink-secondary">
              <CheckCircle2 className={`w-3.5 h-3.5 ${health?.engine?.available ? 'text-sage' : 'text-roadred'}`} />
              Status: {health?.engine?.available ? 'Online & Verified' : 'Unavailable'}
            </p>
            <p className="text-ink-secondary">Compiler: {health?.engine?.compiler || 'N/A'}</p>
            <p className="text-ink-secondary break-all">Binary: {health?.engine?.binaryPath || 'N/A'}</p>
          </div>
          <div className="p-4 rounded-2xl bg-ivory border border-borderwarm space-y-2">
            <div className="flex items-center gap-2 font-semibold text-ink">
              <Database className="w-4 h-4 text-sage-dark" /> Persistent Storage
            </div>
            <p className="text-ink-secondary">Engine: {health?.database?.engine || 'SQLite (node:sqlite)'}</p>
            <p className="text-ink-secondary break-all">File: {health?.database?.path || 'N/A'}</p>
          </div>
        </div>
      </Card>
    </div>
  );
};
