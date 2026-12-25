import React from 'react';
import { Loader2, Compass } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading RouteX data...' }) => (
  <div className="flex flex-col items-center justify-center py-14 text-center">
    <div className="w-11 h-11 rounded-2xl bg-sage-light flex items-center justify-center text-sage-dark mb-3">
      <Loader2 className="w-5 h-5 animate-spin" />
    </div>
    <p className="text-sm font-medium text-ink">{label}</p>
    <p className="text-xs text-ink-secondary mt-1">Querying SQLite &amp; C++ optimization engine</p>
  </div>
);

export const EmptyState: React.FC<{
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon: Icon = Compass, title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-12 px-6 text-center rounded-2xl border border-dashed border-borderwarm bg-ivory/60">
    <div className="w-11 h-11 rounded-2xl bg-white border border-borderwarm flex items-center justify-center text-sage-dark mb-3">
      <Icon className="w-5 h-5" strokeWidth={1.7} />
    </div>
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    <p className="text-xs text-ink-secondary max-w-sm mt-1 leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
