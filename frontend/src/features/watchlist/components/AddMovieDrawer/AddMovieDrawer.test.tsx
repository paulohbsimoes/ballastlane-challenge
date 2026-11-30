import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MovieSearchState } from '../../hooks/useMovieSearch';
import { AddMovieDrawer } from './AddMovieDrawer';

function makeMovieSearch(): MovieSearchState {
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
  };
}

describe('AddMovieDrawer', () => {
  it('closes on backdrop click but stays open when clicking inside the dialog', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <AddMovieDrawer
        open
        onClose={onClose}
        movieSearch={makeMovieSearch()}
        activeTab="search"
        onActiveTabChange={vi.fn()}
        manualDraft={{ title: '', year: '', director: '', posterUrl: '' }}
        onManualDraftChange={vi.fn()}
        addingImdbIds={new Set()}
        searchAddError={null}
        onClearSearchAddError={vi.fn()}
        trackedImdbIds={new Set()}
        onAddSearchResult={vi.fn().mockResolvedValue(undefined)}
        onAddManual={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: /add movies/i });
    await user.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = dialog.parentElement!;
    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
