import styles from './WatchlistPage.module.css';
import { useCallback, useMemo, useState } from 'react';
import { Toast } from '../../../../components/ui/Toast/Toast';
import { ApiError } from '../../../../lib/http/apiError';
import { AddMovieDrawer } from '../../components/AddMovieDrawer/AddMovieDrawer';
import {
  AddMoviePanel,
  type AddMode,
  type AddMovieSharedProps,
} from '../../components/AddMoviePanel/AddMoviePanel';
import { WatchlistPanel } from '../../components/WatchlistPanel/WatchlistPanel';
import { useWatchlist } from '../../hooks/useWatchlist';
import { useMovieSearch } from '../../hooks/useMovieSearch';
import type { MovieSearchItem, UpdateWatchlistEntryRequest } from '../../model/types';

export function WatchlistPage() {
  const movieSearch = useMovieSearch();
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
  const [activeAddTab, setActiveAddTab] = useState<AddMode>('search');
  const [manualTitle, setManualTitle] = useState('');
  const [addingImdbIds, setAddingImdbIds] = useState<Set<string>>(() => new Set());
  const [searchAddError, setSearchAddError] = useState<string | null>(null);

  const trackedImdbIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of entries) {
      if (entry.imdbId) {
        ids.add(entry.imdbId);
      }
    }
    return ids;
  }, [entries]);

  const handleClearSearchAddError = useCallback(() => {
    setSearchAddError(null);
  }, []);

  const handleAddSearchResult = useCallback(
    async (item: MovieSearchItem) => {
      setSearchAddError(null);
      setAddingImdbIds((prev) => {
        const next = new Set(prev);
        next.add(item.imdbId);
        return next;
      });
      try {
        await addEntry({ title: item.title, imdbId: item.imdbId });
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401 && err.status !== 409) {
          setSearchAddError(err.message);
        }
      } finally {
        setAddingImdbIds((prev) => {
          const next = new Set(prev);
          next.delete(item.imdbId);
          return next;
        });
      }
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

  const addMovieProps: AddMovieSharedProps = {
    movieSearch,
    activeTab: activeAddTab,
    onActiveTabChange: setActiveAddTab,
    manualTitle,
    onManualTitleChange: setManualTitle,
    addingImdbIds,
    searchAddError,
    onClearSearchAddError: handleClearSearchAddError,
    trackedImdbIds,
    onAddSearchResult: handleAddSearchResult,
    onAddManual: handleAddManual,
  };

  return (
    <>
      <div className={styles.layout}>
        <div className={styles.addPanel}>
          <AddMoviePanel {...addMovieProps} />
        </div>
        <div className={styles.watchlist}>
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
        onClose={handleCloseAddDrawer}
        {...addMovieProps}
      />

      <Toast toast={toast} onDismiss={clearToast} />
    </>
  );
}
