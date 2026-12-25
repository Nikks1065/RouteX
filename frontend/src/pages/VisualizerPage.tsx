import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, SkipForward, SkipBack, GitBranch, Zap } from 'lucide-react';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type { CompareResponse, OptimizationObjective, TraceEvent } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { RouteMap } from '../components/map/RouteMap';
import { EmptyState } from '../components/ui/States';

function computeFrame(trace: TraceEvent[], stepIndex: number) {
  const visited = new Set<string>();
  let currentNode: string | undefined;
  let highlightEdge: { from: string; to: string } | null = null;
  let activeEvent: TraceEvent | null = null;
  const maxIdx = Math.min(stepIndex, trace.length - 1);

  for (let i = 0; i <= maxIdx; i++) {
    const ev = trace[i];
    if (ev.type === 'visit' || ev.type === 'found') {
      visited.add(ev.node);
    }
    if (i === maxIdx) {
      activeEvent = ev;
      currentNode = ev.node;
      if (ev.from && ev.to) highlightEdge = { from: ev.from, to: ev.to };
    }
  }
  return {
    visited: Array.from(visited),
    currentNode,
    highlightEdge,
    activeEvent,
    completed: maxIdx >= trace.length - 1 && trace.length > 0,
  };
}

export const VisualizerPage: React.FC = () => {
  const { graph, settings, notify, nodeName } = useRouteX();

  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [objective, setObjective] = useState<OptimizationObjective>('distance');
  const [viewMode, setViewMode] = useState<'compare' | 'dijkstra' | 'astar'>('compare');
  const [speedMs, setSpeedMs] = useState(settings.defaultSpeedMs || 420);
  const [loadingTrace, setLoadingTrace] = useState(false);

  const [data, setData] = useState<CompareResponse | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (graph && graph.nodes.length >= 2) {
      if (!source) setSource(graph.nodes.find((n) => n.id === 'vijay_nagar')?.id || graph.nodes[0].id);
      if (!target) setTarget(graph.nodes.find((n) => n.id === 'rau')?.id || graph.nodes[graph.nodes.length - 1].id);
    }
  }, [graph, source, target]);

  const dTrace = data?.dijkstraTrace || [];
  const aTrace = data?.astarTrace || [];
  const maxSteps =
    viewMode === 'dijkstra'
      ? dTrace.length
      : viewMode === 'astar'
      ? aTrace.length
      : Math.max(dTrace.length, aTrace.length);

  useEffect(() => {
    if (!playing || maxSteps === 0) return;
    timerRef.current = window.setInterval(() => {
      setStep((prev) => {
        if (prev + 1 >= maxSteps) {
          setPlaying(false);
          return maxSteps - 1;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [playing, speedMs, maxSteps]);

  const loadTrace = async () => {
    if (!source || !target) return;
    setLoadingTrace(true);
    setPlaying(false);
    try {
      const res = await api.compare({ source, target, objective, trace: true });
      setData(res);
      setStep(0);
      notify('success', 'Loaded real execution trace from C++ engine');
    } catch (err: any) {
      notify('error', err.message || 'Failed to generate algorithm trace');
    } finally {
      setLoadingTrace(false);
    }
  };

  const dFrame = useMemo(() => computeFrame(dTrace, step), [dTrace, step]);
  const aFrame = useMemo(() => computeFrame(aTrace, step), [aTrace, step]);

  const singleFrame = viewMode === 'dijkstra' ? dFrame : aFrame;
  const singleMetrics = viewMode === 'dijkstra' ? data?.dijkstra : data?.astar;

  return (
    <div className="space-y-5">
      {/* Controls bar */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-ink-secondary mb-1">Source</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              {graph?.nodes.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-ink-secondary mb-1">Destination</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              {graph?.nodes.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-ink-secondary mb-1">Objective</label>
            <select
              value={objective}
              onChange={(e) => setObjective(e.target.value as OptimizationObjective)}
              className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              <option value="distance">Distance</option>
              <option value="time">Travel Time</option>
              <option value="traffic">Min Traffic</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-ink-secondary mb-1">View Mode</label>
            <select
              value={viewMode}
              onChange={(e) => {
                setViewMode(e.target.value as any);
                setStep(0);
                setPlaying(false);
              }}
              className="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory text-sm"
            >
              <option value="compare">Side-by-Side</option>
              <option value="dijkstra">Dijkstra Only</option>
              <option value="astar">A* Only</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <Button onClick={loadTrace} loading={loadingTrace} className="w-full">
              <Zap className="w-4 h-4" /> Capture Trace
            </Button>
          </div>
        </div>

        {/* Playback Controls */}
        {data && (
          <div className="mt-4 pt-4 border-t border-borderwarm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={step <= 0}
                onClick={() => {
                  setPlaying(false);
                  setStep((s) => Math.max(0, s - 1));
                }}
              >
                <SkipBack className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  if (step >= maxSteps - 1) setStep(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {playing ? 'Pause' : 'Start'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={step >= maxSteps - 1}
                onClick={() => {
                  setPlaying(false);
                  setStep((s) => Math.min(maxSteps - 1, s + 1));
                }}
              >
                <SkipForward className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPlaying(false);
                  setStep(0);
                }}
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </Button>
            </div>

            <div className="flex items-center gap-3 flex-1 min-w-[200px] max-w-md">
              <span className="text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                Step {Math.min(step + 1, maxSteps)} / {maxSteps}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, maxSteps - 1)}
                value={step}
                onChange={(e) => {
                  setPlaying(false);
                  setStep(Number(e.target.value));
                }}
                className="flex-1 accent-sage-dark"
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-ink-secondary">
              <span>Speed</span>
              <select
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className="px-2.5 py-1 rounded-lg border border-borderwarm bg-ivory text-xs text-ink"
              >
                <option value={800}>0.5×</option>
                <option value={420}>1×</option>
                <option value={200}>2×</option>
                <option value={80}>4×</option>
              </select>
            </div>
          </div>
        )}
      </Card>

      {!data || !graph ? (
        <Card>
          <EmptyState
            icon={GitBranch}
            title="Ready to Visualize Real C++ Execution"
            description="Click 'Capture Trace' to execute Dijkstra and A* inside the compiled C++ engine and stream genuine priority-queue, relaxation, and visited-node events."
            action={<Button onClick={loadTrace} loading={loadingTrace}>Capture C++ Trace</Button>}
          />
        </Card>
      ) : viewMode === 'compare' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {[
            { title: 'Dijkstra (Uniform-Cost)', trace: dTrace, frame: dFrame, metrics: data.dijkstra, badge: 'outline' as const },
            { title: 'A* Search (Haversine Heuristic)', trace: aTrace, frame: aFrame, metrics: data.astar, badge: 'sage' as const },
          ].map(({ title, trace, frame, metrics, badge }) => (
            <Card key={title} padding="sm" className="space-y-3">
              <div className="px-2 pt-1 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
                  <p className="text-xs text-ink-secondary tabular-nums">
                    Total steps: {trace.length} · Explored: {metrics.visitedNodes} nodes · {metrics.executionTimeMs.toFixed(3)} ms
                  </p>
                </div>
                <Badge variant={badge}>
                  {frame.activeEvent?.type.replace('_', ' ') || 'ready'}
                </Badge>
              </div>
              <RouteMap
                nodes={graph.nodes}
                edges={graph.edges}
                center={graph.center}
                height="360px"
                selectedSource={source}
                selectedTarget={target}
                visitedNodes={frame.visited}
                currentNode={frame.currentNode}
                highlightEdge={frame.highlightEdge}
                primaryPath={frame.completed ? metrics.path : []}
                primaryEdgeIds={frame.completed ? metrics.edgeIds : []}
                showLabels={false}
              />
              <div className="px-2 pb-1 space-y-2">
                <div className="flex items-center justify-between text-xs bg-ivory rounded-xl px-3 py-2 border border-borderwarm">
                  <span className="text-ink-secondary">
                    Active: <strong className="text-ink">{frame.currentNode ? nodeName(frame.currentNode) : '—'}</strong>
                  </span>
                  <span className="tabular-nums text-ink-secondary">
                    g={frame.activeEvent ? frame.activeEvent.distance.toFixed(2) : '0'} · h=
                    {frame.activeEvent ? frame.activeEvent.heuristic.toFixed(2) : '0'} · f=
                    {frame.activeEvent ? frame.activeEvent.fScore.toFixed(2) : '0'}
                  </span>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-ink-muted mb-1">
                    Priority Queue Snapshot ({frame.activeEvent?.queueSize ?? 0} queued)
                  </p>
                  <div className="flex flex-wrap gap-1.5 min-h-[26px]">
                    {(frame.activeEvent?.pqSnapshot || []).map((item, idx) => (
                      <span
                        key={`${item.node}_${idx}`}
                        className="px-2 py-0.5 rounded-lg bg-white border border-borderwarm text-[11px] tabular-nums"
                      >
                        {nodeName(item.node)} <span className="text-ink-muted">{item.score.toFixed(1)}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <Card padding="sm" className="xl:col-span-8">
            <RouteMap
              nodes={graph.nodes}
              edges={graph.edges}
              center={graph.center}
              height="520px"
              selectedSource={source}
              selectedTarget={target}
              visitedNodes={singleFrame.visited}
              currentNode={singleFrame.currentNode}
              highlightEdge={singleFrame.highlightEdge}
              primaryPath={singleFrame.completed && singleMetrics ? singleMetrics.path : []}
              primaryEdgeIds={singleFrame.completed && singleMetrics ? singleMetrics.edgeIds : []}
              showLabels={true}
            />
          </Card>
          <Card className="xl:col-span-4 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">
                {viewMode === 'dijkstra' ? 'Dijkstra Event Log' : 'A* Search Event Log'}
              </h3>
              <p className="text-xs text-ink-secondary">Live C++ binary-heap state</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
              <div className="p-2.5 rounded-xl bg-sage-light/70">
                <p className="text-[10px] uppercase text-sage-dark">Visited</p>
                <p className="text-base font-semibold text-ink">{singleFrame.activeEvent?.visitedCount ?? 0}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-terracotta-light/70">
                <p className="text-[10px] uppercase text-terracotta-dark">Heap Size</p>
                <p className="text-base font-semibold text-ink">{singleFrame.activeEvent?.queueSize ?? 0}</p>
              </div>
            </div>
            <div>
              <p className="text-[11px] font-medium text-ink-secondary mb-2">Min-Heap Contents (Top 8)</p>
              <div className="space-y-1.5">
                {(singleFrame.activeEvent?.pqSnapshot || []).length === 0 ? (
                  <p className="text-xs text-ink-muted">Priority queue empty.</p>
                ) : (
                  singleFrame.activeEvent!.pqSnapshot.map((item, idx) => (
                    <div
                      key={`${item.node}_${idx}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-ivory border border-borderwarm text-xs tabular-nums"
                    >
                      <span className="font-medium text-ink">{nodeName(item.node)}</span>
                      <span className="text-sage-dark font-semibold">f = {item.score.toFixed(2)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
            {singleMetrics && (
              <div className="pt-3 border-t border-borderwarm text-xs space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Optimal Cost</span>
                  <span className="font-semibold">{singleMetrics.totalCost.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">Total Relaxations</span>
                  <span className="font-semibold">{singleMetrics.edgesRelaxed}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">C++ Runtime</span>
                  <span className="font-semibold">{singleMetrics.executionTimeMs.toFixed(3)} ms</span>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
