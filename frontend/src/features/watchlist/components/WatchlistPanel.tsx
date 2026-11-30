import { useMemo, useState } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Input } from '../../../components/ui/Input';
import { Spinner } from '../../../components/ui/Spinner';
import type { WatchlistActionError } from '../hooks/useWatchlist';
import type {
  UpdateWatchlistEntryRequest,
  WatchlistEntry,
  WatchlistFilter,
} from '../model/types';
import { WatchlistItemRow } from './WatchlistItemRow';

interface WatchlistPanelProps {
  entries: WatchlistEntry[];
  isLoading: boolean;
  loadError: string | null;
  actionError: WatchlistActionError | null;
  busyIds: Set<string>;
  onRefresh: () => Promise<void>;
  onUpdate: (id: string, request: UpdateWatchlistEntryRequest) => Promise<void>;
  onDelete: (entry: WatchlistEntry) => Promise<void>;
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
      if (normalizedFilter && !entry.title.toLowerCase().includes(normalizedFilter)) {
        return false;
      }
      return true;
    });
  }, [entries, statusFilter, textFilter]);

  async function handleToggleStatus(entry: WatchlistEntry) {
    const nextStatus = entry.status === 'planned' ? 'watched' : 'planned';
    try {
      await onUpdate(entry.id, { title: entry.title, status: nextStatus });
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
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">My Watchlist</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {counts.total} total · {counts.planned} planned · {counts.watched} watched
          </p>
        </div>

        {onOpenAddDrawer ? (
          <Button size="sm" onClick={onOpenAddDrawer} className="shrink-0 lg:hidden">
            + Add movie
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {entries.length > 0 ? (
          <div className="flex-1">
            <Input
              label="Filter watchlist"
              hideLabel
              placeholder="Filter your movies by title..."
              value={textFilter}
              onChange={(event) => setTextFilter(event.target.value)}
            />
          </div>
        ) : null}

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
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
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-600">
          <Spinner size="md" label="Loading watchlist" />
          <span>Loading your watchlist...</span>
        </div>
      ) : !loadError && entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-800">Your watchlist is empty</p>
          <p className="mt-1 text-xs text-slate-500">
            Search the OMDb catalog or add a movie manually to start tracking what you want to watch.
          </p>
        </div>
      ) : !loadError && filteredEntries.length === 0 && hasActiveFilters ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800">No movies match your current filters</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            onClick={() => {
              setStatusFilter('all');
              setTextFilter('');
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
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
