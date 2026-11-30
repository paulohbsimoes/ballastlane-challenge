import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GuestOnlyRoute } from '../components/GuestOnlyRoute/GuestOnlyRoute';
import { ProtectedRoute } from '../components/ProtectedRoute/ProtectedRoute';
import { AuthContext, type AuthContextValue } from './authContextObject';
import { AuthProvider } from './AuthContext';
import { tokenStorage } from './tokenStorage';
import { useAuth } from './useAuth';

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

describe('useAuth, AuthProvider, and route guards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws when useAuth is called outside AuthProvider', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used within an AuthProvider.');
    consoleErrorSpy.mockRestore();
  });

  it('clears token and state if getCurrentUser fails after login', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse({ accessToken: 'fresh-jwt', tokenType: 'Bearer', expiresIn: 900 });
      }
      if (url.endsWith('/api/auth/me')) {
        return new Response(null, { status: 500 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    await expect(
      act(async () => {
        await result.current.login({ email: 'person@example.com', password: 'a very strong passphrase' });
      }),
    ).rejects.toThrow();

    expect(tokenStorage.getToken()).toBeNull();
    expect(result.current.status).toBe('unauthenticated');
    expect(result.current.user).toBeNull();
  });

  it('resets to unauthenticated on retryBootstrap when token is absent', async () => {
    tokenStorage.setToken('initial-jwt');
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    tokenStorage.clearToken();
    await act(async () => {
      await result.current.retryBootstrap();
    });

    expect(result.current.status).toBe('unauthenticated');
    expect(result.current.bootstrapError).toBeNull();
  });

  it('handles 401 and server error during retryBootstrap', async () => {
    tokenStorage.setToken('valid-jwt');
    let attempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response(null, { status: 503 });
      }
      if (attempt === 2) {
        return new Response(null, { status: 500 });
      }
      return new Response(null, { status: 401 });
    });

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    await act(async () => {
      await result.current.retryBootstrap();
    });
    expect(result.current.status).toBe('error');
    expect(result.current.bootstrapError).toMatch(/could not verify your session/i);

    await act(async () => {
      await result.current.retryBootstrap();
    });
    expect(result.current.status).toBe('unauthenticated');
    expect(result.current.notice?.message).toMatch(/session has expired/i);
  });

  it('renders checking spinner and redirects authenticated users in GuestOnlyRoute', () => {
    const { rerender } = render(
      <AuthContext.Provider value={makeAuthValue({ status: 'checking' })}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route element={<GuestOnlyRoute />}>
              <Route path="/login" element={<div>Login View</div>} />
            </Route>
            <Route path="/watchlist" element={<div>Watchlist View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByText(/checking your session/i)).toBeInTheDocument();

    rerender(
      <AuthContext.Provider
        value={makeAuthValue({ status: 'authenticated', user: { id: 'u1', email: 'a@b.com' } })}
      >
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route element={<GuestOnlyRoute />}>
              <Route path="/login" element={<div>Login View</div>} />
            </Route>
            <Route path="/watchlist" element={<div>Watchlist View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Watchlist View')).toBeInTheDocument();
  });

  it('renders fallback error text and Sign out action in ProtectedRoute error state', async () => {
    const user = userEvent.setup();
    const logout = vi.fn();

    render(
      <AuthContext.Provider value={makeAuthValue({ status: 'error', bootstrapError: null, logout })}>
        <MemoryRouter initialEntries={['/watchlist']}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/watchlist" element={<div>Watchlist View</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByText('Could not verify your session. Please try again.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
