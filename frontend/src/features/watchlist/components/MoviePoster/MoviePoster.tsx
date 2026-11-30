import styles from './MoviePoster.module.css';
import { useState } from 'react';

interface MoviePosterProps {
  posterUrl: string | null;
}

export function MoviePoster({ posterUrl }: MoviePosterProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(posterUrl) && failedUrl !== posterUrl;

  return (
    <div className={styles.frame} aria-hidden="true">
      {showImage ? (
        <img
          src={posterUrl!}
          alt=""
          loading="lazy"
          className={styles.image}
          onError={() => setFailedUrl(posterUrl)}
        />
      ) : (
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
      )}
    </div>
  );
}
