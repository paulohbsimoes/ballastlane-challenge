import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../../lib/http/apiError';
import type { MovieCoverResponse, UpdateWatchlistEntryRequest, WatchlistEntry } from '../../model/types';
import { WatchlistItemRow } from './WatchlistItemRow';

const manualEntry: WatchlistEntry = {
  id: 'e1',
  title: 'Arrival',
  status: 'planned',
  imdbId: null,
  year: null,
  director: null,
  posterUrl: null,
};

const imdbEntry: WatchlistEntry = {
  id: 'e2',
  title: 'Inception',
  status: 'watched',
  imdbId: 'tt1375666',
  year: 2010,
  director: 'Christopher Nolan',
  posterUrl: 'https://example.com/inception.jpg',
};

describe('WatchlistItemRow', () => {
  it('supports Escape and Cancel in edit mode, and ignores Escape while busy', async () => {
    const user = userEvent.setup();
    const onCancelEdit = vi.fn();

    const { rerender } = render(
      <ul>
        <WatchlistItemRow
          entry={manualEntry}
          isBusy={false}
          isEditing
          onStartEdit={vi.fn()}
          onCancelEdit={onCancelEdit}
          onToggleStatus={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
          onRequestDelete={vi.fn()}
        />
      </ul>,
    );

    expect(screen.getByText('Manual entry')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onCancelEdit).toHaveBeenCalledTimes(1);

    screen.getByLabelText(/^title$/i).focus();
    await user.keyboard('{Escape}');
    expect(onCancelEdit).toHaveBeenCalledTimes(2);

    rerender(
      <ul>
        <WatchlistItemRow
          entry={imdbEntry}
          isBusy
          isEditing
          onStartEdit={vi.fn()}
          onCancelEdit={onCancelEdit}
          onToggleStatus={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
          onRequestDelete={vi.fn()}
        />
      </ul>,
    );

    expect(screen.getByText('IMDb ID: tt1375666 (immutable)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onCancelEdit).toHaveBeenCalledTimes(2);
  });

  it('validates edit fields, clears errors on change, and keeps form open when save fails', async () => {
    const user = userEvent.setup();
    const onCancelEdit = vi.fn();
    const onSaveEdit = vi
      .fn<(id: string, request: UpdateWatchlistEntryRequest) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError({ status: 500, title: 'Save failed' }));

    render(
      <ul>
        <WatchlistItemRow
          entry={manualEntry}
          isBusy={false}
          isEditing
          onStartEdit={vi.fn()}
          onCancelEdit={onCancelEdit}
          onToggleStatus={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={onSaveEdit}
          onLookupCover={vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null })}
          onRequestDelete={vi.fn()}
        />
      </ul>,
    );

    fireEvent.change(screen.getByLabelText(/^title$/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/^year$/i), { target: { value: '1700' } });
    fireEvent.change(screen.getByLabelText(/^director$/i), { target: { value: 'D'.repeat(201) } });
    fireEvent.change(screen.getByLabelText(/poster url/i), { target: { value: 'not-a-url' } });
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    expect(screen.getByText('Title is required.')).toBeInTheDocument();
    expect(screen.getByText(/year must be a whole number/i)).toBeInTheDocument();
    expect(screen.getByText(/director must be at most 200 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/poster url must be a valid http or https url/i)).toBeInTheDocument();
    expect(onSaveEdit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^title$/i), { target: { value: 'Arrival' } });
    fireEvent.change(screen.getByLabelText(/^year$/i), { target: { value: '2016' } });
    fireEvent.change(screen.getByLabelText(/^director$/i), { target: { value: 'Denis Villeneuve' } });
    fireEvent.change(screen.getByLabelText(/poster url/i), { target: { value: 'https://example.com/arrival.jpg' } });

    await user.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(onSaveEdit).toHaveBeenCalledTimes(1));
    expect(onCancelEdit).not.toHaveBeenCalled();
  });

  it('handles inline edit auto-fill match, no-match, unavailable error, 401 silence, and validation', async () => {
    const user = userEvent.setup();
    const onLookupCover = vi
      .fn<(title: string, year?: number | null) => Promise<MovieCoverResponse>>()
      .mockResolvedValueOnce({ posterUrl: null, year: null, director: null })
      .mockRejectedValueOnce(new ApiError({ status: 503, title: 'Unavailable' }))
      .mockRejectedValueOnce(new ApiError({ status: 401, title: 'Unauthorized' }))
      .mockResolvedValueOnce({
        posterUrl: 'https://example.com/arrival.jpg',
        year: 2016,
        director: 'Denis Villeneuve',
      });

    render(
      <ul>
        <WatchlistItemRow
          entry={manualEntry}
          isBusy={false}
          isEditing
          onStartEdit={vi.fn()}
          onCancelEdit={vi.fn()}
          onToggleStatus={vi.fn().mockResolvedValue(undefined)}
          onSaveEdit={vi.fn().mockResolvedValue(undefined)}
          onLookupCover={onLookupCover}
          onRequestDelete={vi.fn()}
        />
      </ul>,
    );

    // Invalid year prevents lookup
    await user.type(screen.getByLabelText(/^year$/i), '99');
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    expect(screen.getByText(/year must be a whole number/i)).toBeInTheDocument();
    expect(onLookupCover).not.toHaveBeenCalled();

    // Clear year -> no match notice, cleared by editing poster URL
    await user.clear(screen.getByLabelText(/^year$/i));
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    expect(await screen.findByText(/no matching movie details found/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/poster url/i), 'h');
    expect(screen.queryByText(/no matching movie details found/i)).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/poster url/i));

    // Error notice, cleared by editing title
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    expect(await screen.findByText(/auto-fill is currently unavailable/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^title$/i), '!');
    expect(screen.queryByText(/auto-fill is currently unavailable/i)).not.toBeInTheDocument();

    // 401 error stays silent
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    await waitFor(() => expect(onLookupCover).toHaveBeenCalledTimes(3));
    expect(screen.queryByText(/auto-fill is currently unavailable/i)).not.toBeInTheDocument();

    // Successful auto-fill populates empty fields
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/poster url/i)).toHaveValue('https://example.com/arrival.jpg');
    });
    expect(screen.getByLabelText(/^year$/i)).toHaveValue('2016');
    expect(screen.getByLabelText(/^director$/i)).toHaveValue('Denis Villeneuve');
  });
});
