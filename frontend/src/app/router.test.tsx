import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../features/auth/state/authContextObject';
import { AuthProvider } from '../features/auth/state/AuthContext';
import { tokenStorage } from '../features/auth/state/tokenStorage';
import { App } from './App';
import { AppLayout } from './AppLayout/AppLayout';
import { AppRoutes } from './router';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'unauthenticated',
    user: null,
    notice: null,
    bootstrapError: null,
    login: vi.fn().mockResolvedValue(undefined),
    register: vi.fn().mockResolvedValue({ autoSignedIn: true }),
    logout: vi.fn(),
    handleUnauthorized: vi.fn(),
    retryBootstrap: vi.fn().mockResolvedValue(undefined),
    clearNotice: vi.fn(),
    ...overrides,
  };
}

describe('App and routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
  });

  it('renders App root and redirects unauthenticated visitors to /login', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(await screen.findByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
  });

  it('redirects authenticated visitors from / to /watchlist inside AppLayout', async () => {
    tokenStorage.setToken('valid-jwt');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'u1', email: 'viewer@example.com' });
      }
      if (url.endsWith('/api/watchlist')) {
        return jsonResponse([]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(
      <AuthContext.Provider
        value={makeAuthValue({
          status: 'authenticated',
          user: { id: 'u1', email: 'viewer@example.com' },
        })}
      >
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(await screen.findByRole('heading', { name: /my watchlist/i })).toBeInTheDocument();
    expect(screen.getByText('viewer@example.com')).toBeInTheDocument();
  });

  it('renders NotFoundPage for unknown routes and navigates home', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/does-not-exist']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /go home/i }));
    expect(await screen.findByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
  });

  it('renders AppLayout without email when user is null and triggers logout', async () => {
    const user = userEvent.setup();
    const logout = vi.fn();

    render(
      <AuthContext.Provider value={makeAuthValue({ status: 'authenticated', user: null, logout })}>
        <MemoryRouter initialEntries={['/watchlist']}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/watchlist" element={<div>Child Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Child Content')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
