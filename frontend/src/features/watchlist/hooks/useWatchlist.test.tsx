import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../../auth/state/authContextObject';
import { tokenStorage } from '../../auth/state/tokenStorage';
import type { WatchlistEntry } from '../model/types';
import { useWatchlist } from './useWatchlist';

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

function createWrapper(handleUnauthorized = vi.fn()) {
  const authValue: AuthContextValue = {
    status: 'authenticated',
    user: { id: 'u1', email: 'viewer@example.com' },
    notice: null,
    bootstrapError: null,
    login: vi.fn().mockResolvedValue(undefined),
    register: vi.fn().mockResolvedValue({ autoSignedIn: true }),
    logout: vi.fn(),
    handleUnauthorized,
    retryBootstrap: vi.fn().mockResolvedValue(undefined),
    clearNotice: vi.fn(),
  };

  return function Wrapper({ children }: { children: ReactNode }) {
    return <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>;
  };
}

const sampleEntry: WatchlistEntry = {
  id: 'e1',
  title: 'Inception',
  status: 'planned',
  imdbId: 'tt1375666',
  year: 2010,
  director: 'Christopher Nolan',
  posterUrl: 'https://example.com/inception.jpg',
};

describe('useWatchlist', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sets loadError on initial failure and recovers on refresh', async () => {
    tokenStorage.setToken('jwt');
    let attempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response(null, { status: 503 });
      }
      return jsonResponse([sampleEntry]);
    });

    const { result } = renderHook(() => useWatchlist(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.loadError).toBe('The service is temporarily unavailable.');

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.loadError).toBeNull();
    expect(result.current.entries).toEqual([sampleEntry]);
  });

  it('handles 401 during initial load without showing loadError', async () => {
    tokenStorage.setToken('jwt');
    const handleUnauthorized = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));

    const { result } = renderHook(() => useWatchlist(), {
      wrapper: createWrapper(handleUnauthorized),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(handleUnauthorized).toHaveBeenCalledTimes(1);
    expect(result.current.loadError).toBeNull();
  });

  it('shows duplicate info toast and refetches on addEntry 409, and clears toast', async () => {
    tokenStorage.setToken('jwt');
    let listCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        listCalls += 1;
        return jsonResponse([sampleEntry]);
      }
      return jsonResponse(
        { status: 409, title: 'Conflict', detail: 'Already exists.' },
        409,
        'application/problem+json',
      );
    });

    const { result } = renderHook(() => useWatchlist(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await expect(
        result.current.addEntry({ title: 'Inception', imdbId: 'tt1375666', director: '   ' }),
      ).rejects.toThrow();
    });

    expect(result.current.toast?.variant).toBe('info');
    expect(result.current.toast?.message).toBe('This movie is already in your watchlist.');
    await waitFor(() => expect(listCalls).toBe(2));

    act(() => {
      result.current.clearToast();
    });
    expect(result.current.toast).toBeNull();
  });

  it('handles updateEntry 404 stale removal and 400 field error messages', async () => {
    tokenStorage.setToken('jwt');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce(jsonResponse([sampleEntry]));

    const { result } = renderHook(() => useWatchlist(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.entries).toHaveLength(1));

    fetchSpy.mockResolvedValueOnce(
      jsonResponse(
        { status: 400, title: 'Validation failed', errors: { posterUrl: ['Poster URL is invalid.'] } },
        400,
        'application/problem+json',
      ),
    );
    await act(async () => {
      await expect(
        result.current.updateEntry('e1', {
          title: 'Inception',
          status: 'planned',
          year: 2010,
          director: '   ',
          posterUrl: 'ftp://bad',
        }),
      ).rejects.toThrow();
    });

    expect(result.current.actionError).toEqual({
      variant: 'error',
      message: 'Poster URL is invalid.',
    });

    act(() => {
      result.current.clearActionError();
    });
    expect(result.current.actionError).toBeNull();

    // 404 stale removal returns null, sets warning, and refetches
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 404 }));
    fetchSpy.mockResolvedValueOnce(jsonResponse([]));

    let updatedResult: WatchlistEntry | null = sampleEntry;
    await act(async () => {
      updatedResult = await result.current.updateEntry('e1', {
        title: 'Inception',
        status: 'watched',
      });
    });

    expect(updatedResult).toBeNull();
    expect(result.current.entries).toEqual([]);
    expect(result.current.actionError).toEqual({
      variant: 'warning',
      message: 'This movie is no longer in your watchlist.',
    });
  });

  it('handles deleteEntry 404 warning and 500 error', async () => {
    tokenStorage.setToken('jwt');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce(jsonResponse([sampleEntry]));

    const { result } = renderHook(() => useWatchlist(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.entries).toHaveLength(1));

    // 500 sets error actionError and rethrows
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await act(async () => {
      await expect(result.current.deleteEntry(sampleEntry)).rejects.toThrow();
    });

    expect(result.current.actionError).toEqual({
      variant: 'error',
      message: 'Something went wrong. Please try again.',
    });
    expect(result.current.entries).toHaveLength(1);

    // 404 removes stale entry and sets warning without throwing
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await act(async () => {
      await result.current.deleteEntry(sampleEntry);
    });

    expect(result.current.entries).toEqual([]);
    expect(result.current.actionError).toEqual({
      variant: 'warning',
      message: 'This movie is no longer in your watchlist.',
    });
  });

  it('handles refresh failure cleanly when server returns an error', async () => {
    tokenStorage.setToken('jwt');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce(jsonResponse([sampleEntry]));

    const { result } = renderHook(() => useWatchlist(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.loadError).toBe('Something went wrong. Please try again.');
    expect(result.current.isLoading).toBe(false);
  });
});
