import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, Search, Bell, Sun, ChevronRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useRouteX } from '../../hooks/useRouteX';
import { Badge } from '../ui/Badge';

const ROUTE_META: Record<string, { title: string; section: string }> = {
  '/': { title: 'Overview', section: 'Urban Mobility Dashboard' },
  '/planner': { title: 'Route Planner', section: 'Interactive Pathfinding' },
  '/visualizer': { title: 'Algorithm Visualizer', section: 'C++ Step-by-Step Trace' },
  '/performance': { title: 'Performance Lab', section: 'Dijkstra vs A* Benchmarks' },
  '/network': { title: 'Network Explorer', section: 'Graph & Traffic Management' },
  '/history': { title: 'Simulation History', section: 'Saved & Recent Calculations' },
  '/settings': { title: 'Settings', section: 'Preferences & Datasets' },
};

interface HeaderProps {
  onMenuClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const { pathname } = useLocation();
  const { searchQuery, setSearchQuery, health, graph } = useRouteX();
  const [notifOpen, setNotifOpen] = useState(false);

  const meta = ROUTE_META[pathname] || { title: 'RouteX', section: 'Workspace' };
  const engineOk = Boolean(health?.engine?.available);
  const blockedCount = graph?.edges.filter((e) => e.blocked).length || 0;
  const heavyCount = graph?.edges.filter((e) => !e.blocked && e.trafficLevel === 'heavy').length || 0;

  return (
    <header className="h-16 bg-white/90 backdrop-blur-sm border-b border-borderwarm px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-xl text-ink-secondary hover:bg-ivory"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
            <span>RouteX</span>
            <ChevronRight className="w-3 h-3 text-ink-muted" />
            <span className="truncate">{meta.section}</span>
          </div>
          <h1 className="font-display text-lg font-semibold text-ink leading-tight truncate">
            {meta.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Global search */}
        <div className="hidden md:flex items-center gap-2 bg-ivory border border-borderwarm rounded-xl px-3 py-1.5 w-56 focus-within:border-sage transition-colors">
          <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search locations or roads..."
            className="bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none w-full"
          />
        </div>

        {/* Light theme indicator */}
        <div
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-ivory border border-borderwarm text-[11px] font-medium text-ink-secondary"
          title="Warm Editorial Light Theme"
        >
          <Sun className="w-3.5 h-3.5 text-terracotta" />
          <span>Light</span>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setNotifOpen((v) => !v)}
            className="relative p-2 rounded-xl border border-borderwarm bg-white hover:bg-ivory text-ink-secondary hover:text-ink transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {(blockedCount > 0 || heavyCount > 0 || !engineOk) && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-terracotta" />
            )}
          </button>

          {notifOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
              <div className="absolute right-0 mt-2 w-72 bg-white border border-borderwarm rounded-2xl shadow-hover p-3.5 z-20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">System Alerts</span>
                  <Badge variant={engineOk ? 'sage' : 'red'}>
                    {engineOk ? 'Healthy' : 'Action needed'}
                  </Badge>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-start gap-2 p-2 rounded-xl bg-ivory">
                    {engineOk ? (
                      <CheckCircle2 className="w-4 h-4 text-sage-dark shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-roadred shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-medium text-ink">
                        {engineOk ? 'C++ Engine Active' : 'C++ Engine Unavailable'}
                      </p>
                      <p className="text-ink-secondary text-[11px]">
                        {engineOk
                          ? `${health?.engine?.engine} (${health?.engine?.compiler})`
                          : health?.engine?.error || 'Backend unreachable'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2 rounded-xl bg-ivory">
                    <AlertCircle className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-ink">Simulated Traffic Summary</p>
                      <p className="text-ink-secondary text-[11px]">
                        {blockedCount} blocked · {heavyCount} heavy congestion corridors.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Profile chip */}
        <div className="flex items-center gap-2 pl-2 border-l border-borderwarm">
          <div className="w-8 h-8 rounded-full bg-sage-light border border-[#D4E2D4] text-sage-dark flex items-center justify-center text-xs font-semibold">
            RX
          </div>
          <div className="hidden xl:block leading-tight">
            <p className="text-xs font-semibold text-ink">Urban Lab</p>
            <p className="text-[10px] text-ink-secondary">Engineer Mode</p>
          </div>
        </div>
      </div>
    </header>
  );
};
