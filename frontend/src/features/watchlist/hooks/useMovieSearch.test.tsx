import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../../auth/state/authContextObject';
import { tokenStorage } from '../../auth/state/tokenStorage';
import { useMovieSearch } from './useMovieSearch';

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

describe('useMovieSearch', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates query before fetching and clears errors with clearError', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { result } = renderHook(() => useMovieSearch(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.search('   ');
    });

    expect(result.current.error).toEqual({
      kind: 'validation',
      message: 'Title is required.',
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    act(() => {
      result.current.clearError();
    });
    expect(result.current.error).toBeNull();
  });

  it.each([
    [503, 'unavailable', /currently unavailable/i],
    [504, 'timeout', /timed out/i],
    [502, 'provider', /unexpected response/i],
    [500, 'unknown', /something went wrong/i],
  ] as const)('maps HTTP %i responses to %s search error', async (status, expectedKind, expectedMessage) => {
    tokenStorage.setToken('jwt');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status }));
    const { result } = renderHook(() => useMovieSearch(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.search('Matrix');
    });

    expect(result.current.results).toBeNull();
    expect(result.current.error?.kind).toBe(expectedKind);
    expect(result.current.error?.message).toMatch(expectedMessage);
  });

  it('maps 400 validation field errors (title, page, fallback) and network errors', async () => {
    tokenStorage.setToken('jwt');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { result } = renderHook(() => useMovieSearch(), { wrapper: createWrapper() });

    fetchSpy.mockResolvedValueOnce(
      jsonResponse(
        { status: 400, title: 'Bad Request', errors: { Title: ['Title too short.'] } },
        400,
        'application/problem+json',
      ),
    );
    await act(async () => {
      await result.current.search('A');
    });
    expect(result.current.error).toEqual({ kind: 'validation', message: 'Title too short.' });

    fetchSpy.mockResolvedValueOnce(
      jsonResponse(
        { status: 400, title: 'Bad Request', errors: { Page: ['Page out of range.'] } },
        400,
        'application/problem+json',
      ),
    );
    await act(async () => {
      await result.current.search('Matrix', 101);
    });
    expect(result.current.error).toEqual({ kind: 'validation', message: 'Page out of range.' });

    fetchSpy.mockResolvedValueOnce(
      jsonResponse({ status: 400, title: 'Invalid query.' }, 400, 'application/problem+json'),
    );
    await act(async () => {
      await result.current.search('Matrix');
    });
    expect(result.current.error).toEqual({ kind: 'validation', message: 'Invalid query.' });

    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await act(async () => {
      await result.current.search('Matrix');
    });
    expect(result.current.error?.kind).toBe('network');
  });

  it('suppresses error state on 401 and calls handleUnauthorized', async () => {
    tokenStorage.setToken('jwt');
    const handleUnauthorized = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));
    const { result } = renderHook(() => useMovieSearch(), {
      wrapper: createWrapper(handleUnauthorized),
    });

    await act(async () => {
      await result.current.search('Matrix');
    });

    expect(handleUnauthorized).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it('aborts in-flight search when a newer search starts or results are cleared', async () => {
    tokenStorage.setToken('jwt');
    const signals: Array<AbortSignal | null | undefined> = [];
    let rejectFirst!: (reason: unknown) => void;
    let resolveSecond!: (response: Response) => void;

    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      signals.push(init?.signal);
      if (signals.length === 1) {
        return new Promise<Response>((_resolve, reject) => {
          rejectFirst = reject;
        });
      }
      return new Promise<Response>((resolve) => {
        resolveSecond = resolve;
      });
    });

    const { result } = renderHook(() => useMovieSearch(), { wrapper: createWrapper() });

    let firstSearch!: Promise<void>;
    let secondSearch!: Promise<void>;
    act(() => {
      firstSearch = result.current.search('First');
    });
    expect(result.current.isSearching).toBe(true);

    act(() => {
      secondSearch = result.current.search('Second');
    });
    expect(signals[0]?.aborted).toBe(true);

    await act(async () => {
      rejectFirst(new DOMException('Aborted', 'AbortError'));
      await firstSearch;
    });
    expect(result.current.isSearching).toBe(true);
    expect(result.current.error).toBeNull();

    await act(async () => {
      resolveSecond(
        jsonResponse({
          items: [{ title: 'Second', imdbId: 'tt0000002', year: 2020, director: null, posterUrl: null }],
          page: 1,
          totalResults: 1,
        }),
      );
      await secondSearch;
    });

    await waitFor(() => {
      expect(result.current.results?.items[0]?.title).toBe('Second');
    });
    expect(result.current.isSearching).toBe(false);

    act(() => {
      result.current.clearResults();
    });
    expect(result.current.results).toBeNull();
    expect(result.current.lastQuery).toBe('');
  });

  it('sends title and optional year when calling lookupCover', async () => {
    tokenStorage.setToken('jwt');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ posterUrl: 'https://example.com/arrival.jpg', year: 2016, director: 'Denis Villeneuve' }),
    );
    const { result } = renderHook(() => useMovieSearch(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.lookupCover('  Arrival  ', 2016);
    });

    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/api/movies/cover?title=Arrival&year=2016');
  });
});
