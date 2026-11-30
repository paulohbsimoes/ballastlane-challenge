import { useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Spinner } from '../../../components/ui/Spinner';
import { ApiError } from '../../../lib/http/apiError';
import { useMovieSearch } from '../hooks/useMovieSearch';
import type { MovieSearchItem } from '../model/types';

const PAGE_SIZE = 10;
const MAX_PAGE = 100;

interface MovieSearchTabProps {
  trackedImdbIds: Set<string>;
  onAddResult: (item: MovieSearchItem) => Promise<void>;
  onSwitchToManual: (prefillTitle: string) => void;
}

export function MovieSearchTab({
  trackedImdbIds,
  onAddResult,
  onSwitchToManual,
}: MovieSearchTabProps) {
  const { lastQuery, results, isSearching, error, search, clearError, clearResults } =
    useMovieSearch();
  const [queryInput, setQueryInput] = useState('');
  const [addingImdbId, setAddingImdbId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddError(null);
    await search(queryInput, 1);
  }

  async function handleAdd(item: MovieSearchItem) {
    setAddError(null);
    setAddingImdbId(item.imdbId);
    try {
      await onAddResult(item);
    } catch (err) {
      if (err instanceof ApiError && err.status !== 401 && err.status !== 409) {
        setAddError(err.message);
      }
    } finally {
      setAddingImdbId(null);
    }
  }

  const totalPages = results
    ? Math.min(MAX_PAGE, Math.max(1, Math.ceil(results.totalResults / PAGE_SIZE)))
    : 0;
  const startIndex = results && results.items.length > 0 ? (results.page - 1) * PAGE_SIZE + 1 : 0;
  const endIndex = results ? startIndex + results.items.length - 1 : 0;

  return (
    <div className="space-y-4">
      <form onSubmit={(event) => void handleSearchSubmit(event)} noValidate className="flex items-start gap-2">
        <div className="flex-1">
          <Input
            label="Search movies"
            hideLabel
            placeholder="Search OMDb by title (e.g. Matrix)"
            value={queryInput}
            error={error?.kind === 'validation' ? error.message : undefined}
            onChange={(event) => {
              setQueryInput(event.target.value);
              if (error?.kind === 'validation') {
                clearError();
              }
            }}
          />
        </div>
        <Button type="submit" isLoading={isSearching} className="shrink-0">
          {isSearching ? 'Searching' : 'Search'}
        </Button>
      </form>

      {addError ? <Alert variant="error">{addError}</Alert> : null}

      {error && error.kind !== 'validation' ? (
        <Alert
          variant={error.kind === 'unavailable' ? 'warning' : 'error'}
          action={
            <div className="flex flex-wrap gap-2">
              {error.kind !== 'unavailable' && lastQuery ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void search(lastQuery, results?.page ?? 1)}
                >
                  Retry
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onSwitchToManual(queryInput.trim() || lastQuery)}
              >
                Switch to Manual Add
              </Button>
            </div>
          }
        >
          {error.message}
        </Alert>
      ) : null}

      {isSearching && !results ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-8 text-sm text-slate-600">
          <Spinner size="sm" label="Searching movies" />
          <span>Searching OMDb catalog...</span>
        </div>
      ) : null}

      {results && results.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
          <p className="text-sm font-medium text-slate-800">
            No movies found for &ldquo;{lastQuery}&rdquo;.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try another title or add it directly as a manual entry.
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            onClick={() => onSwitchToManual(lastQuery)}
          >
            {`Add "${lastQuery}" manually`}
          </Button>
        </div>
      ) : null}

      {results && results.items.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Showing {startIndex}–{endIndex} of {results.totalResults}
            </span>
            <div className="flex items-center gap-2">
              <span>
                Page {results.page} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Clear search results"
                onClick={() => {
                  clearResults();
                  setQueryInput('');
                }}
                className="cursor-pointer font-medium text-indigo-600 hover:text-indigo-500"
              >
                Clear
              </button>
            </div>
          </div>

          <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {results.items.map((item) => {
              const isTracked = trackedImdbIds.has(item.imdbId);
              const isAdding = addingImdbId === item.imdbId;

              return (
                <li
                  key={item.imdbId}
                  className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <a
                        href={`https://www.imdb.com/title/${item.imdbId}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center"
                      >
                        <Badge variant="imdb">{item.imdbId}</Badge>
                      </a>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={isTracked ? 'secondary' : 'primary'}
                    disabled={isTracked || isAdding}
                    isLoading={isAdding}
                    onClick={() => void handleAdd(item)}
                  >
                    {isTracked ? 'In Watchlist' : isAdding ? 'Adding' : 'Add'}
                  </Button>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between pt-1">
              <Button
                size="sm"
                variant="secondary"
                disabled={results.page <= 1 || isSearching}
                onClick={() => void search(lastQuery, results.page - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={results.page >= totalPages || isSearching}
                onClick={() => void search(lastQuery, results.page + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
