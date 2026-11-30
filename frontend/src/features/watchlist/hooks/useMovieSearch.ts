import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../../lib/http/apiError';
import { useAuth } from '../../auth/state/useAuth';
import { createMovieSearchApi } from '../api/movieSearchApi';
import type { MovieSearchResponse } from '../model/types';
import { normalizeMovieTitle, validateMovieTitle } from '../model/validation';

export type MovieSearchErrorKind =
  | 'validation'
  | 'unavailable'
  | 'timeout'
  | 'provider'
  | 'network'
  | 'unknown';

export interface MovieSearchError {
  kind: MovieSearchErrorKind;
  message: string;
}

export type MovieSearchState = ReturnType<typeof useMovieSearch>;

export function useMovieSearch() {
  const { handleUnauthorized } = useAuth();
  const api = useMemo(() => createMovieSearchApi(handleUnauthorized), [handleUnauthorized]);

  const [queryInput, setQueryInput] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [results, setResults] = useState<MovieSearchResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<MovieSearchError | null>(null);

  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const search = useCallback(
    async (rawQuery: string, page = 1) => {
      const validationMessage = validateMovieTitle(rawQuery);
      if (validationMessage) {
        setError({ kind: 'validation', message: validationMessage });
        return;
      }

      const normalizedQuery = normalizeMovieTitle(rawQuery);
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      setIsSearching(true);
      setError(null);
      setLastQuery(normalizedQuery);

      try {
        const response = await api.search(normalizedQuery, page, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setResults(response);
      } catch (err) {
        if (err instanceof ApiError && (err.isAborted || err.status === 401)) {
          return;
        }

        setResults(null);
        if (err instanceof ApiError) {
          if (err.status === 503) {
            setError({
              kind: 'unavailable',
              message: 'Movie search is currently unavailable. You can still add movies manually.',
            });
          } else if (err.status === 504) {
            setError({
              kind: 'timeout',
              message: 'Movie search timed out. Try again or add the movie manually.',
            });
          } else if (err.status === 502) {
            setError({
              kind: 'provider',
              message: 'Movie search returned an unexpected response. Try again or add the movie manually.',
            });
          } else if (err.status === 400) {
            setError({
              kind: 'validation',
              message: err.firstFieldError('title') ?? err.firstFieldError('page') ?? err.message,
            });
          } else if (err.isNetworkError) {
            setError({
              kind: 'network',
              message: err.message,
            });
          } else {
            setError({ kind: 'unknown', message: err.message });
          }
        } else {
          setError({
            kind: 'unknown',
            message: 'Unable to search movies right now. Please try again.',
          });
        }
      } finally {
        if (controllerRef.current === controller) {
          setIsSearching(false);
        }
      }
    },
    [api],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearResults = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setResults(null);
    setError(null);
    setLastQuery('');
    setIsSearching(false);
  }, []);

  const lookupCover = useCallback(
    (rawTitle: string, year?: number | null) => api.lookupCover(normalizeMovieTitle(rawTitle), year),
    [api],
  );

  return {
    queryInput,
    setQueryInput,
    lastQuery,
    results,
    isSearching,
    error,
    search,
    lookupCover,
    clearError,
    clearResults,
  };
}
