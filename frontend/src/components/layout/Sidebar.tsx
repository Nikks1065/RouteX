import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Route,
  GitBranch,
  Activity,
  Network,
  History,
  Settings,
  X,
  Compass,
} from 'lucide-react';
import { useRouteX } from '../../hooks/useRouteX';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/planner', label: 'Route Planner', icon: Route },
  { to: '/visualizer', label: 'Algorithm Visualizer', icon: GitBranch },
  { to: '/performance', label: 'Performance Lab', icon: Activity },
  { to: '/network', label: 'Network Explorer', icon: Network },
  { to: '/history', label: 'Simulation History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ open, onClose }) => {
  const { health, graph } = useRouteX();
  const engineOnline = Boolean(health?.engine?.available);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-ink/20 backdrop-blur-[1px] z-30 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 left-0 z-40 w-[256px] shrink-0 bg-white border-r border-borderwarm flex flex-col transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="px-5 h-16 flex items-center justify-between border-b border-borderwarm">
          <NavLink to="/" className="flex items-center gap-2.5 group" onClick={onClose}>
            <div className="w-9 h-9 rounded-xl bg-sage-dark text-white flex items-center justify-center shadow-soft group-hover:bg-sage transition-colors">
              <Compass className="w-5 h-5" strokeWidth={1.9} />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-ink leading-none block">
                Route<span className="text-sage">X</span>
              </span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-ink-secondary">
                Mobility Engine
              </span>
            </div>
          </NavLink>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-ink-secondary hover:bg-ivory"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            Workspace
          </p>
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-sage-light text-sage-dark'
                    : 'text-ink-secondary hover:bg-ivory hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`w-[18px] h-[18px] ${isActive ? 'text-sage-dark' : 'text-ink-secondary'}`}
                    strokeWidth={isActive ? 2.1 : 1.75}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom Status Card */}
        <div className="p-3.5 border-t border-borderwarm">
          <div className="rounded-2xl bg-ivory border border-borderwarm p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-ink-secondary">C++ Engine</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    engineOnline ? 'bg-sage' : 'bg-roadred'
                  }`}
                />
                <span className={engineOnline ? 'text-sage-dark' : 'text-roadred'}>
                  {engineOnline ? 'Online' : 'Offline'}
                </span>
              </span>
            </div>
            <div className="pt-2 border-t border-borderwarm space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-ink-muted">Active Dataset</p>
              <p className="text-xs font-medium text-ink truncate" title={graph?.name}>
                {graph?.name || 'Indore Corridor'}
              </p>
              <p className="text-[11px] text-ink-secondary tabular-nums">
                {graph ? `${graph.nodes.length} nodes · ${graph.edges.length} roads` : 'Connecting...'}
              </p>
            </div>
            <div className="pt-2 border-t border-borderwarm flex items-center justify-between text-[10px] text-ink-muted">
              <span>RouteX v1.0.0</span>
              <span>{health?.engine?.compiler || 'C++14'} · SQLite</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
