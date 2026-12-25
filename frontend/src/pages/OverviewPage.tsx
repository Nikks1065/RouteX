import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  GitFork,
  Route,
  Gauge,
  Cpu,
  ArrowUpRight,
  Network,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type { BenchmarkRun, RouteHistoryItem } from '../types';
import { StatCard } from '../components/ui/StatCard';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState, LoadingState } from '../components/ui/States';
import { RouteMap } from '../components/map/RouteMap';

export const OverviewPage: React.FC = () => {
  const { graph, stats, health, loading, nodeName, formatDistance } = useRouteX();
  const [history, setHistory] = useState<RouteHistoryItem[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkRun[]>([]);
  const [latestPath, setLatestPath] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.getHistory(false, 6), api.getBenchmarks(1)]).then(([hRes, bRes]) => {
      if (!active) return;
      if (hRes.status === 'fulfilled') {
        setHistory(hRes.value.history);
        if (hRes.value.history.length > 0) {
          setLatestPath(hRes.value.history[0].path);
        }
      }
      if (bRes.status === 'fulfilled') {
        setBenchmarks(bRes.value.benchmarks);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading && !graph) {
    return <LoadingState label="Initializing RouteX Workspace..." />;
  }

  const trafficBreakdown = stats
    ? [
        { name: 'Low', count: stats.lowTrafficRoads, color: '#718C70' },
        { name: 'Moderate', count: stats.moderateTrafficRoads, color: '#C99B58' },
        { name: 'Heavy', count: stats.heavyTrafficRoads, color: '#D98263' },
        { name: 'Blocked', count: stats.blockedRoads, color: '#C85A53' },
      ]
    : [];

  const latestBench = benchmarks[0]?.results || [];
  const engineOnline = Boolean(health?.engine?.available);

  return (
    <div className="space-y-6">
      {/* Subtle hero intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={graph?.source === 'osm_import' ? 'sage' : 'terracotta'}>
              {graph?.source === 'osm_import' ? 'OSM Road Geometry' : 'Illustrative Dataset'}
            </Badge>
            <span className="text-xs text-ink-secondary">
              {graph?.city || 'Indore'} · Simulated Traffic (Non-live)
            </span>
          </div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Urban Mobility Control Center
          </h2>
          <p className="text-sm text-ink-secondary mt-0.5">
            Real-time graph analytics backed by the compiled C++ pathfinding engine and SQLite persistence.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Link to="/visualizer">
            <Button variant="secondary" size="md">Open Visualizer</Button>
          </Link>
          <Link to="/planner">
            <Button variant="primary" size="md">
              Plan Route
              <ArrowUpRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Total Locations"
          value={stats?.nodeCount ?? graph?.nodes.length ?? 0}
          hint={`${stats?.city || 'Indore'} intersections`}
          icon={MapPin}
          tone="sage"
        />
        <StatCard
          label="Total Roads"
          value={stats?.edgeCount ?? graph?.edges.length ?? 0}
          hint={`${stats ? stats.totalRoadLengthKm.toFixed(1) : '0.0'} km network`}
          icon={GitFork}
          tone="forest"
        />
        <StatCard
          label="Calculated Routes"
          value={stats?.activeRoutesCalculated ?? history.length}
          hint={`${stats?.savedRoutesCount ?? 0} saved in SQLite`}
          icon={Route}
          tone="sage"
        />
        <StatCard
          label="Avg Distance"
          value={stats && stats.activeRoutesCalculated > 0 ? formatDistance(stats.avgRouteDistanceKm) : '—'}
          hint="Across calculated routes"
          icon={Gauge}
          tone="terracotta"
        />
        <StatCard
          label="Engine Status"
          value={engineOnline ? 'Online' : 'Offline'}
          hint={engineOnline ? `${health?.engine?.compiler || 'C++'} native binary` : 'Check server'}
          icon={Cpu}
          tone={engineOnline ? 'sage' : 'terracotta'}
        />
      </div>

      {/* Main grid: Mini-map + Traffic & Connectivity */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="xl:col-span-2" padding="sm">
          <div className="px-2 pt-1 pb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">
                Network Snapshot
              </h3>
              <p className="text-xs text-ink-secondary">
                {graph?.name || 'Indore Corridor'} — click any road segment in Route Planner to simulate traffic.
              </p>
            </div>
            <Link
              to="/planner"
              className="text-xs font-medium text-sage-dark hover:text-sage inline-flex items-center gap-1"
            >
              Full Map <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {graph ? (
            <RouteMap
              nodes={graph.nodes}
              edges={graph.edges}
              center={graph.center}
              height="360px"
              primaryPath={latestPath}
              showLabels={graph.nodes.length <= 20}
            />
          ) : (
            <EmptyState
              title="No active graph"
              description="Connect the backend server to inspect the urban road network."
            />
          )}
          <div className="px-2 pt-3 flex flex-wrap items-center gap-4 text-[11px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1 rounded-full bg-sage-dark" /> Latest Route
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1 rounded-full bg-[#9DA69C]" /> Low Traffic
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1 rounded-full bg-[#C99B58]" /> Moderate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1 rounded-full bg-terracotta" /> Heavy
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1 rounded-full bg-roadred" /> Blocked
            </span>
          </div>
        </Card>

        {/* Traffic simulation + Connectivity */}
        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-ink">Traffic Summary</h3>
                <p className="text-xs text-ink-secondary">Simulated road segment profiles</p>
              </div>
              <Badge variant="outline">
                <AlertTriangle className="w-3 h-3 text-terracotta" /> Simulated
              </Badge>
            </div>
            <div className="h-[170px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trafficBreakdown} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E8DF" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#fff',
                      border: '1px solid #E7E8DF',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={36}>
                    {trafficBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-semibold text-ink">Connectivity</h3>
              <Network className="w-4 h-4 text-sage-dark" />
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-borderwarm">
                <span className="text-ink-secondary">Graph Status</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  {stats?.isConnected ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-sage" /> Connected
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-roadred" /> Partitioned
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-borderwarm">
                <span className="text-ink-secondary">Connected Components</span>
                <span className="font-semibold tabular-nums">{stats?.connectedComponents ?? 1}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-borderwarm">
                <span className="text-ink-secondary">Average Degree</span>
                <span className="font-semibold tabular-nums">
                  {stats ? stats.averageDegree.toFixed(2) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-ink-secondary">Graph Memory (est.)</span>
                <span className="font-semibold tabular-nums">
                  {stats ? `${(stats.estimatedMemoryBytes / 1024).toFixed(1)} KB` : '—'}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Bottom row: Recent routes + Algorithm performance snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">Recent Calculations</h3>
              <p className="text-xs text-ink-secondary">Persisted in SQLite across restarts</p>
            </div>
            <Link to="/history" className="text-xs font-medium text-sage-dark hover:underline">
              View all
            </Link>
          </div>
          {history.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No routes calculated yet"
              description="Run your first Dijkstra or A* path calculation in the Route Planner to populate real history."
              action={
                <Link to="/planner">
                  <Button size="sm">Open Route Planner</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-borderwarm">
              {history.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">
                      {nodeName(item.source)} <span className="text-ink-muted">→</span> {nodeName(item.target)}
                    </p>
                    <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                      {formatDistance(item.totalDistanceKm)} · {item.totalTimeMin.toFixed(1)} min ·{' '}
                      {item.visitedNodes} nodes explored
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={item.algorithm === 'astar' ? 'sage' : 'outline'}>
                      {item.algorithm === 'astar' ? 'A*' : item.algorithm}
                    </Badge>
                    <span className="text-[11px] text-ink-secondary tabular-nums">
                      {item.executionTimeMs.toFixed(3)} ms
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">
                Algorithm Performance Snapshot
              </h3>
              <p className="text-xs text-ink-secondary">
                Actual nodes explored from latest C++ benchmark run
              </p>
            </div>
            <Link to="/performance" className="text-xs font-medium text-sage-dark hover:underline">
              Performance Lab
            </Link>
          </div>
          {latestBench.length === 0 ? (
            <EmptyState
              icon={Cpu}
              title="No benchmark data recorded"
              description="Visit Performance Lab to run real C++ scaling benchmarks comparing Dijkstra and A*."
              action={
                <Link to="/performance">
                  <Button size="sm" variant="secondary">Run Benchmark</Button>
                </Link>
              }
            />
          ) : (
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={latestBench.map((pt) => ({
                    size: `${pt.nodes}N`,
                    Dijkstra: pt.dijkstra.visitedNodes,
                    'A*': pt.astar.visitedNodes,
                  }))}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E8DF" vertical={false} />
                  <XAxis dataKey="size" tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#fff',
                      border: '1px solid #E7E8DF',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Dijkstra" fill="#D98263" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="A*" fill="#425B49" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
