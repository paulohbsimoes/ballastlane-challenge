import styles from './MovieSearchTab.module.css';
import type { FormEvent } from 'react';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Badge } from '../../../../components/ui/Badge/Badge';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { Spinner } from '../../../../components/ui/Spinner/Spinner';
import type { MovieSearchState } from '../../hooks/useMovieSearch';
import type { MovieSearchItem } from '../../model/types';
import { MoviePoster } from '../MoviePoster/MoviePoster';

const PAGE_SIZE = 10;
const MAX_PAGE = 100;

interface MovieSearchTabProps {
  movieSearch: MovieSearchState;
  trackedImdbIds: Set<string>;
  addingImdbIds: Set<string>;
  addError: string | null;
  onClearAddError: () => void;
  onAddResult: (item: MovieSearchItem) => Promise<void>;
  onSwitchToManual: (prefillTitle: string) => void;
}

export function MovieSearchTab({
  movieSearch,
  trackedImdbIds,
  addingImdbIds,
  addError,
  onClearAddError,
  onAddResult,
  onSwitchToManual,
}: MovieSearchTabProps) {
  const { queryInput, setQueryInput, lastQuery, results, isSearching, error, search, clearError, clearResults } =
    movieSearch;

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onClearAddError();
    await search(queryInput, 1);
  }

  const totalPages = results
    ? Math.min(MAX_PAGE, Math.max(1, Math.ceil(results.totalResults / PAGE_SIZE)))
    : 0;
  const startIndex = results && results.items.length > 0 ? (results.page - 1) * PAGE_SIZE + 1 : 0;
  const endIndex = results ? startIndex + results.items.length - 1 : 0;

  return (
    <div className={styles.content}>
      <form role="search" aria-label="Search catalog" onSubmit={(event) => void handleSearchSubmit(event)} noValidate className={styles.form}>
        <div className={styles.searchField}>
          <Input
            label="Search movies"
            type="search"
            name="title"
            required
            hideLabel
            placeholder="Search movies by title (e.g. Matrix)"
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
        <Button type="submit" isLoading={isSearching} className={styles.searchButton}>
          {isSearching ? 'Searching' : 'Search'}
        </Button>
      </form>

      {addError ? <Alert variant="error">{addError}</Alert> : null}

      {error && error.kind !== 'validation' ? (
        <Alert
          variant={error.kind === 'unavailable' ? 'warning' : 'error'}
          action={
            <div className={styles.errorActions}>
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
        <div className={styles.loading}>
          <Spinner size="sm" label="Searching movies" />
          <span>Searching movie catalog...</span>
        </div>
      ) : null}

      {results && results.items.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>
            No movies found for &ldquo;{lastQuery}&rdquo;.
          </p>
          <p className={styles.emptyDescription}>
            Try another title or add it directly as a manual entry.
          </p>
          <Button
            size="sm"
            variant="secondary"
            className={styles.manualButton}
            onClick={() => onSwitchToManual(lastQuery)}
          >
            {`Add "${lastQuery}" manually`}
          </Button>
        </div>
      ) : null}

      {results && results.items.length > 0 ? (
        <div className={styles.results}>
          <div className={styles.summary}>
            <span>
              Showing {startIndex}–{endIndex} of {results.totalResults}
            </span>
            <div className={styles.paginationActions}>
              <span>
                Page {results.page} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Clear search results"
                onClick={() => {
                  onClearAddError();
                  clearResults();
                  setQueryInput('');
                }}
                className={styles.refreshButton}
              >
                Clear
              </button>
            </div>
          </div>

          <ul className={styles.list}>
            {results.items.map((item) => {
              const isTracked = trackedImdbIds.has(item.imdbId);
              const isAdding = addingImdbIds.has(item.imdbId);
              const subtitleParts: string[] = [];
              if (item.year !== null) {
                subtitleParts.push(String(item.year));
              }
              if (item.director) {
                subtitleParts.push(`Directed by ${item.director}`);
              }

              return (
                <li
                  key={item.imdbId}
                  className={styles.result}
                >
                  <MoviePoster
                    posterUrl={item.posterUrl}
                    title={item.title}
                    subtitle={subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined}
                  />
                  <div className={styles.details}>
                    <p className={styles.title}>{item.title}</p>
                    {subtitleParts.length > 0 ? (
                      <p className={styles.subtitle}>{subtitleParts.join(' · ')}</p>
                    ) : null}
                    <div className={styles.metadata}>
                      <a
                        href={`https://www.imdb.com/title/${item.imdbId}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.imdbLink}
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
                    onClick={() => void onAddResult(item)}
                  >
                    {isTracked ? 'In Watchlist' : isAdding ? 'Adding' : 'Add'}
                  </Button>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 ? (
            <nav aria-label="Catalog pagination" className={styles.pagination}>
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
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
