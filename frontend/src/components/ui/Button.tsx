import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  ...props
}) => {
  const variants = {
    primary: 'bg-sage-dark text-white hover:bg-[#354A3B] border border-sage-dark shadow-soft',
    secondary: 'bg-white text-ink hover:bg-ivory border border-borderwarm',
    accent: 'bg-terracotta text-white hover:bg-terracotta-dark border border-terracotta',
    ghost: 'bg-transparent text-ink-secondary hover:bg-ivory hover:text-ink border border-transparent',
    danger: 'bg-[#F8EAE9] text-[#A4423C] hover:bg-[#F2DCDA] border border-[#EBCAC8]',
  }[variant];

  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-xl gap-1.5',
    md: 'px-4 py-2 text-sm rounded-xl gap-2',
    lg: 'px-5 py-2.5 text-sm rounded-2xl gap-2',
  }[size];

  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] ${variants} ${sizes} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
};
