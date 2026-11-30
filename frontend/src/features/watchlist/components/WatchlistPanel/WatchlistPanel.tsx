import styles from './WatchlistPanel.module.css';
import { useMemo, useState } from 'react';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog/ConfirmDialog';
import { Input } from '../../../../components/ui/Input/Input';
import { Spinner } from '../../../../components/ui/Spinner/Spinner';
import type { WatchlistActionError } from '../../hooks/useWatchlist';
import type {
  MovieCoverResponse,
  UpdateWatchlistEntryRequest,
  WatchlistEntry,
  WatchlistFilter,
} from '../../model/types';
import { WatchlistItemRow } from '../WatchlistItemRow/WatchlistItemRow';

interface WatchlistPanelProps {
  entries: WatchlistEntry[];
  isLoading: boolean;
  loadError: string | null;
  actionError: WatchlistActionError | null;
  busyIds: Set<string>;
  onRefresh: () => Promise<void>;
  onUpdate: (id: string, request: UpdateWatchlistEntryRequest) => Promise<void>;
  onDelete: (entry: WatchlistEntry) => Promise<void>;
  onLookupCover: (title: string, year?: number | null) => Promise<MovieCoverResponse>;
  onClearActionError: () => void;
  onOpenAddDrawer?: () => void;
}

export function WatchlistPanel({
  entries,
  isLoading,
  loadError,
  actionError,
  busyIds,
  onRefresh,
  onUpdate,
  onDelete,
  onLookupCover,
  onClearActionError,
  onOpenAddDrawer,
}: WatchlistPanelProps) {
  const [statusFilter, setStatusFilter] = useState<WatchlistFilter>('all');
  const [textFilter, setTextFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WatchlistEntry | null>(null);

  const counts = useMemo(() => {
    let planned = 0;
    let watched = 0;
    for (const entry of entries) {
      if (entry.status === 'watched') {
        watched += 1;
      } else {
        planned += 1;
      }
    }
    return { total: entries.length, planned, watched };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const normalizedFilter = textFilter.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) {
        return false;
      }
      if (normalizedFilter) {
        const matchesTitle = entry.title.toLowerCase().includes(normalizedFilter);
        const matchesDirector = entry.director?.toLowerCase().includes(normalizedFilter) ?? false;
        const matchesYear = entry.year !== null && String(entry.year).includes(normalizedFilter);
        if (!matchesTitle && !matchesDirector && !matchesYear) {
          return false;
        }
      }
      return true;
    });
  }, [entries, statusFilter, textFilter]);

  async function handleToggleStatus(entry: WatchlistEntry) {
    const nextStatus = entry.status === 'planned' ? 'watched' : 'planned';
    try {
      await onUpdate(entry.id, {
        title: entry.title,
        status: nextStatus,
        year: entry.year,
        director: entry.director,
        posterUrl: entry.posterUrl,
      });
    } catch {
      // Error feedback and 401 session-expiry redirects are handled by useWatchlist/AuthContext.
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) {
      return;
    }
    const target = pendingDelete;
    try {
      await onDelete(target);
      if (editingId === target.id) {
        setEditingId(null);
      }
      setPendingDelete(null);
    } catch {
      setPendingDelete(null);
    }
  }

  const hasActiveFilters = statusFilter !== 'all' || textFilter.trim().length > 0;

  return (
    <section
      aria-label="My Watchlist"
      className={styles.panel}
    >
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>My Watchlist</h2>
          <p className={styles.counts}>
            {counts.total} total · {counts.planned} planned · {counts.watched} watched
          </p>
        </div>

        {onOpenAddDrawer ? (
          <Button size="sm" onClick={onOpenAddDrawer} className={styles.addButton}>
            + Add movie
          </Button>
        ) : null}
      </header>

      <div className={styles.toolbar}>
        {entries.length > 0 ? (
          <search aria-label="Filter watchlist" className={styles.searchField}>
            <Input
              label="Filter watchlist"
              type="search"
              name="filter"
              hideLabel
              placeholder="Filter by title, director, or year..."
              value={textFilter}
              onChange={(event) => setTextFilter(event.target.value)}
            />
          </search>
        ) : null}

        <div role="group" aria-label="Filter by watch status" className={styles.filters}>
          {(['all', 'planned', 'watched'] as const).map((filterOption) => {
            const label =
              filterOption === 'all'
                ? `All (${counts.total})`
                : filterOption === 'planned'
                  ? `Planned (${counts.planned})`
                  : `Watched (${counts.watched})`;
            const isActive = statusFilter === filterOption;
            return (
              <button
                key={filterOption}
                type="button"
                aria-pressed={isActive}
                onClick={() => setStatusFilter(filterOption)}
                className={`${styles.filter} ${
                  isActive
                    ? styles.activeFilter
                    : styles.inactiveFilter
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {actionError ? (
        <Alert
          variant={actionError.variant}
          action={
            <Button size="sm" variant="ghost" onClick={onClearActionError}>
              Dismiss
            </Button>
          }
        >
          {actionError.message}
        </Alert>
      ) : null}

      {loadError ? (
        <Alert
          variant="error"
          action={
            <Button size="sm" variant="secondary" onClick={() => void onRefresh()}>
              Retry
            </Button>
          }
        >
          {loadError}
        </Alert>
      ) : null}

      {isLoading ? (
        <div className={styles.loading}>
          <Spinner size="md" label="Loading watchlist" />
          <span>Loading your watchlist...</span>
        </div>
      ) : !loadError && entries.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>Your watchlist is empty</p>
          <p className={styles.emptyDescription}>
            Search the movie catalog or add a movie manually to start tracking what you want to watch.
          </p>
        </div>
      ) : !loadError && filteredEntries.length === 0 && hasActiveFilters ? (
        <div className={styles.noMatches}>
          <p className={styles.noMatchesTitle}>No movies match your current filters</p>
          <Button
            size="sm"
            variant="secondary"
            className={styles.clearButton}
            onClick={() => {
              setStatusFilter('all');
              setTextFilter('');
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className={styles.list}>
          {filteredEntries.map((entry) => (
            <WatchlistItemRow
              key={entry.id}
              entry={entry}
              isBusy={busyIds.has(entry.id)}
              isEditing={editingId === entry.id}
              onStartEdit={() => setEditingId(entry.id)}
              onCancelEdit={() => setEditingId(null)}
              onToggleStatus={handleToggleStatus}
              onSaveEdit={onUpdate}
              onLookupCover={onLookupCover}
              onRequestDelete={setPendingDelete}
            />
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete ? `Remove "${pendingDelete.title}"?` : 'Remove movie?'}
        description="This movie will be permanently removed from your watchlist."
        confirmLabel={
          pendingDelete && busyIds.has(pendingDelete.id) ? 'Removing...' : 'Remove'
        }
        isBusy={pendingDelete !== null && busyIds.has(pendingDelete.id)}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
