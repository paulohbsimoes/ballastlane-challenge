import styles from './Toast.module.css';
import { useEffect } from 'react';

export interface ToastMessage {
  id: number;
  variant: 'success' | 'info';
  message: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  durationMs?: number;
  onDismiss: () => void;
}

export function Toast({ toast, durationMs = 3500, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) {
    return null;
  }

  return (
    <div className={styles.container}>
      <div
        role="status"
        aria-live="polite"
        className={styles.toast}
      >
        <span
          aria-hidden="true"
          className={`${styles.indicator} ${
            toast.variant === 'success'
              ? styles.success
              : styles.info
          }`}
        >
          {toast.variant === 'success' ? (
            <svg viewBox="0 0 16 16" fill="none" className={styles.icon} stroke="currentColor" strokeWidth="2.2">
              <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className={styles.dot} />
          )}
        </span>

        <p className={styles.message}>{toast.message}</p>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className={styles.dismissButton}
        >
          <svg viewBox="0 0 16 16" fill="none" className={styles.icon} stroke="currentColor" strokeWidth="2">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
