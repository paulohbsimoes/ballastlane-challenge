import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '../../../lib/http/apiError';
import { createAuthApi } from '../api/authApi';
import type { AuthNotice, AuthStatus, AuthUser, CredentialsRequest } from '../model/types';
import { normalizeEmail } from '../model/validation';
import { AuthContext, type RegisterOutcome } from './authContextObject';
import { tokenStorage } from './tokenStorage';

const SESSION_EXPIRED_NOTICE: AuthNotice = {
  variant: 'warning',
  message: 'Your session has expired. Please sign in again.',
};

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>(() =>
    tokenStorage.getToken() ? 'checking' : 'unauthenticated',
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    tokenStorage.clearToken();
    setUser(null);
    setBootstrapError(null);
    setStatus('unauthenticated');
    setNotice(SESSION_EXPIRED_NOTICE);
  }, []);

  const authApi = useMemo(() => createAuthApi(handleUnauthorized), [handleUnauthorized]);

  const fetchSession = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const currentUser = await authApi.getCurrentUser(signal);
        if (signal?.aborted) {
          return;
        }
        setUser(currentUser);
        setStatus('authenticated');
      } catch (error) {
        if (error instanceof ApiError && error.isAborted) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          return;
        }
        setUser(null);
        setStatus('error');
        setBootstrapError(
          error instanceof ApiError
            ? `Could not verify your session: ${error.message}`
            : 'Could not verify your session. Please try again.',
        );
      }
    },
    [authApi],
  );

  useEffect(() => {
    if (!tokenStorage.getToken()) {
      return;
    }

    const controller = new AbortController();
    authApi
      .getCurrentUser(controller.signal)
      .then((currentUser) => {
        if (!controller.signal.aborted) {
          setUser(currentUser);
          setStatus('authenticated');
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && (error.isAborted || error.status === 401)) {
          return;
        }
        setUser(null);
        setStatus('error');
        setBootstrapError(
          error instanceof ApiError
            ? `Could not verify your session: ${error.message}`
            : 'Could not verify your session. Please try again.',
        );
      });

    return () => controller.abort();
  }, [authApi]);

  const login = useCallback(
    async (credentials: CredentialsRequest) => {
      const payload: CredentialsRequest = {
        email: normalizeEmail(credentials.email),
        password: credentials.password,
      };
      const tokenResponse = await authApi.login(payload);
      tokenStorage.setToken(tokenResponse.accessToken);

      try {
        const currentUser = await authApi.getCurrentUser();
        setUser(currentUser);
        setNotice(null);
        setBootstrapError(null);
        setStatus('authenticated');
      } catch (error) {
        tokenStorage.clearToken();
        setUser(null);
        setStatus('unauthenticated');
        throw error;
      }
    },
    [authApi],
  );

  const register = useCallback(
    async (credentials: CredentialsRequest): Promise<RegisterOutcome> => {
      const payload: CredentialsRequest = {
        email: normalizeEmail(credentials.email),
        password: credentials.password,
      };
      await authApi.register(payload);

      try {
        await login(payload);
        return { autoSignedIn: true };
      } catch {
        tokenStorage.clearToken();
        setUser(null);
        setStatus('unauthenticated');
        setNotice({
          variant: 'success',
          message: 'Account created. Please sign in to continue.',
        });
        return { autoSignedIn: false };
      }
    },
    [authApi, login],
  );

  const logout = useCallback(() => {
    tokenStorage.clearToken();
    setUser(null);
    setNotice(null);
    setBootstrapError(null);
    setStatus('unauthenticated');
  }, []);

  const retryBootstrap = useCallback(async () => {
    if (!tokenStorage.getToken()) {
      setUser(null);
      setBootstrapError(null);
      setStatus('unauthenticated');
      return;
    }
    setStatus('checking');
    setBootstrapError(null);
    await fetchSession();
  }, [fetchSession]);

  const clearNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      notice,
      bootstrapError,
      login,
      register,
      logout,
      handleUnauthorized,
      retryBootstrap,
      clearNotice,
    }),
    [
      status,
      user,
      notice,
      bootstrapError,
      login,
      register,
      logout,
      handleUnauthorized,
      retryBootstrap,
      clearNotice,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
