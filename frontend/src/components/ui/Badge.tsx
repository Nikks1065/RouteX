import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'sage' | 'terracotta' | 'neutral' | 'red' | 'amber' | 'outline';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className = '' }) => {
  const styles = {
    sage: 'bg-sage-light text-sage-dark border border-[#D4E2D4]',
    terracotta: 'bg-terracotta-light text-terracotta-dark border border-[#ECD3C8]',
    neutral: 'bg-ivory text-ink-secondary border border-borderwarm',
    red: 'bg-[#F8EAE9] text-[#A4423C] border border-[#EBCAC8]',
    amber: 'bg-[#FBF3E4] text-[#9A6E29] border border-[#EFE0C3]',
    outline: 'bg-white text-ink border border-borderwarm',
  }[variant];

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${styles} ${className}`}>
      {children}
    </span>
  );
};
