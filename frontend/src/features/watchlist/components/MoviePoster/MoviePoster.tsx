import styles from './MoviePoster.module.css';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface MoviePosterProps {
  posterUrl: string | null;
  title?: string;
  subtitle?: string;
}

export function MoviePoster({ posterUrl, title, subtitle }: MoviePosterProps) {
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [openUrl, setOpenUrl] = useState<string | null>(null);

  const showImage = Boolean(posterUrl) && failedUrl !== posterUrl;
  const isOpen = showImage && openUrl === posterUrl;

  const handleClose = useCallback(() => {
    setOpenUrl(null);
    queueMicrotask(() => {
      triggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    if (previousOverflow !== 'hidden') {
      document.body.style.overflow = 'hidden';
    }
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, handleClose]);

  if (!showImage) {
    return (
      <div className={styles.frame} aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className={styles.placeholderIcon}
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4" />
        </svg>
      </div>
    );
  }

  const label = title ? `View poster for ${title}` : 'View movie poster';
  const dialogTitle = title || 'Movie poster';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        title={label}
        onClick={() => setOpenUrl(posterUrl)}
        className={styles.trigger}
      >
        <img
          src={posterUrl!}
          alt=""
          loading="lazy"
          className={styles.image}
          onError={() => {
            setFailedUrl(posterUrl);
            setOpenUrl(null);
          }}
        />
      </button>

      {isOpen
        ? createPortal(
            <div
              className={styles.lightboxBackdrop}
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  handleClose();
                }
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={styles.lightboxDialog}
              >
                <div className={styles.lightboxMedia}>
                  <img
                    src={posterUrl!}
                    alt={`${dialogTitle} poster`}
                    className={styles.lightboxImage}
                    onError={() => {
                      setFailedUrl(posterUrl);
                      setOpenUrl(null);
                    }}
                  />
                </div>
                <div className={styles.lightboxFooter}>
                  <div className={styles.lightboxMeta}>
                    <p id={titleId} className={styles.lightboxTitle}>
                      {dialogTitle}
                    </p>
                    {subtitle ? <p className={styles.lightboxSubtitle}>{subtitle}</p> : null}
                  </div>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    aria-label="Close poster preview"
                    onClick={handleClose}
                    className={styles.lightboxClose}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
