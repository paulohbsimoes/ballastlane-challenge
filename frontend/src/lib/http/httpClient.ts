import { ApiError, isAbortError, parseApiError } from './apiError';

export interface HttpClientConfig {
  baseUrl: string;
  getAccessToken?: () => string | null;
  onUnauthorized?: () => void;
  fetchImpl?: typeof fetch;
}

export interface RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal;
}

export interface HttpClient {
  request<T>(path: string, options: RequestOptions): Promise<T>;
}

export function createHttpClient(config: HttpClientConfig): HttpClient {
  const fetchFn = config.fetchImpl ?? ((...args: Parameters<typeof fetch>) => globalThis.fetch(...args));

  return {
    async request<T>(path: string, options: RequestOptions): Promise<T> {
      const headers = new Headers();
      headers.set('Accept', 'application/json');

      let serializedBody: string | undefined;
      if (options.body !== undefined) {
        headers.set('Content-Type', 'application/json');
        serializedBody = JSON.stringify(options.body);
      }

      if (options.auth) {
        const token = config.getAccessToken?.();
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
      }

      const url = `${config.baseUrl}${path}`;
      let response: Response;

      try {
        response = await fetchFn(url, {
          method: options.method,
          headers,
          body: serializedBody,
          signal: options.signal,
        });
      } catch (error) {
        if (isAbortError(error)) {
          throw new ApiError({
            status: 0,
            title: 'Request cancelled.',
            isAborted: true,
          });
        }

        throw new ApiError({
          status: 0,
          title: 'Unable to reach the server. Please check your connection and try again.',
          isNetworkError: true,
        });
      }

      if (!response.ok) {
        const apiError = await parseApiError(response);
        if (response.status === 401 && options.auth) {
          config.onUnauthorized?.();
        }
        throw apiError;
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const text = await response.text();
      if (!text.trim()) {
        return undefined as T;
      }

      return JSON.parse(text) as T;
    },
  };
}
