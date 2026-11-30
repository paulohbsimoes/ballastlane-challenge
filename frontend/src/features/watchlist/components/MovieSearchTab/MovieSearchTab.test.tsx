import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MovieSearchState } from '../../hooks/useMovieSearch';
import { MovieSearchTab } from './MovieSearchTab';

function makeMovieSearch(overrides: Partial<MovieSearchState> = {}): MovieSearchState {
  return {
    queryInput: '',
    setQueryInput: vi.fn(),
    lastQuery: '',
    results: null,
    isSearching: false,
    error: null,
    search: vi.fn().mockResolvedValue(undefined),
    lookupCover: vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null }),
    clearError: vi.fn(),
    clearResults: vi.fn(),
    ...overrides,
  };
}

describe('MovieSearchTab', () => {
  it('displays validation error and clears it when typing', async () => {
    const user = userEvent.setup();
    const movieSearch = makeMovieSearch({
      error: { kind: 'validation', message: 'Title is required.' },
    });

    render(
      <MovieSearchTab
        movieSearch={movieSearch}
        trackedImdbIds={new Set()}
        addingImdbIds={new Set()}
        addError={null}
        onClearAddError={vi.fn()}
        onAddResult={vi.fn().mockResolvedValue(undefined)}
        onSwitchToManual={vi.fn()}
      />,
    );

    expect(screen.getByText('Title is required.')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: /search movies/i }), 'D');
    expect(movieSearch.clearError).toHaveBeenCalledTimes(1);
  });

  it('shows Retry and Switch to Manual Add actions for retryable search errors', async () => {
    const user = userEvent.setup();
    const onSwitchToManual = vi.fn();
    const movieSearch = makeMovieSearch({
      queryInput: '   ',
      lastQuery: 'Interstellar',
      error: { kind: 'timeout', message: 'Movie search timed out.' },
    });

    render(
      <MovieSearchTab
        movieSearch={movieSearch}
        trackedImdbIds={new Set()}
        addingImdbIds={new Set()}
        addError="Could not add movie."
        onClearAddError={vi.fn()}
        onAddResult={vi.fn().mockResolvedValue(undefined)}
        onSwitchToManual={onSwitchToManual}
      />,
    );

    expect(screen.getByText('Could not add movie.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^retry$/i }));
    expect(movieSearch.search).toHaveBeenCalledWith('Interstellar', 1);

    await user.click(screen.getByRole('button', { name: /switch to manual add/i }));
    expect(onSwitchToManual).toHaveBeenCalledWith('Interstellar');
  });

  it('supports Previous pagination button on page > 1', async () => {
    const user = userEvent.setup();
    const movieSearch = makeMovieSearch({
      queryInput: 'Matrix',
      lastQuery: 'Matrix',
      results: {
        items: [{ title: 'The Matrix Reloaded', imdbId: 'tt0234215', year: 2003, director: null, posterUrl: null }],
        page: 2,
        totalResults: 20,
      },
    });

    render(
      <MovieSearchTab
        movieSearch={movieSearch}
        trackedImdbIds={new Set()}
        addingImdbIds={new Set()}
        addError={null}
        onClearAddError={vi.fn()}
        onAddResult={vi.fn().mockResolvedValue(undefined)}
        onSwitchToManual={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(movieSearch.search).toHaveBeenCalledWith('Matrix', 1);
  });
});
