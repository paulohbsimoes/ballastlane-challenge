import { useEffect, useId, useRef } from 'react';
import type { MovieSearchItem } from '../model/types';
import { AddMoviePanel } from './AddMoviePanel';

interface AddMovieDrawerProps {
  open: boolean;
  trackedImdbIds: Set<string>;
  onAddSearchResult: (item: MovieSearchItem) => Promise<void>;
  onAddManual: (title: string) => Promise<void>;
  onClose: () => void;
}

export function AddMovieDrawer({
  open,
  trackedImdbIds,
  onAddSearchResult,
  onAddManual,
  onClose,
}: AddMovieDrawerProps) {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const mediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    mediaQuery?.addEventListener('change', handleViewportChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      mediaQuery?.removeEventListener('change', handleViewportChange);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4 lg:hidden"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            Add movies
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Done
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <AddMoviePanel
            embedded
            trackedImdbIds={trackedImdbIds}
            onAddSearchResult={onAddSearchResult}
            onAddManual={onAddManual}
          />
        </div>
      </div>
    </div>
  );
}
