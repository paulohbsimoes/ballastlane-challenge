import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { WatchlistEntry } from '../../model/types';
import { WatchlistPanel } from './WatchlistPanel';

const entries: WatchlistEntry[] = [
  {
    id: 'e1',
    title: 'Inception',
    status: 'planned',
    imdbId: 'tt1375666',
    year: 2010,
    director: 'Christopher Nolan',
    posterUrl: null,
  },
  {
    id: 'e2',
    title: 'Spirited Away',
    status: 'watched',
    imdbId: null,
    year: 2001,
    director: 'Hayao Miyazaki',
    posterUrl: null,
  },
];

describe('WatchlistPanel', () => {
  it('renders loading, loadError with Retry, and actionError with Dismiss', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onClearActionError = vi.fn();

    const { rerender } = render(
      <WatchlistPanel
        entries={[]}
        isLoading
        loadError={null}
        actionError={null}
        busyIds={new Set()}
        onRefresh={onRefresh}
        onUpdate={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn().mockResolvedValue(undefined)}
        onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
        onClearActionError={onClearActionError}
      />,
    );

    expect(screen.getByText(/loading your watchlist/i)).toBeInTheDocument();

    rerender(
      <WatchlistPanel
        entries={entries}
        isLoading={false}
        loadError="Failed to load watchlist."
        actionError={{ variant: 'warning', message: 'Movie was already removed.' }}
        busyIds={new Set()}
        onRefresh={onRefresh}
        onUpdate={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn().mockResolvedValue(undefined)}
        onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
        onClearActionError={onClearActionError}
      />,
    );

    expect(screen.getByText('Failed to load watchlist.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    expect(screen.getByText('Movie was already removed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(onClearActionError).toHaveBeenCalledTimes(1);
  });

  it('filters by status and text and resets via Clear filters', async () => {
    const user = userEvent.setup();

    render(
      <WatchlistPanel
        entries={entries}
        isLoading={false}
        loadError={null}
        actionError={null}
        busyIds={new Set()}
        onRefresh={vi.fn().mockResolvedValue(undefined)}
        onUpdate={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn().mockResolvedValue(undefined)}
        onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
        onClearActionError={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /watched \(1\)/i }));
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();
    expect(screen.queryByText('Inception')).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: /filter watchlist/i }), 'Nolan');
    expect(screen.getByText(/no movies match your current filters/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(screen.getByText('Inception')).toBeInTheDocument();
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();
  });

  it('handles status toggle failure, delete cancel, delete failure, and deleting an entry closes dialog', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockRejectedValue(new Error('update failed'));
    const onDelete = vi.fn().mockRejectedValueOnce(new Error('delete failed')).mockResolvedValueOnce(undefined);

    render(
      <WatchlistPanel
        entries={entries}
        isLoading={false}
        loadError={null}
        actionError={null}
        busyIds={new Set()}
        onRefresh={vi.fn().mockResolvedValue(undefined)}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
        onClearActionError={vi.fn()}
      />,
    );

    // Status toggle error is caught cleanly
    await user.click(screen.getByRole('button', { name: /mark inception as watched/i }));
    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Cancel delete closes dialog without calling onDelete
    await user.click(screen.getByRole('button', { name: /remove inception/i }));
    expect(screen.getByRole('dialog', { name: /remove "inception"\?/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();

    // Failed delete closes confirmation dialog cleanly
    await user.click(screen.getByRole('button', { name: /remove inception/i }));
    await user.click(screen.getByRole('button', { name: /^remove$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
