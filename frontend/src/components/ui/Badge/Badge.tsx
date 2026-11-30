import styles from './Badge.module.css';
import type { ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'planned' | 'watched' | 'imdb';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`${styles.badge} ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
