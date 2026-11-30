import styles from './WatchlistItemRow.module.css';
import { useId, useState, type FormEvent } from 'react';
import { Badge } from '../../../../components/ui/Badge/Badge';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import type { UpdateWatchlistEntryRequest, WatchlistEntry, WatchlistStatus } from '../../model/types';
import {
  normalizeMovieDirector,
  parseMovieYear,
  validateMovieDirector,
  validateMovieTitle,
  validateMovieYear,
} from '../../model/validation';
import { MoviePoster } from '../MoviePoster/MoviePoster';

interface WatchlistItemRowProps {
  entry: WatchlistEntry;
  isBusy: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onToggleStatus: (entry: WatchlistEntry) => Promise<void>;
  onSaveEdit: (id: string, request: UpdateWatchlistEntryRequest) => Promise<void>;
  onRequestDelete: (entry: WatchlistEntry) => void;
}

interface WatchlistEditFormProps {
  entry: WatchlistEntry;
  isBusy: boolean;
  onCancelEdit: () => void;
  onSaveEdit: (id: string, request: UpdateWatchlistEntryRequest) => Promise<void>;
}

function WatchlistEditForm({ entry, isBusy, onCancelEdit, onSaveEdit }: WatchlistEditFormProps) {
  const statusSelectId = useId();
  const [editTitle, setEditTitle] = useState(entry.title);
  const [editStatus, setEditStatus] = useState<WatchlistStatus>(entry.status);
  const [editYear, setEditYear] = useState(entry.year !== null ? String(entry.year) : '');
  const [editDirector, setEditDirector] = useState(entry.director ?? '');
  const [titleError, setTitleError] = useState<string | undefined>();
  const [yearError, setYearError] = useState<string | undefined>();
  const [directorError, setDirectorError] = useState<string | undefined>();

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTitleError = validateMovieTitle(editTitle);
    const nextYearError = validateMovieYear(editYear);
    const nextDirectorError = validateMovieDirector(editDirector);
    setTitleError(nextTitleError);
    setYearError(nextYearError);
    setDirectorError(nextDirectorError);
    if (nextTitleError || nextYearError || nextDirectorError) {
      return;
    }

    try {
      await onSaveEdit(entry.id, {
        title: editTitle,
        status: editStatus,
        year: parseMovieYear(editYear),
        director: normalizeMovieDirector(editDirector),
      });
      onCancelEdit();
    } catch {
      // Error feedback is displayed by useWatchlist; keep editor open so user can adjust.
    }
  }

  return (
    <div
      className={styles.editContainer}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isBusy) {
          onCancelEdit();
        }
      }}
    >
      <form aria-label={`Edit ${entry.title}`} onSubmit={(event) => void handleSave(event)} noValidate className={styles.editForm}>
        <div className={styles.editFields}>
          <div className={styles.titleField}>
            <Input
              label="Title"
              type="text"
              name="title"
              required
              value={editTitle}
              error={titleError}
              disabled={isBusy}
              onChange={(event) => {
                setEditTitle(event.target.value);
                if (titleError) {
                  setTitleError(undefined);
                }
              }}
            />
          </div>
          <div className={styles.statusField}>
            <label htmlFor={statusSelectId} className={styles.label}>
              Status
            </label>
            <select
              name="status"
              id={statusSelectId}
              value={editStatus}
              disabled={isBusy}
              onChange={(event) => setEditStatus(event.target.value as WatchlistStatus)}
              className={styles.select}
            >
              <option value="planned">Planned</option>
              <option value="watched">Watched</option>
            </select>
          </div>
        </div>

        <div className={styles.editMetaFields}>
          <Input
            label="Year"
            type="text"
            inputMode="numeric"
            name="year"
            placeholder="e.g. 1999"
            value={editYear}
            error={yearError}
            disabled={isBusy}
            onChange={(event) => {
              setEditYear(event.target.value);
              if (yearError) {
                setYearError(undefined);
              }
            }}
          />
          <div className={styles.directorField}>
            <Input
              label="Director"
              type="text"
              name="director"
              placeholder="e.g. Denis Villeneuve"
              value={editDirector}
              error={directorError}
              disabled={isBusy}
              onChange={(event) => {
                setEditDirector(event.target.value);
                if (directorError) {
                  setDirectorError(undefined);
                }
              }}
            />
          </div>
        </div>

        <div className={styles.editFooter}>
          <div className={styles.source}>
            {entry.imdbId ? `IMDb ID: ${entry.imdbId} (immutable)` : 'Manual entry'}
          </div>
          <div className={styles.editActions}>
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={onCancelEdit}>
              Cancel
            </Button>
            <Button size="sm" type="submit" isLoading={isBusy}>
              {isBusy ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function WatchlistItemRow({
  entry,
  isBusy,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onToggleStatus,
  onSaveEdit,
  onRequestDelete,
}: WatchlistItemRowProps) {
  if (isEditing) {
    return (
      <li className={styles.editingRow}>
        <WatchlistEditForm
          entry={entry}
          isBusy={isBusy}
          onCancelEdit={onCancelEdit}
          onSaveEdit={onSaveEdit}
        />
      </li>
    );
  }

  const nextStatus: WatchlistStatus = entry.status === 'planned' ? 'watched' : 'planned';
  const subtitleParts: string[] = [];
  if (entry.year !== null) {
    subtitleParts.push(String(entry.year));
  }
  if (entry.director) {
    subtitleParts.push(`Directed by ${entry.director}`);
  }

  return (
    <li className={styles.row}>
      <div className={styles.content}>
        <MoviePoster posterUrl={entry.posterUrl} />

        <div className={styles.details}>
          <p
            className={`${styles.title} ${
              entry.status === 'watched' ? styles.watchedTitle : styles.plannedTitle
            }`}
          >
            {entry.title}
          </p>
          {subtitleParts.length > 0 ? (
            <p className={styles.subtitle}>{subtitleParts.join(' · ')}</p>
          ) : null}
          <div className={styles.metadata}>
            <button
              type="button"
              disabled={isBusy}
              aria-label={`Mark ${entry.title} as ${nextStatus}`}
              title={`Click to mark as ${nextStatus}`}
              onClick={() => void onToggleStatus(entry)}
              className={`${styles.statusButton} ${
                entry.status === 'watched'
                  ? styles.watched
                  : styles.planned
              }`}
            >
              <span
                aria-hidden="true"
                className={`${styles.statusDot} ${
                  entry.status === 'watched' ? styles.watchedDot : styles.plannedDot
                }`}
              />
              {entry.status === 'watched' ? 'Watched' : 'Planned'}
            </button>
            {entry.imdbId ? (
              <a
                href={`https://www.imdb.com/title/${entry.imdbId}/`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.imdbLink}
              >
                <Badge variant="imdb">IMDb {entry.imdbId}</Badge>
              </a>
            ) : (
              <Badge variant="neutral">Manual</Badge>
            )}
          </div>
        </div>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          disabled={isBusy}
          aria-label={`Edit ${entry.title}`}
          title="Edit movie"
          onClick={onStartEdit}
          className={styles.editButton}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            className={styles.icon}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M14.85 3.15a2.12 2.12 0 0 1 3 3L7.25 16.75l-4 1 1-4L14.85 3.15Z"
            />
          </svg>
        </button>
        <button
          type="button"
          disabled={isBusy}
          aria-label={`Remove ${entry.title}`}
          title="Remove movie"
          onClick={() => onRequestDelete(entry)}
          className={styles.deleteButton}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            className={styles.icon}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 5.5h12.5M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5m-6.75 0 .7 10.1a1.5 1.5 0 0 0 1.5 1.4h5.1a1.5 1.5 0 0 0 1.5-1.4l.7-10.1M8.25 9v4.75M11.75 9v4.75"
            />
          </svg>
        </button>
      </div>
    </li>
  );
}
