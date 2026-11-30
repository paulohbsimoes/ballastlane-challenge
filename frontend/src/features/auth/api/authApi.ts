import { env } from '../../../config/env';
import { createHttpClient } from '../../../lib/http/httpClient';
import type { AuthTokenResponse, AuthUser, CredentialsRequest } from '../model/types';
import { tokenStorage } from '../state/tokenStorage';

export function createAuthApi(onUnauthorized?: () => void) {
  const client = createHttpClient({
    baseUrl: env.authApiUrl,
    getAccessToken: () => tokenStorage.getToken(),
    onUnauthorized,
  });

  return {
    register(request: CredentialsRequest, signal?: AbortSignal): Promise<AuthUser> {
      return client.request<AuthUser>('/api/auth/register', {
        method: 'POST',
        body: request,
        auth: false,
        signal,
      });
    },
    login(request: CredentialsRequest, signal?: AbortSignal): Promise<AuthTokenResponse> {
      return client.request<AuthTokenResponse>('/api/auth/login', {
        method: 'POST',
        body: request,
        auth: false,
        signal,
      });
    },
    getCurrentUser(signal?: AbortSignal): Promise<AuthUser> {
      return client.request<AuthUser>('/api/auth/me', {
        method: 'GET',
        auth: true,
        signal,
      });
    },
  };
}
