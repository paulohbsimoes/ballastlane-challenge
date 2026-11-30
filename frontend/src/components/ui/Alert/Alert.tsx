import styles from './Alert.module.css';
import type { ReactNode } from 'react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Alert({ variant = 'info', title, children, action, className = '' }: AlertProps) {
  const role = variant === 'error' ? 'alert' : 'status';

  return (
    <div
      role={role}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`${styles.alert} ${styles[variant]} ${className}`}
    >
      <div className={styles.content}>
        <div className={styles.message}>
          {title ? <p className={styles.title}>{title}</p> : null}
          <div>{children}</div>
        </div>
        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
    </div>
  );
}
