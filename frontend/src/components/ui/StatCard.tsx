import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from './Card';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: 'sage' | 'terracotta' | 'neutral' | 'forest';
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, hint, icon: Icon, tone = 'sage' }) => {
  const toneClasses = {
    sage: 'bg-sage-light text-sage-dark',
    terracotta: 'bg-terracotta-light text-terracotta-dark',
    forest: 'bg-[#E2EBE4] text-[#354B3B]',
    neutral: 'bg-ivory text-ink-secondary',
  }[tone];

  return (
    <Card className="hover:shadow-hover">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">{label}</p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink tabular-nums truncate">{value}</p>
          {hint && <p className="mt-1 text-xs text-ink-secondary truncate">{hint}</p>}
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${toneClasses}`}>
          <Icon className="w-5 h-5" strokeWidth={1.8} />
        </div>
      </div>
    </Card>
  );
};
