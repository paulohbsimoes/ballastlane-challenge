import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/router';
import { AuthProvider } from '../auth/state/AuthContext';
import { tokenStorage } from '../auth/state/tokenStorage';
import type { WatchlistEntry } from './model/types';

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

function renderWatchlistApp() {
  tokenStorage.setToken('valid-jwt');
  return render(
    <MemoryRouter initialEntries={['/watchlist']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('watchlist and movie search flows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([false, true])('keeps the catalog across mobile/desktop changes (request pending: %s)', async (pending) => {
    const user = userEvent.setup();
    const viewport = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', vi.fn(() => viewport));
    let resolveSecondPage!: (response: Response) => void;
    const secondPage = new Promise<Response>((resolve) => { resolveSecondPage = resolve; });
    let searchSignal: AbortSignal | null | undefined;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist')) return jsonResponse([]);
      if (url.includes('/api/movies/search')) {
        if (url.includes('page=2')) {
          searchSignal = init?.signal;
          return secondPage;
        }
        return jsonResponse({
          items: [{ title: 'The Matrix', imdbId: 'tt0133093', year: 1999, director: 'Lana Wachowski', posterUrl: null }], page: 1, totalResults: 12,
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);
    await user.click(screen.getByRole('button', { name: /\+ add movie/i }));
    expect(screen.getAllByRole('search', { name: 'Search catalog' })).toHaveLength(1);
    const mobile = within(screen.getByRole('dialog', { name: /add movies/i }));
    await user.type(mobile.getByLabelText(/search movies/i), 'Matrix');
    await user.click(mobile.getByRole('button', { name: /^search$/i }));
    await mobile.findByText('The Matrix');
    await user.click(mobile.getByRole('button', { name: /next/i }));

    const completeSearch = async () => {
      await act(async () => {
        resolveSecondPage(jsonResponse({
          items: [{ title: 'The Matrix Revolutions', imdbId: 'tt0242653', year: 2003, director: 'Lana Wachowski', posterUrl: null }],
          page: 2, totalResults: 12,
        }));
      });
    };
    if (!pending) await completeSearch();

    act(() => {
      viewport.matches = true;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(searchSignal?.aborted).toBe(false);
    if (pending) await completeSearch();

    expect(await screen.findByText('The Matrix Revolutions')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByLabelText(/search movies/i)).toHaveValue('Matrix');

    act(() => {
      viewport.matches = false;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
    });
    const autoOpened = within(screen.getByRole('dialog', { name: /add movies/i }));
    expect(autoOpened.getByLabelText(/search movies/i)).toHaveValue('Matrix');
    expect(autoOpened.getByText('The Matrix Revolutions')).toBeInTheDocument();
    expect(autoOpened.getByText('Page 2 of 2')).toBeInTheDocument();

    await user.click(autoOpened.getByRole('button', { name: /done/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+ add movie/i }));
    const reopened = within(screen.getByRole('dialog', { name: /add movies/i }));
    expect(reopened.getByLabelText(/search movies/i)).toHaveValue('Matrix');
    expect(reopened.getByText('The Matrix Revolutions')).toBeInTheDocument();
    expect(reopened.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(fetchSpy.mock.calls.filter(([url]) => String(url).includes('/api/movies/search'))).toHaveLength(2);
  });

  it('auto-opens the drawer on desktop-to-mobile resize only when a catalog search is active', async () => {
    const user = userEvent.setup();
    const viewport = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', vi.fn(() => viewport));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist')) return jsonResponse([]);
      if (url.includes('/api/movies/search')) {
        return jsonResponse({
          items: [{ title: 'The Matrix', imdbId: 'tt0133093', year: 1999, director: 'Lana Wachowski', posterUrl: null }],
          page: 1,
          totalResults: 1,
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);

    // No active search: resizing desktop -> mobile must NOT open the drawer
    act(() => {
      viewport.matches = false;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Return to desktop, perform a catalog search, then resize to mobile: drawer must auto-open
    act(() => {
      viewport.matches = true;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    });
    await user.type(screen.getByLabelText(/search movies/i), 'Matrix');
    await user.click(screen.getByRole('button', { name: /^search$/i }));
    await screen.findByText('The Matrix');

    act(() => {
      viewport.matches = false;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
    });
    const drawer = within(screen.getByRole('dialog', { name: /add movies/i }));
    expect(drawer.getByLabelText(/search movies/i)).toHaveValue('Matrix');
    expect(drawer.getByText('The Matrix')).toBeInTheDocument();
  });

  it('keeps active tab and manual draft synced across mobile/desktop resizes', async () => {
    const user = userEvent.setup();
    const viewport = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', vi.fn(() => viewport));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist')) return jsonResponse([]);
      if (url.includes('/api/movies/search')) {
        return jsonResponse({
          items: [{ title: 'The Matrix', imdbId: 'tt0133093', year: 1999, posterUrl: null }],
          page: 1,
          totalResults: 1,
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);

    // Desktop switches to Add Manually and starts typing a draft (including year & director)
    await user.click(screen.getByRole('tab', { name: /add manually/i }));
    await user.type(screen.getByLabelText(/movie title/i), 'Arrival');
    await user.type(screen.getByLabelText(/year/i), '2016');
    await user.type(screen.getByLabelText(/director/i), 'Denis Villeneuve');

    // Resize to mobile and open drawer: should stay on Add Manually with full draft preserved
    act(() => {
      viewport.matches = false;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
    });
    await user.click(screen.getByRole('button', { name: /\+ add movie/i }));
    const mobile = within(screen.getByRole('dialog', { name: /add movies/i }));
    expect(mobile.getByRole('tab', { name: /add manually/i })).toHaveAttribute('aria-selected', 'true');
    expect(mobile.getByLabelText(/movie title/i)).toHaveValue('Arrival');
    expect(mobile.getByLabelText(/year/i)).toHaveValue('2016');
    expect(mobile.getByLabelText(/director/i)).toHaveValue('Denis Villeneuve');

    // Switch back to Search Catalog in mobile drawer and run a search
    await user.click(mobile.getByRole('tab', { name: /search catalog/i }));
    await user.type(mobile.getByLabelText(/search movies/i), 'Matrix');
    await user.click(mobile.getByRole('button', { name: /^search$/i }));
    await mobile.findByText('The Matrix');

    // Resize back to desktop: desktop must show Search Catalog with results (not stuck on Add Manually)
    act(() => {
      viewport.matches = true;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /search catalog/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('The Matrix')).toBeInTheDocument();
  });

  it('uses the 64rem desktop media query and closes drawer immediately if already desktop', async () => {
    const user = userEvent.setup();
    const viewport = Object.assign(new EventTarget(), { matches: true });
    const matchMediaMock = vi.fn(() => viewport);
    vi.stubGlobal('matchMedia', matchMediaMock);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist')) return jsonResponse([]);
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);

    await user.click(screen.getByRole('button', { name: /\+ add movie/i }));
    expect(matchMediaMock).toHaveBeenCalledWith('(min-width: 64rem)');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('preserves in-flight search add loading state and add errors across resize', async () => {
    const user = userEvent.setup();
    const viewport = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', vi.fn(() => viewport));

    let resolveAdd!: (response: Response) => void;
    const pendingAdd = new Promise<Response>((resolve) => {
      resolveAdd = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse([]);
      }
      if (url.includes('/api/movies/search')) {
        return jsonResponse({
          items: [{ title: 'The Matrix', imdbId: 'tt0133093', year: 1999, posterUrl: null }],
          page: 1,
          totalResults: 1,
        });
      }
      if (url.endsWith('/api/watchlist') && method === 'POST') {
        return pendingAdd;
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);

    await user.click(screen.getByRole('button', { name: /\+ add movie/i }));
    const mobile = within(screen.getByRole('dialog', { name: /add movies/i }));
    await user.type(mobile.getByLabelText(/search movies/i), 'Matrix');
    await user.click(mobile.getByRole('button', { name: /^search$/i }));
    await mobile.findByText('The Matrix');

    // Start adding from mobile drawer
    await user.click(mobile.getByRole('button', { name: /^add$/i }));
    expect(mobile.getByRole('button', { name: /adding/i })).toBeDisabled();

    // Resize to desktop while add request is still in flight
    act(() => {
      viewport.matches = true;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: true }));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /adding/i })).toBeDisabled();

    // Fail the add request and ensure the error survives resizing back to mobile
    await act(async () => {
      resolveAdd(
        jsonResponse(
          { status: 500, title: 'Unable to save movie right now.' },
          500,
          'application/problem+json',
        ),
      );
    });
    expect(await screen.findByText(/unable to save movie right now/i)).toBeInTheDocument();

    act(() => {
      viewport.matches = false;
      viewport.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
    });
    const reopened = within(screen.getByRole('dialog', { name: /add movies/i }));
    expect(reopened.getByText(/unable to save movie right now/i)).toBeInTheDocument();
  });

  it('renders empty watchlist state and allows adding a manual movie offline', async () => {
    const user = userEvent.setup();
    const entries: WatchlistEntry[] = [];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse(entries);
      }
      if (url.endsWith('/api/watchlist') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          title: string;
          imdbId?: string;
          year?: number;
          director?: string;
          posterUrl?: string;
        };
        const created: WatchlistEntry = {
          id: 'entry-1',
          title: body.title.trim(),
          status: 'planned',
          imdbId: body.imdbId ?? null,
          year: body.year ?? null,
          director: body.director ?? null,
          posterUrl: body.posterUrl ?? null,
        };
        entries.push(created);
        return jsonResponse(created, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();

    expect(await screen.findByText(/your watchlist is empty/i)).toBeInTheDocument();

    const searchTab = screen.getByRole('tab', { name: /search catalog/i });
    const manualTab = screen.getByRole('tab', { name: /add manually/i });
    expect(screen.getByRole('search', { name: 'Search catalog' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: /search movies/i })).toHaveAttribute('name', 'title');
    searchTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(manualTab).toHaveFocus();
    expect(manualTab).toHaveAttribute('aria-selected', 'true');
    expect(searchTab).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel', { name: /add manually/i })).toHaveAttribute('id', manualTab.getAttribute('aria-controls'));
    await user.keyboard('{Home}');
    expect(searchTab).toHaveFocus();
    await user.keyboard('{End}');
    expect(manualTab).toHaveFocus();
    await user.type(screen.getByLabelText(/movie title/i), '  Arrival  ');
    await user.type(screen.getByLabelText(/year/i), '1700');
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    expect(screen.getByText(/year must be a whole number between 1888 and 2100/i)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/year/i));
    await user.type(screen.getByLabelText(/year/i), '2016');
    await user.type(screen.getByLabelText(/director/i), '  Denis Villeneuve  ');
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));

    expect(await screen.findByText('Arrival')).toBeInTheDocument();
    expect(screen.getByText('2016 · Directed by Denis Villeneuve')).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();

    // Ensure OMDb search was never invoked
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/api/movies/search'))).toBe(false);
  });

  it('finds a cover during manual add, previews it, and saves posterUrl (including inline edit)', async () => {
    const user = userEvent.setup();
    let entries: WatchlistEntry[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse(entries);
      }
      if (url.includes('/api/movies/cover')) {
        return jsonResponse({
          posterUrl: 'https://example.com/arrival.jpg',
          year: 2016,
          director: 'Denis Villeneuve',
        });
      }
      if (url.endsWith('/api/watchlist') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          title: string;
          year?: number;
          director?: string;
          posterUrl?: string;
        };
        const created: WatchlistEntry = {
          id: 'manual-1',
          title: body.title.trim(),
          status: 'planned',
          imdbId: null,
          year: body.year ?? null,
          director: body.director ?? null,
          posterUrl: body.posterUrl ?? null,
        };
        entries = [...entries, created];
        return jsonResponse(created, 201);
      }
      if (url.endsWith('/api/watchlist/manual-1') && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as {
          title: string;
          status: 'planned' | 'watched';
          year?: number | null;
          director?: string | null;
          posterUrl?: string | null;
        };
        const updated: WatchlistEntry = {
          id: 'manual-1',
          title: body.title,
          status: body.status,
          imdbId: null,
          year: body.year ?? null,
          director: body.director ?? null,
          posterUrl: body.posterUrl ?? null,
        };
        entries = entries.map((e) => (e.id === 'manual-1' ? updated : e));
        return jsonResponse(updated);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);

    await user.click(screen.getByRole('tab', { name: /add manually/i }));
    await user.type(screen.getByLabelText(/movie title/i), 'Arrival');
    await user.click(screen.getByRole('button', { name: /auto-fill/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/poster url/i)).toHaveValue('https://example.com/arrival.jpg');
    });
    expect(screen.getByLabelText(/year/i)).toHaveValue('2016');
    expect(screen.getByLabelText(/director/i)).toHaveValue('Denis Villeneuve');

    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));
    const watchlistRegion = screen.getByRole('region', { name: /my watchlist/i });
    const addedItem = (await within(watchlistRegion).findByText('Arrival')).closest('li')!;
    expect(addedItem.querySelector('img')).toHaveAttribute('src', 'https://example.com/arrival.jpg');

    // Status toggle preserves posterUrl
    await user.click(within(addedItem).getByRole('button', { name: /mark arrival as watched/i }));
    await waitFor(() => {
      expect(within(addedItem).getByRole('button', { name: /mark arrival as planned/i })).toBeInTheDocument();
    });
    expect(addedItem.querySelector('img')).toHaveAttribute('src', 'https://example.com/arrival.jpg');

    // Inline edit updates posterUrl
    await user.click(within(addedItem).getByRole('button', { name: /edit/i }));
    const editPosterInput = within(addedItem).getByLabelText(/poster url/i);
    await user.clear(editPosterInput);
    await user.type(editPosterInput, 'https://example.com/custom-cover.jpg');
    await user.click(within(addedItem).getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(screen.getByText('Arrival').closest('li')!.querySelector('img')).toHaveAttribute(
        'src',
        'https://example.com/custom-cover.jpg',
      );
    });
  });

  it('searches OMDb with pagination, displays year and poster with fallback, and adds enriched result', async () => {
    const user = userEvent.setup();
    const entries: WatchlistEntry[] = [
      {
        id: 'e1',
        title: 'The Matrix',
        status: 'watched',
        imdbId: 'tt0133093',
        year: 1999,
        director: 'Lana Wachowski, Lilly Wachowski',
        posterUrl: 'https://example.com/matrix.jpg',
      },
    ];
    let addedBody: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse(entries);
      }
      if (url.includes('/api/movies/search') && url.includes('page=1')) {
        return jsonResponse({
          items: [
            { title: 'The Matrix', imdbId: 'tt0133093', year: 1999, director: 'Lana Wachowski, Lilly Wachowski', posterUrl: 'https://example.com/matrix.jpg' },
            { title: 'The Matrix Reloaded', imdbId: 'tt0234215', year: 2003, director: 'Lana Wachowski, Lilly Wachowski', posterUrl: 'https://example.com/reloaded.jpg' },
          ],
          page: 1,
          totalResults: 12,
        });
      }
      if (url.includes('/api/movies/search') && url.includes('page=2')) {
        return jsonResponse({
          items: [{ title: 'The Matrix Revolutions', imdbId: 'tt0242653', year: 2003, director: null, posterUrl: null }],
          page: 2,
          totalResults: 12,
        });
      }
      if (url.endsWith('/api/watchlist') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          title: string;
          imdbId: string;
          year?: number;
          director?: string;
          posterUrl?: string;
        };
        addedBody = body;
        const created: WatchlistEntry = {
          id: 'e2',
          title: body.title,
          status: 'planned',
          imdbId: body.imdbId,
          year: body.year ?? null,
          director: body.director ?? null,
          posterUrl: body.posterUrl ?? null,
        };
        entries.push(created);
        return jsonResponse(created, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();

    expect(await screen.findByText('The Matrix')).toBeInTheDocument();
    expect(screen.getByText('1999 · Directed by Lana Wachowski, Lilly Wachowski')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/search movies/i), 'Matrix');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    expect(await screen.findByText('The Matrix Reloaded')).toBeInTheDocument();
    const reloadedSearchItem = screen.getByText('The Matrix Reloaded').closest('li')!;
    expect(within(reloadedSearchItem).getByText('2003 · Directed by Lana Wachowski, Lilly Wachowski')).toBeInTheDocument();
    const posterImg = reloadedSearchItem.querySelector('img');
    expect(posterImg).toHaveAttribute('src', 'https://example.com/reloaded.jpg');
    // Broken poster URL falls back to SVG placeholder cleanly
    fireEvent.error(posterImg!);
    expect(reloadedSearchItem.querySelector('img')).toBeNull();
    expect(reloadedSearchItem.querySelector('svg')).not.toBeNull();

    expect(screen.getByRole('button', { name: /in watchlist/i })).toBeDisabled();

    const addButtons = screen.getAllByRole('button', { name: /^add$/i });
    await user.click(addButtons[0]!);

    await waitFor(() => {
      const watchlistRegion = screen.getByRole('region', { name: /my watchlist/i });
      expect(within(watchlistRegion).getByText('The Matrix Reloaded')).toBeInTheDocument();
      expect(within(watchlistRegion).getByText('2003 · Directed by Lana Wachowski, Lilly Wachowski')).toBeInTheDocument();
    });
    expect(addedBody).toEqual({
      title: 'The Matrix Reloaded',
      imdbId: 'tt0234215',
      year: 2003,
      director: 'Lana Wachowski, Lilly Wachowski',
      posterUrl: 'https://example.com/reloaded.jpg',
    });

    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(await screen.findByText('The Matrix Revolutions')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /clear search results/i }));
    expect(screen.queryByText('The Matrix Revolutions')).not.toBeInTheDocument();
  });

  it('opens and closes the mobile Add movies drawer and adds a movie from inside it', async () => {
    const user = userEvent.setup();
    const entries: WatchlistEntry[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse(entries);
      }
      if (url.endsWith('/api/watchlist') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { title: string; year?: number; director?: string };
        const created: WatchlistEntry = {
          id: 'drawer-entry-1',
          title: body.title.trim(),
          status: 'planned',
          imdbId: null,
          year: body.year ?? null,
          director: body.director ?? null,
          posterUrl: null,
        };
        entries.push(created);
        return jsonResponse(created, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();
    expect(await screen.findByText(/your watchlist is empty/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+ add movie/i }));
    const dialog = screen.getByRole('dialog', { name: /add movies/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    await user.click(within(dialog).getByRole('tab', { name: /add manually/i }));
    await user.type(within(dialog).getByLabelText(/movie title/i), 'Dune');
    await user.click(within(dialog).getByRole('button', { name: /add to watchlist/i }));

    // Success displays as a single floating toast (not an inline alert inside the drawer)
    expect(await screen.findByRole('status')).toHaveTextContent(/added "dune" to your watchlist/i);
    expect(within(dialog).queryByText(/added "dune" to your watchlist/i)).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /add movies/i })).not.toBeInTheDocument();
    expect(screen.getByText('Dune')).toBeInTheDocument();
  });

  it('degrades gracefully on OMDb 503 and lets the user switch to Manual Add', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/movies/search')) {
        return jsonResponse(
          { status: 503, title: 'Movie search service is currently unavailable.' },
          503,
          'application/problem+json',
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWatchlistApp();
    expect(await screen.findByText(/your watchlist is empty/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/search movies/i), 'Dune');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    expect(await screen.findByText(/movie search is currently unavailable/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /switch to manual add/i }));

    expect(screen.getByLabelText(/movie title/i)).toHaveValue('Dune');
  });

  it('offers manual shortcut when OMDb returns zero matches', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/movies/search')) {
        return jsonResponse({ items: [], page: 1, totalResults: 0 });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    renderWatchlistApp();
    await screen.findByText(/your watchlist is empty/i);

    await user.type(screen.getByLabelText(/search movies/i), 'Obscure Indie Film');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    const manualShortcut = await screen.findByRole('button', {
      name: /add "obscure indie film" manually/i,
    });
    await user.click(manualShortcut);
    expect(screen.getByLabelText(/movie title/i)).toHaveValue('Obscure Indie Film');
  });

  it('supports 1-click status toggle, inline edit, confirmed delete, and client-side filtering', async () => {
    const user = userEvent.setup();
    let entries: WatchlistEntry[] = [
      {
        id: 'e1',
        title: 'Inception',
        status: 'planned',
        imdbId: 'tt1375666',
        year: 2010,
        director: 'Christopher Nolan',
        posterUrl: 'https://example.com/inception.jpg',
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

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse(entries);
      }
      if (url.endsWith('/api/watchlist/e1') && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as {
          title: string;
          status: 'planned' | 'watched';
          year?: number | null;
          director?: string | null;
        };
        const updated: WatchlistEntry = {
          id: 'e1',
          title: body.title,
          status: body.status,
          imdbId: 'tt1375666',
          year: body.year ?? null,
          director: body.director ?? null,
          posterUrl: 'https://example.com/inception.jpg',
        };
        entries = entries.map((e) => (e.id === 'e1' ? updated : e));
        return jsonResponse(updated);
      }
      if (url.endsWith('/api/watchlist/e2') && method === 'DELETE') {
        entries = entries.filter((e) => e.id !== 'e2');
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();

    expect(await screen.findByText('Inception')).toBeInTheDocument();
    expect(screen.getByText('2010 · Directed by Christopher Nolan')).toBeInTheDocument();
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();
    expect(screen.getByText('2001 · Directed by Hayao Miyazaki')).toBeInTheDocument();

    // 1-click status toggle on Inception (planned -> watched) preserves year & director
    await user.click(screen.getByRole('button', { name: /mark inception as watched/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /mark inception as planned/i })).toBeInTheDocument();
    });
    expect(screen.getByText('2010 · Directed by Christopher Nolan')).toBeInTheDocument();

    // Inline edit Inception -> Inception (IMAX), update year & director, & back to planned
    const inceptionItem = screen.getByText('Inception').closest('li')!;
    await user.click(within(inceptionItem).getByRole('button', { name: /edit/i }));
    const editTitleInput = within(inceptionItem).getByLabelText(/title/i);
    await user.clear(editTitleInput);
    await user.type(editTitleInput, 'Inception (IMAX)');
    const editYearInput = within(inceptionItem).getByLabelText(/year/i);
    await user.clear(editYearInput);
    await user.type(editYearInput, '2011');
    const editDirectorInput = within(inceptionItem).getByLabelText(/director/i);
    await user.clear(editDirectorInput);
    await user.type(editDirectorInput, 'C. Nolan');
    await user.selectOptions(within(inceptionItem).getByLabelText(/status/i), 'planned');
    await user.click(within(inceptionItem).getByRole('button', { name: /save/i }));

    expect(await screen.findByText('Inception (IMAX)')).toBeInTheDocument();
    expect(screen.getByText('2011 · Directed by C. Nolan')).toBeInTheDocument();

    // Client-side filter matches by director and year
    const filterInput = screen.getByRole('searchbox', { name: /filter watchlist/i });
    await user.type(filterInput, 'Miyazaki');
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();
    expect(screen.queryByText('Inception (IMAX)')).not.toBeInTheDocument();

    await user.clear(filterInput);
    await user.type(filterInput, '2011');
    expect(screen.getByText('Inception (IMAX)')).toBeInTheDocument();
    expect(screen.queryByText('Spirited Away')).not.toBeInTheDocument();
    await user.clear(filterInput);

    // Filter by Planned only
    await user.click(screen.getByRole('button', { name: /^planned/i }));
    expect(screen.getByText('Inception (IMAX)')).toBeInTheDocument();
    expect(screen.queryByText('Spirited Away')).not.toBeInTheDocument();

    // Reset filter to All
    await user.click(screen.getByRole('button', { name: /^all/i }));
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();

    // Remove Spirited Away with confirmation dialog (cancel first, then confirm)
    const spiritedItem = screen.getByText('Spirited Away').closest('li')!;
    await user.click(within(spiritedItem).getByRole('button', { name: /remove/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();

    await user.click(within(spiritedItem).getByRole('button', { name: /remove/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /remove/i }));

    await waitFor(() => {
      expect(screen.queryByText('Spirited Away')).not.toBeInTheDocument();
    });
  });

  it('redirects to /login with expired notice when a mid-session watchlist call returns 401', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'demo@example.com' });
      }
      if (url.endsWith('/api/watchlist') && method === 'GET') {
        return jsonResponse([
          { id: 'e1', title: 'Interstellar', status: 'planned', imdbId: 'tt0816692', year: 2014, director: 'Christopher Nolan', posterUrl: null },
        ]);
      }
      if (url.endsWith('/api/watchlist/e1') && method === 'PUT') {
        return new Response(null, { status: 401 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();
    expect(await screen.findByText('Interstellar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /mark interstellar as watched/i }));

    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByText(/session has expired/i)).toBeInTheDocument();
    expect(tokenStorage.getToken()).toBeNull();
  });
});
