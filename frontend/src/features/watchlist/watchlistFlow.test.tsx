import { render, screen, waitFor, within } from '@testing-library/react';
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
        const body = JSON.parse(String(init?.body)) as { title: string; imdbId?: string };
        const created: WatchlistEntry = {
          id: 'entry-1',
          title: body.title.trim(),
          status: 'planned',
          imdbId: body.imdbId ?? null,
        };
        entries.push(created);
        return jsonResponse(created, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();

    expect(await screen.findByText(/your watchlist is empty/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /add manually/i }));
    await user.type(screen.getByLabelText(/movie title/i), '  Arrival  ');
    await user.click(screen.getByRole('button', { name: /add to watchlist/i }));

    expect(await screen.findByText('Arrival')).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();

    // Ensure OMDb search was never invoked
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/api/movies/search'))).toBe(false);
  });

  it('searches OMDb with pagination, shows In Watchlist indicator, and adds a search result', async () => {
    const user = userEvent.setup();
    const entries: WatchlistEntry[] = [
      { id: 'e1', title: 'The Matrix', status: 'watched', imdbId: 'tt0133093' },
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
      if (url.includes('/api/movies/search') && url.includes('page=1')) {
        return jsonResponse({
          items: [
            { title: 'The Matrix', imdbId: 'tt0133093' },
            { title: 'The Matrix Reloaded', imdbId: 'tt0234215' },
          ],
          page: 1,
          totalResults: 12,
        });
      }
      if (url.includes('/api/movies/search') && url.includes('page=2')) {
        return jsonResponse({
          items: [{ title: 'The Matrix Revolutions', imdbId: 'tt0242653' }],
          page: 2,
          totalResults: 12,
        });
      }
      if (url.endsWith('/api/watchlist') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { title: string; imdbId: string };
        const created: WatchlistEntry = {
          id: 'e2',
          title: body.title,
          status: 'planned',
          imdbId: body.imdbId,
        };
        entries.push(created);
        return jsonResponse(created, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderWatchlistApp();

    expect(await screen.findByText('The Matrix')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/search movies/i), 'Matrix');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    expect(await screen.findByText('The Matrix Reloaded')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /in watchlist/i })).toBeDisabled();

    const addButtons = screen.getAllByRole('button', { name: /^add$/i });
    await user.click(addButtons[0]!);

    await waitFor(() => {
      const watchlistRegion = screen.getByRole('region', { name: /my watchlist/i });
      expect(within(watchlistRegion).getByText('The Matrix Reloaded')).toBeInTheDocument();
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
        const body = JSON.parse(String(init?.body)) as { title: string };
        const created: WatchlistEntry = {
          id: 'drawer-entry-1',
          title: body.title.trim(),
          status: 'planned',
          imdbId: null,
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
      { id: 'e1', title: 'Inception', status: 'planned', imdbId: 'tt1375666' },
      { id: 'e2', title: 'Spirited Away', status: 'watched', imdbId: null },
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
        const body = JSON.parse(String(init?.body)) as { title: string; status: 'planned' | 'watched' };
        const updated: WatchlistEntry = { id: 'e1', title: body.title, status: body.status, imdbId: 'tt1375666' };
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
    expect(screen.getByText('Spirited Away')).toBeInTheDocument();

    // 1-click status toggle on Inception (planned -> watched)
    await user.click(screen.getByRole('button', { name: /mark inception as watched/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /mark inception as planned/i })).toBeInTheDocument();
    });

    // Inline edit Inception -> Inception (IMAX) & back to planned
    const inceptionItem = screen.getByText('Inception').closest('li')!;
    await user.click(within(inceptionItem).getByRole('button', { name: /edit/i }));
    const editTitleInput = within(inceptionItem).getByLabelText(/title/i);
    await user.clear(editTitleInput);
    await user.type(editTitleInput, 'Inception (IMAX)');
    await user.selectOptions(within(inceptionItem).getByLabelText(/status/i), 'planned');
    await user.click(within(inceptionItem).getByRole('button', { name: /save/i }));

    expect(await screen.findByText('Inception (IMAX)')).toBeInTheDocument();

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
        return jsonResponse([{ id: 'e1', title: 'Interstellar', status: 'planned', imdbId: 'tt0816692' }]);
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
