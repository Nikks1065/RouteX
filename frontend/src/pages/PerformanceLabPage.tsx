import React, { useEffect, useState } from 'react';
import { Play, Cpu, CheckCircle2, Clock, Database } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type { BenchmarkRun, OptimizationObjective } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/States';

const PRESET_SCALES: Record<string, number[]> = {
  small: [4, 6, 8, 10],
  medium: [5, 8, 12, 16, 20],
  large: [6, 10, 15, 20, 26, 30],
};

export const PerformanceLabPage: React.FC = () => {
  const { notify } = useRouteX();
  const [scalePreset, setScalePreset] = useState<'small' | 'medium' | 'large'>('medium');
  const [objective, setObjective] = useState<OptimizationObjective>('distance');
  const [iterations, setIterations] = useState(6);
  const [running, setRunning] = useState(false);

  const [currentRun, setCurrentRun] = useState<BenchmarkRun | null>(null);
  const [history, setHistory] = useState<BenchmarkRun[]>([]);

  const loadHistory = async () => {
    try {
      const res = await api.getBenchmarks(15);
      setHistory(res.benchmarks);
      if (res.benchmarks.length > 0 && !currentRun) {
        setCurrentRun(res.benchmarks[0]);
      }
    } catch {
      // handled silently
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await api.runBenchmark({
        mode: 'scaling',
        objective,
        iterations,
        gridSizes: PRESET_SCALES[scalePreset],
      });
      setCurrentRun(res as BenchmarkRun);
      await loadHistory();
      notify('success', 'Real C++ benchmark completed & saved to SQLite');
    } catch (err: any) {
      notify('error', err.message || 'Benchmark failed');
    } finally {
      setRunning(false);
    }
  };

  const chartData = (currentRun?.results || []).map((r) => ({
    label: `${r.nodes}N / ${r.edges}E`,
    nodes: r.nodes,
    edges: r.edges,
    dijkstraMs: Number(r.dijkstra.executionTimeMs.toFixed(4)),
    astarMs: Number(r.astar.executionTimeMs.toFixed(4)),
    dijkstraVisited: r.dijkstra.visitedNodes,
    astarVisited: r.astar.visitedNodes,
    dijkstraMemKb: Number((r.dijkstra.estimatedMemoryBytes / 1024).toFixed(1)),
    astarMemKb: Number((r.astar.estimatedMemoryBytes / 1024).toFixed(1)),
    costMatch: r.optimalCostMatch,
    cost: r.dijkstra.totalCost,
  }));

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              C++ Benchmark Suite — Dijkstra vs A*
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Measured using <code className="bg-ivory px-1.5 py-0.5 rounded">std::chrono::high_resolution_clock</code> on deterministic weighted grid graphs. Zero fabricated metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Graph Sizes</label>
              <select
                value={scalePreset}
                onChange={(e) => setScalePreset(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              >
                <option value="small">Small (16–100 nodes)</option>
                <option value="medium">Medium (25–400 nodes)</option>
                <option value="large">Large (36–900 nodes)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Objective</label>
              <select
                value={objective}
                onChange={(e) => setObjective(e.target.value as OptimizationObjective)}
                className="px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs"
              >
                <option value="distance">Shortest Distance</option>
                <option value="time">Travel Time</option>
                <option value="traffic">Min Traffic</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-secondary mb-1">Iterations</label>
              <input
                type="number"
                min={1}
                max={20}
                value={iterations}
                onChange={(e) => setIterations(Math.max(1, Math.min(20, Number(e.target.value))))}
                className="w-20 px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-xs tabular-nums"
              />
            </div>
            <Button onClick={handleRun} loading={running}>
              <Play className="w-4 h-4" /> Run Benchmark
            </Button>
          </div>
        </div>
      </Card>

      {!currentRun || chartData.length === 0 ? (
        <Card>
          <EmptyState
            icon={Cpu}
            title="Run Your First Real C++ Benchmark"
            description="Benchmark Dijkstra and A* across increasing graph sizes to observe execution time, explored nodes, optimal cost agreement, and memory usage."
            action={<Button onClick={handleRun} loading={running}>Execute Scaling Benchmark</Button>}
          />
        </Card>
      ) : (
        <>
          {/* Hardware & Metadata Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <Card padding="sm" className="flex items-center gap-3">
              <Cpu className="w-4 h-4 text-sage-dark shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase text-ink-muted">Host CPU</p>
                <p className="font-medium text-ink truncate" title={currentRun.hardwareInfo.cpuModel}>
                  {currentRun.hardwareInfo.cpuModel}
                </p>
              </div>
            </Card>
            <Card padding="sm" className="flex items-center gap-3">
              <Database className="w-4 h-4 text-sage-dark shrink-0" />
              <div>
                <p className="text-[10px] uppercase text-ink-muted">Peak Process RSS</p>
                <p className="font-medium text-ink tabular-nums">
                  {currentRun.peakRssBytes > 0
                    ? `${(currentRun.peakRssBytes / (1024 * 1024)).toFixed(2)} MB`
                    : 'N/A'}
                </p>
              </div>
            </Card>
            <Card padding="sm" className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-terracotta shrink-0" />
              <div>
                <p className="text-[10px] uppercase text-ink-muted">Averaging</p>
                <p className="font-medium text-ink tabular-nums">
                  {currentRun.iterations} runs / size · {currentRun.objective}
                </p>
              </div>
            </Card>
            <Card padding="sm" className="flex items-center gap-3">
              <CheckCircle2 className="w-4 h-4 text-sage shrink-0" />
              <div>
                <p className="text-[10px] uppercase text-ink-muted">Admissibility Check</p>
                <p className="font-medium text-sage-dark">
                  {chartData.every((d) => d.costMatch) ? '100% Optimal Match' : 'Mismatch Detected'}
                </p>
              </div>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <h3 className="font-display text-base font-semibold text-ink mb-1">
                Nodes Explored Comparison
              </h3>
              <p className="text-xs text-ink-secondary mb-4">
                Lower is better — A* uses an admissible Haversine heuristic to focus search.
              </p>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E8DF" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#fff', border: '1px solid #E7E8DF', borderRadius: '12px', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar name="Dijkstra Visited" dataKey="dijkstraVisited" fill="#D98263" radius={[6, 6, 0, 0]} />
                    <Bar name="A* Visited" dataKey="astarVisited" fill="#425B49" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h3 className="font-display text-base font-semibold text-ink mb-1">
                Execution Time Scaling (ms)
              </h3>
              <p className="text-xs text-ink-secondary mb-4">
                Mean C++ high-resolution runtime across {currentRun.iterations} iterations per graph size.
              </p>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E8DF" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#858C83' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#fff', border: '1px solid #E7E8DF', borderRadius: '12px', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      name="Dijkstra (ms)"
                      dataKey="dijkstraMs"
                      stroke="#D98263"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#D98263' }}
                    />
                    <Line
                      type="monotone"
                      name="A* (ms)"
                      dataKey="astarMs"
                      stroke="#425B49"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#425B49' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Comparison Table */}
          <Card>
            <h3 className="font-display text-base font-semibold text-ink mb-3">Detailed Measurements</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="text-ink-secondary border-b border-borderwarm">
                    <th className="py-2.5 text-left font-medium">Graph Size</th>
                    <th className="py-2.5 text-right font-medium">Path Cost</th>
                    <th className="py-2.5 text-right font-medium">Dijkstra Nodes</th>
                    <th className="py-2.5 text-right font-medium">A* Nodes</th>
                    <th className="py-2.5 text-right font-medium">Node Reduction</th>
                    <th className="py-2.5 text-right font-medium">Dijkstra (ms)</th>
                    <th className="py-2.5 text-right font-medium">A* (ms)</th>
                    <th className="py-2.5 text-right font-medium">Est. Mem (KB)</th>
                    <th className="py-2.5 text-center font-medium">Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderwarm">
                  {chartData.map((row) => {
                    const reduction =
                      row.dijkstraVisited > 0
                        ? ((row.dijkstraVisited - row.astarVisited) / row.dijkstraVisited) * 100
                        : 0;
                    return (
                      <tr key={row.label} className="hover:bg-ivory/60">
                        <td className="py-2.5 font-medium text-ink">{row.label}</td>
                        <td className="py-2.5 text-right">{row.cost.toFixed(2)}</td>
                        <td className="py-2.5 text-right">{row.dijkstraVisited}</td>
                        <td className="py-2.5 text-right font-semibold text-sage-dark">{row.astarVisited}</td>
                        <td className="py-2.5 text-right text-sage-dark font-medium">
                          {reduction.toFixed(1)}%
                        </td>
                        <td className="py-2.5 text-right">{row.dijkstraMs.toFixed(4)}</td>
                        <td className="py-2.5 text-right">{row.astarMs.toFixed(4)}</td>
                        <td className="py-2.5 text-right">{row.astarMemKb.toFixed(1)}</td>
                        <td className="py-2.5 text-center">
                          <Badge variant={row.costMatch ? 'sage' : 'red'}>
                            {row.costMatch ? 'Exact' : 'Diff'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Benchmark History */}
          {history.length > 0 && (
            <Card>
              <h3 className="font-display text-base font-semibold text-ink mb-3">
                Saved Benchmark History (SQLite)
              </h3>
              <div className="divide-y divide-borderwarm">
                {history.map((run) => (
                  <button
                    key={run.id}
                    onClick={() => setCurrentRun(run)}
                    className={`w-full py-2.5 px-2 flex items-center justify-between text-left rounded-xl transition-colors ${
                      currentRun.id === run.id ? 'bg-sage-light/60' : 'hover:bg-ivory'
                    }`}
                  >
                    <div className="text-xs">
                      <span className="font-semibold text-ink">Run #{run.id}</span>
                      <span className="text-ink-secondary ml-2">
                        {run.results.length} sizes · {run.objective} · {run.iterations} iter
                      </span>
                    </div>
                    <span className="text-[11px] text-ink-secondary tabular-nums">
                      {new Date(run.createdAt).toLocaleString()}
                    </span>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
};
