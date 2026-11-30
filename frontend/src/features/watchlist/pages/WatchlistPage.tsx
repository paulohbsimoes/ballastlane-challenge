import { useCallback, useMemo, useState } from 'react';
import { Toast } from '../../../components/ui/Toast';
import { AddMovieDrawer } from '../components/AddMovieDrawer';
import { AddMoviePanel } from '../components/AddMoviePanel';
import { WatchlistPanel } from '../components/WatchlistPanel';
import { useWatchlist } from '../hooks/useWatchlist';
import type { MovieSearchItem, UpdateWatchlistEntryRequest } from '../model/types';

export function WatchlistPage() {
  const {
    entries,
    isLoading,
    loadError,
    actionError,
    toast,
    busyIds,
    refresh,
    addEntry,
    updateEntry,
    deleteEntry,
    clearActionError,
    clearToast,
  } = useWatchlist();

  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);

  const trackedImdbIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of entries) {
      if (entry.imdbId) {
        ids.add(entry.imdbId);
      }
    }
    return ids;
  }, [entries]);

  const handleAddSearchResult = useCallback(
    async (item: MovieSearchItem) => {
      await addEntry({ title: item.title, imdbId: item.imdbId });
    },
    [addEntry],
  );

  const handleAddManual = useCallback(
    async (title: string) => {
      await addEntry({ title });
    },
    [addEntry],
  );

  const handleUpdate = useCallback(
    async (id: string, request: UpdateWatchlistEntryRequest) => {
      await updateEntry(id, request);
    },
    [updateEntry],
  );

  const handleOpenAddDrawer = useCallback(() => {
    setIsAddDrawerOpen(true);
  }, []);

  const handleCloseAddDrawer = useCallback(() => {
    setIsAddDrawerOpen(false);
  }, []);

  return (
    <>
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="hidden lg:col-span-5 lg:block">
          <AddMoviePanel
            trackedImdbIds={trackedImdbIds}
            onAddSearchResult={handleAddSearchResult}
            onAddManual={handleAddManual}
          />
        </div>
        <div className="lg:col-span-7">
          <WatchlistPanel
            entries={entries}
            isLoading={isLoading}
            loadError={loadError}
            actionError={actionError}
            busyIds={busyIds}
            onRefresh={refresh}
            onUpdate={handleUpdate}
            onDelete={deleteEntry}
            onClearActionError={clearActionError}
            onOpenAddDrawer={handleOpenAddDrawer}
          />
        </div>
      </div>

      <AddMovieDrawer
        open={isAddDrawerOpen}
        trackedImdbIds={trackedImdbIds}
        onAddSearchResult={handleAddSearchResult}
        onAddManual={handleAddManual}
        onClose={handleCloseAddDrawer}
      />

      <Toast toast={toast} onDismiss={clearToast} />
    </>
  );
}
