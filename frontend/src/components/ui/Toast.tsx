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
    <div className="pointer-events-none fixed inset-x-4 top-4 z-[60] flex justify-center sm:inset-x-auto sm:top-auto sm:right-6 sm:bottom-6 sm:justify-end">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg ring-1 ring-slate-800 sm:w-auto"
      >
        <span
          aria-hidden="true"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            toast.variant === 'success'
              ? 'bg-emerald-500/20 text-emerald-400'
              : 'bg-indigo-500/20 text-indigo-300'
          }`}
        >
          {toast.variant === 'success' ? (
            <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2.2">
              <path d="M3.5 8.5 6.5 11.5 12.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className="h-2 w-2 rounded-full bg-current" />
          )}
        </span>

        <p className="min-w-0 flex-1 leading-snug">{toast.message}</p>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
        >
          <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2">
            <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
