import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GuestOnlyRoute } from './components/GuestOnlyRoute/GuestOnlyRoute';
import { ProtectedRoute } from './components/ProtectedRoute/ProtectedRoute';
import { LoginPage } from './pages/LoginPage/LoginPage';
import { RegisterPage } from './pages/RegisterPage/RegisterPage';
import { AuthContext, type AuthContextValue } from './state/authContextObject';
import { AuthProvider } from './state/AuthContext';
import { tokenStorage } from './state/tokenStorage';
import { useAuth } from './state/useAuth';

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

function WatchlistStub() {
  const { user, logout } = useAuth();
  return (
    <div>
      <h1>Watchlist Area</h1>
      <p>Signed in as {user?.email}</p>
      <button type="button" onClick={logout}>
        Sign out
      </button>
    </div>
  );
}

function renderAuthApp(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <Routes>
          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/watchlist" element={<WatchlistStub />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('auth flows', () => {
  it.each(['/login', '/register'])('uses semantic credential fields on %s', (route) => {
    renderAuthApp(route);
    expect(screen.getByRole('form', { name: route === '/login' ? 'Sign in' : 'Create account' })).toBeInTheDocument();
    const email = screen.getByRole('textbox', { name: 'Email' });
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('name', 'email');
    expect(email).toBeRequired();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('name', 'password');
    expect(password).toHaveAttribute('autocomplete', route === '/login' ? 'current-password' : 'new-password');
    expect(password).toBeRequired();
    if (route === '/register') {
      expect(screen.getByLabelText('Confirm password')).toHaveAttribute('type', 'password');
      expect(screen.getByLabelText('Confirm password')).toBeRequired();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated visitors from /watchlist to /login', async () => {
    renderAuthApp('/watchlist');
    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('keeps user on /login with inline error when login returns 401', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ status: 401, title: 'Unauthorized', detail: 'Email or password is invalid.' }, 401, 'application/problem+json'),
    );

    renderAuthApp('/login');

    await user.type(screen.getByLabelText(/email/i), 'person@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'wrong passphrase');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Email or password is invalid.')).toBeInTheDocument();
    expect(screen.queryByText(/session expired/i)).not.toBeInTheDocument();
    expect(tokenStorage.getToken()).toBeNull();
  });

  it('signs in, stores token, loads /api/auth/me, enters /watchlist, and signs out cleanly', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse({ accessToken: 'valid-jwt', tokenType: 'Bearer', expiresIn: 900 }, 200);
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'user-1', email: 'person@example.com' }, 200);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderAuthApp('/login');

    await user.type(screen.getByLabelText(/email/i), '  Person@Example.com  ');
    await user.type(screen.getByLabelText(/^password$/i), ' correct horse ');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('heading', { name: 'Watchlist Area' })).toBeInTheDocument();
    expect(screen.getByText('Signed in as person@example.com')).toBeInTheDocument();
    expect(tokenStorage.getToken()).toBe('valid-jwt');

    // Verify password was NOT trimmed in the login payload
    const loginCall = fetchSpy.mock.calls.find(([url]) => String(url).endsWith('/api/auth/login'));
    expect(JSON.parse(String(loginCall?.[1]?.body))).toEqual({
      email: 'person@example.com',
      password: ' correct horse ',
    });

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(tokenStorage.getToken()).toBeNull();
  });

  it('registers, auto-signs in, and lands on /watchlist', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/register')) {
        return jsonResponse({ id: 'user-2', email: 'new@example.com' }, 201);
      }
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse({ accessToken: 'new-jwt', tokenType: 'Bearer', expiresIn: 900 }, 200);
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 'user-2', email: 'new@example.com' }, 200);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderAuthApp('/register');

    await user.type(screen.getByLabelText(/email/i), 'new@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a very strong passphrase');
    await user.type(screen.getByLabelText(/confirm password/i), 'a very strong passphrase');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: 'Watchlist Area' })).toBeInTheDocument();
    expect(screen.getByText('Signed in as new@example.com')).toBeInTheDocument();
  });

  it('shows duplicate account message on register 409', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ status: 409, title: 'Conflict', detail: 'An account with this email already exists.' }, 409, 'application/problem+json'),
    );

    renderAuthApp('/register');

    await user.type(screen.getByLabelText(/email/i), 'existing@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a very strong passphrase');
    await user.type(screen.getByLabelText(/confirm password/i), 'a very strong passphrase');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument();
  });

  it('falls back to /login with notice when post-register auto-login fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/register')) {
        return jsonResponse({ id: 'user-3', email: 'fallback@example.com' }, 201);
      }
      if (url.endsWith('/api/auth/login')) {
        return new Response(null, { status: 503 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderAuthApp('/register');

    await user.type(screen.getByLabelText(/email/i), 'fallback@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a very strong passphrase');
    await user.type(screen.getByLabelText(/confirm password/i), 'a very strong passphrase');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByText(/account created/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveValue('fallback@example.com');
  });

  it('bootstraps existing session on reload and handles expired token gracefully', async () => {
    tokenStorage.setToken('expired-jwt');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));

    renderAuthApp('/watchlist');

    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByText(/session has expired/i)).toBeInTheDocument();
    expect(tokenStorage.getToken()).toBeNull();
  });

  it('shows retryable fallback when /api/auth/me fails with network error during bootstrap', async () => {
    const user = userEvent.setup();
    tokenStorage.setToken('valid-jwt');
    let attempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new TypeError('Failed to fetch');
      }
      return jsonResponse({ id: 'user-1', email: 'recovered@example.com' }, 200);
    });

    renderAuthApp('/watchlist');

    expect(await screen.findByText(/could not verify your session/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Signed in as recovered@example.com')).toBeInTheDocument();
    });
  });

  it('validates login fields, clears errors while typing, and handles unexpected errors', async () => {
    const user = userEvent.setup();
    const failingAuth: AuthContextValue = {
      status: 'unauthenticated',
      user: null,
      notice: null,
      bootstrapError: null,
      login: vi.fn().mockRejectedValue(new Error('unexpected failure')),
      register: vi.fn().mockResolvedValue({ autoSignedIn: true }),
      logout: vi.fn(),
      handleUnauthorized: vi.fn(),
      retryBootstrap: vi.fn().mockResolvedValue(undefined),
      clearNotice: vi.fn(),
    };

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthContext.Provider value={failingAuth}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(failingAuth.login).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/email/i), 'person@example.com');
    expect(screen.queryByText('Email is required.')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^password$/i), 'valid passphrase');
    expect(screen.queryByText('Password is required.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Unable to sign in right now. Please try again.')).toBeInTheDocument();
  });

  it('validates register fields, clears errors while typing, supports Sign in instead link, and handles unexpected errors', async () => {
    const user = userEvent.setup();
    const failingAuth: AuthContextValue = {
      status: 'unauthenticated',
      user: null,
      notice: null,
      bootstrapError: null,
      login: vi.fn().mockResolvedValue(undefined),
      register: vi.fn().mockRejectedValue(new Error('boom')),
      logout: vi.fn(),
      handleUnauthorized: vi.fn(),
      retryBootstrap: vi.fn().mockResolvedValue(undefined),
      clearNotice: vi.fn(),
    };

    const { unmount } = render(
      <MemoryRouter initialEntries={['/register']}>
        <AuthContext.Provider value={failingAuth}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText(/password must be between 12 and 128 characters/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email/i), 'new@example.com');
    expect(screen.queryByText('Email is required.')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^password$/i), 'a very strong passphrase');
    expect(screen.queryByText(/password must be between 12 and 128 characters/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/confirm password/i), 'different');
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/confirm password/i));
    await user.type(screen.getByLabelText(/confirm password/i), 'a very strong passphrase');
    expect(screen.queryByText('Passwords do not match.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Unable to create your account right now. Please try again.')).toBeInTheDocument();

    unmount();

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(
        { status: 409, title: 'Conflict', detail: 'An account with this email already exists.' },
        409,
        'application/problem+json',
      ),
    );
    renderAuthApp('/register');
    await user.type(screen.getByLabelText(/email/i), '  Duplicate@Example.com  ');
    await user.type(screen.getByLabelText(/^password$/i), 'a very strong passphrase');
    await user.type(screen.getByLabelText(/confirm password/i), 'a very strong passphrase');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    const signInInstead = await screen.findByRole('link', { name: /sign in instead/i });
    await user.click(signInInstead);
    expect(await screen.findByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveValue('duplicate@example.com');
  });
});
