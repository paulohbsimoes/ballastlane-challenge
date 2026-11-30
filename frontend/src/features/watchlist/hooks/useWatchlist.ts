import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ToastMessage } from '../../../components/ui/Toast/Toast';
import { ApiError } from '../../../lib/http/apiError';
import { useAuth } from '../../auth/state/useAuth';
import { createWatchlistApi } from '../api/watchlistApi';
import type {
  AddWatchlistEntryRequest,
  UpdateWatchlistEntryRequest,
  WatchlistEntry,
} from '../model/types';
import { normalizeMovieTitle } from '../model/validation';

export interface WatchlistActionError {
  variant: 'warning' | 'error';
  message: string;
}

export function useWatchlist() {
  const { handleUnauthorized } = useAuth();
  const api = useMemo(() => createWatchlistApi(handleUnauthorized), [handleUnauthorized]);

  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<WatchlistActionError | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const toastIdRef = useRef(0);

  const showToast = useCallback((variant: 'success' | 'info', message: string) => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, variant, message });
  }, []);

  const setItemBusy = useCallback((id: string, busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const fetchEntries = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const list = await api.list(signal);
        if (signal?.aborted) {
          return;
        }
        setEntries(list);
        setLoadError(null);
      } catch (error) {
        if (error instanceof ApiError && (error.isAborted || error.status === 401)) {
          return;
        }
        setLoadError(
          error instanceof ApiError
            ? error.message
            : 'Unable to load your watchlist right now. Please try again.',
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [api],
  );

  useEffect(() => {
    const controller = new AbortController();
    api
      .list(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setEntries(list);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.isAborted || error.status === 401)) {
          return;
        }
        setLoadError(
          error instanceof ApiError
            ? error.message
            : 'Unable to load your watchlist right now. Please try again.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [api]);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    await fetchEntries();
  }, [fetchEntries]);

  const addEntry = useCallback(
    async (request: AddWatchlistEntryRequest): Promise<WatchlistEntry> => {
      setActionError(null);
      const normalizedTitle = normalizeMovieTitle(request.title);

      try {
        const created = await api.add({
          title: normalizedTitle,
          imdbId: request.imdbId ?? undefined,
          year: request.year ?? undefined,
          director: request.director ? request.director.trim() || undefined : undefined,
          posterUrl: request.posterUrl ?? undefined,
        });
        setEntries((prev) => [...prev, created]);
        showToast('success', `Added "${created.title}" to your watchlist.`);
        return created;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          showToast('info', 'This movie is already in your watchlist.');
          void fetchEntries();
        }
        throw error;
      }
    },
    [api, fetchEntries, showToast],
  );

  const updateEntry = useCallback(
    async (id: string, request: UpdateWatchlistEntryRequest): Promise<WatchlistEntry | null> => {
      setActionError(null);
      setItemBusy(id, true);

      try {
        const updated = await api.update(id, {
          title: normalizeMovieTitle(request.title),
          status: request.status,
          year: request.year ?? null,
          director: request.director ? request.director.trim() || null : null,
          posterUrl: request.posterUrl ? request.posterUrl.trim() || null : null,
        });
        setEntries((prev) => prev.map((entry) => (entry.id === id ? updated : entry)));
        return updated;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          setEntries((prev) => prev.filter((entry) => entry.id !== id));
          setActionError({
            variant: 'warning',
            message: 'This movie is no longer in your watchlist.',
          });
          void fetchEntries();
          return null;
        }
        if (error instanceof ApiError && error.status !== 401) {
          setActionError({
            variant: 'error',
            message:
              error.firstFieldError('title') ??
              error.firstFieldError('status') ??
              error.firstFieldError('year') ??
              error.firstFieldError('director') ??
              error.firstFieldError('posterUrl') ??
              error.message,
          });
        }
        throw error;
      } finally {
        setItemBusy(id, false);
      }
    },
    [api, fetchEntries, setItemBusy],
  );

  const deleteEntry = useCallback(
    async (entry: WatchlistEntry): Promise<void> => {
      setActionError(null);
      setItemBusy(entry.id, true);

      try {
        await api.remove(entry.id);
        setEntries((prev) => prev.filter((item) => item.id !== entry.id));
        showToast('info', `Removed "${entry.title}" from your watchlist.`);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          setEntries((prev) => prev.filter((item) => item.id !== entry.id));
          setActionError({
            variant: 'warning',
            message: 'This movie is no longer in your watchlist.',
          });
          return;
        }
        if (error instanceof ApiError && error.status !== 401) {
          setActionError({
            variant: 'error',
            message: error.message,
          });
        }
        throw error;
      } finally {
        setItemBusy(entry.id, false);
      }
    },
    [api, setItemBusy, showToast],
  );

  const clearActionError = useCallback(() => {
    setActionError(null);
  }, []);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  return {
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
  };
}
