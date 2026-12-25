import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, Download, Trash2, History } from 'lucide-react';
import { useRouteX } from '../hooks/useRouteX';
import { api } from '../services/api';
import type { RouteHistoryItem } from '../types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState, LoadingState } from '../components/ui/States';

export const HistoryPage: React.FC = () => {
  const { nodeName, formatDistance, notify } = useRouteX();
  const [items, setItems] = useState<RouteHistoryItem[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getHistory(savedOnly, 100);
      setItems(res.history);
    } catch (err: any) {
      notify('error', err.message || 'Unable to load history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [savedOnly]);

  const toggleSave = async (item: RouteHistoryItem) => {
    try {
      await api.saveHistory(item.id, !item.saved, item.label || `${nodeName(item.source)} → ${nodeName(item.target)}`);
      await load();
      notify('success', item.saved ? 'Removed from saved routes' : 'Route saved in SQLite');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const remove = async (id: number) => {
    try {
      await api.deleteHistory(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
      notify('info', 'History record deleted');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const downloadItem = (item: RouteHistoryItem) => {
    const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `routex-route-${item.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Simulation &amp; Route History</h2>
          <p className="text-xs text-ink-secondary">
            Every calculation executed by the C++ engine is stored in SQLite.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-2xl bg-white border border-borderwarm">
          <button
            onClick={() => setSavedOnly(false)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium ${
              !savedOnly ? 'bg-sage-light text-sage-dark' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            All Routes
          </button>
          <button
            onClick={() => setSavedOnly(true)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium ${
              savedOnly ? 'bg-sage-light text-sage-dark' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Saved Only
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Reading route history from SQLite..." />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={History}
            title={savedOnly ? 'No saved routes yet' : 'No route history yet'}
            description="Calculate routes in the Route Planner and bookmark favorites to revisit or export them anytime."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} padding="sm" className="hover:shadow-hover">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {item.label || `${nodeName(item.source)} → ${nodeName(item.target)}`}
                    </span>
                    <Badge variant={item.algorithm === 'astar' ? 'sage' : 'outline'}>
                      {item.algorithm === 'astar' ? 'A*' : item.algorithm}
                    </Badge>
                    <Badge variant="neutral">{item.objective}</Badge>
                  </div>
                  <p className="text-xs text-ink-secondary truncate">
                    {item.path.map(nodeName).join(' → ')}
                  </p>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    {formatDistance(item.totalDistanceKm)} · {item.totalTimeMin.toFixed(1)} min ·{' '}
                    {item.visitedNodes} explored · {item.executionTimeMs.toFixed(3)} ms ·{' '}
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => toggleSave(item)}>
                    {item.saved ? (
                      <BookmarkCheck className="w-3.5 h-3.5 text-sage-dark" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" />
                    )}
                    {item.saved ? 'Saved' : 'Save'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => downloadItem(item)} title="Export JSON">
                    <Download className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(item.id)} title="Delete">
                    <Trash2 className="w-3.5 h-3.5 text-roadred" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
