import styles from './AddMovieDrawer.module.css';
import { useEffect, useId, useRef } from 'react';
import { AddMoviePanel, type AddMovieSharedProps } from '../AddMoviePanel/AddMoviePanel';

export const DESKTOP_MEDIA_QUERY = '(min-width: 64rem)';

interface AddMovieDrawerProps extends AddMovieSharedProps {
  open: boolean;
  onClose: () => void;
}

export function AddMovieDrawer({
  open,
  onClose,
  ...panelProps
}: AddMovieDrawerProps) {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const mediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_MEDIA_QUERY) : null;
    if (mediaQuery?.matches) {
      onClose();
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
      className={styles.backdrop}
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
        className={styles.drawer}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            Add movies
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className={styles.closeButton}
          >
            Done
          </button>
        </header>

        <div className={styles.content}>
          <AddMoviePanel embedded {...panelProps} />
        </div>
      </div>
    </div>
  );
}
