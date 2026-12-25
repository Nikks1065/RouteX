import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({ children, className = '', padding = 'md' }) => {
  const pad =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-4'
      : padding === 'lg'
      ? 'p-6 sm:p-7'
      : 'p-5';
  return (
    <div
      className={`bg-white border border-borderwarm rounded-card shadow-soft transition-shadow duration-200 ${pad} ${className}`}
    >
      {children}
    </div>
  );
};
