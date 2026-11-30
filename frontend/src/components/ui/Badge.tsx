import type { ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'planned' | 'watched' | 'imdb';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  planned: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  watched: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  imdb: 'bg-amber-50 text-amber-800 ring-amber-200',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
