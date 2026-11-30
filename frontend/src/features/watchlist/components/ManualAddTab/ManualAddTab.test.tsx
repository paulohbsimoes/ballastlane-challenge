import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../../lib/http/apiError';
import type { MovieCoverResponse } from '../../model/types';
import { ManualAddTab, type ManualAddPayload, type ManualMovieDraft } from './ManualAddTab';

interface HarnessProps {
  initialDraft?: Partial<ManualMovieDraft>;
  onAdd?: (payload: ManualAddPayload) => Promise<void>;
  onLookupCover?: (title: string, year?: number | null) => Promise<MovieCoverResponse>;
}

function ManualAddHarness({
  initialDraft,
  onAdd = vi.fn().mockResolvedValue(undefined),
  onLookupCover = vi.fn().mockResolvedValue({ posterUrl: null, year: null, director: null }),
}: HarnessProps) {
  const [draft, setDraft] = useState<ManualMovieDraft>({
    title: '',
    year: '',
    director: '',
    posterUrl: '',
    ...initialDraft,
  });

  return (
    <ManualAddTab
      draft={draft}
      onDraftChange={setDraft}
      onAdd={onAdd}
      onLookupCover={onLookupCover}
    />
  );
}

describe('ManualAddTab', () => {
  it('validates fields on submit, clears errors on change, and shows character count above 160 chars', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue(undefined);

    render(
      <ManualAddHarness
        initialDraft={{
          title: '   ',
          year: '1700',
          director: 'D'.repeat(201),
          posterUrl: 'ftp://invalid.example.com/poster.jpg',
        }}
        onAdd={onAdd}
      />,
    );

    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    expect(screen.getByText('Title is required.')).toBeInTheDocument();
    expect(screen.getByText(/year must be a whole number/i)).toBeInTheDocument();
    expect(screen.getByText(/director must be at most 200 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/poster url must be a valid http or https url/i)).toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();

    const titleInput = screen.getByLabelText(/movie title/i);
    fireEvent.change(titleInput, { target: { value: 'A'.repeat(165) } });
    expect(screen.queryByText('Title is required.')).not.toBeInTheDocument();
    expect(screen.getByText('165/200 characters')).toBeInTheDocument();

    const yearInput = screen.getByLabelText(/year/i);
    fireEvent.change(yearInput, { target: { value: '2020' } });
    expect(screen.queryByText(/year must be a whole number/i)).not.toBeInTheDocument();

    const directorInput = screen.getByLabelText(/director/i);
    fireEvent.change(directorInput, { target: { value: 'Christopher Nolan' } });
    expect(screen.queryByText(/director must be at most 200 characters/i)).not.toBeInTheDocument();

    const posterInput = screen.getByLabelText(/poster url/i);
    fireEvent.change(posterInput, { target: { value: 'https://example.com/poster.jpg' } });
    expect(screen.queryByText(/poster url must be a valid http or https url/i)).not.toBeInTheDocument();
  });

  it('handles auto-fill validation, no-match notice, unavailable error, 401 silence, and preserving typed values', async () => {
    const user = userEvent.setup();
    const onLookupCover = vi
      .fn<(title: string, year?: number | null) => Promise<MovieCoverResponse>>()
      .mockResolvedValueOnce({ posterUrl: null, year: null, director: null })
      .mockRejectedValueOnce(new ApiError({ status: 503, title: 'Unavailable' }))
      .mockRejectedValueOnce(new ApiError({ status: 401, title: 'Unauthorized' }))
      .mockResolvedValueOnce({
        posterUrl: 'https://example.com/auto.jpg',
        year: 2016,
        director: 'Auto Director',
      });

    render(
      <ManualAddHarness
        initialDraft={{
          title: 'Arrival',
          year: '1700',
          director: 'Existing Director',
          posterUrl: '',
        }}
        onLookupCover={onLookupCover}
      />,
    );

    // Invalid year blocks lookup
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    expect(screen.getByText(/year must be a whole number/i)).toBeInTheDocument();
    expect(onLookupCover).not.toHaveBeenCalled();

    // Clear year -> lookup returns no match
    await user.clear(screen.getByLabelText(/year/i));
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    expect(await screen.findByText(/no matching movie details found/i)).toBeInTheDocument();

    // Typing poster URL clears lookup notice
    await user.type(screen.getByLabelText(/poster url/i), 'h');
    expect(screen.queryByText(/no matching movie details found/i)).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/poster url/i));

    // Lookup fails with 503 -> shows unavailable notice, cleared when editing title
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    expect(await screen.findByText(/auto-fill is currently unavailable/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/movie title/i), '!');
    expect(screen.queryByText(/auto-fill is currently unavailable/i)).not.toBeInTheDocument();

    // Lookup fails with 401 -> no notice rendered
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    await waitFor(() => expect(onLookupCover).toHaveBeenCalledTimes(3));
    expect(screen.queryByText(/auto-fill is currently unavailable/i)).not.toBeInTheDocument();

    // Lookup succeeds -> fills empty posterUrl & year while preserving existing director
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/poster url/i)).toHaveValue('https://example.com/auto.jpg');
    });
    expect(screen.getByLabelText(/year/i)).toHaveValue('2016');
    expect(screen.getByLabelText(/director/i)).toHaveValue('Existing Director');
  });

  it('maps API field errors, general API errors, 401 silence, and unexpected errors on submit', async () => {
    const user = userEvent.setup();
    const onAdd = vi
      .fn<(payload: ManualAddPayload) => Promise<void>>()
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          title: 'Validation error',
          fieldErrors: {
            title: ['Server title error.'],
            year: ['Server year error.'],
            director: ['Server director error.'],
            posterurl: ['Server poster error.'],
          },
        }),
      )
      .mockRejectedValueOnce(new ApiError({ status: 500, title: 'Server exploded.' }))
      .mockRejectedValueOnce(new ApiError({ status: 401, title: 'Unauthorized' }))
      .mockRejectedValueOnce(new Error('unexpected'));

    render(<ManualAddHarness initialDraft={{ title: 'Arrival' }} onAdd={onAdd} />);

    // Field errors from API
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    expect(await screen.findByText('Server title error.')).toBeInTheDocument();
    expect(screen.getByText('Server year error.')).toBeInTheDocument();
    expect(screen.getByText('Server director error.')).toBeInTheDocument();
    expect(screen.getByText('Server poster error.')).toBeInTheDocument();

    // General API error
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Server exploded.');

    // 401 suppresses inline submit error
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Unexpected non-ApiError
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to add movie right now. Please try again.');
  });
});
