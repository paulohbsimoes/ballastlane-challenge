import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './apiError';
import { createHttpClient } from './httpClient';

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

describe('httpClient', () => {
  it('sends JSON request with Authorization header when auth is true and parses JSON response', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ id: '1', title: 'Inception', status: 'planned', imdbId: null }, 201),
    );
    const client = createHttpClient({
      baseUrl: 'https://watchlist.example.com',
      getAccessToken: () => 'jwt-token-value',
      fetchImpl: fetchMock,
    });

    const result = await client.request<{ id: string; title: string }>('/api/watchlist', {
      method: 'POST',
      body: { title: 'Inception' },
      auth: true,
    });

    expect(result).toEqual({ id: '1', title: 'Inception', status: 'planned', imdbId: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://watchlist.example.com/api/watchlist');
    expect(init?.method).toBe('POST');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer jwt-token-value');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init?.body).toBe(JSON.stringify({ title: 'Inception' }));
  });

  it('returns undefined for 204 No Content responses without attempting JSON parsing', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    const client = createHttpClient({
      baseUrl: '',
      getAccessToken: () => 'jwt-token',
      fetchImpl: fetchMock,
    });

    const result = await client.request<void>('/api/watchlist/abc', { method: 'DELETE', auth: true });
    expect(result).toBeUndefined();
  });

  it('returns undefined for 200 responses with an empty or whitespace body', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('   ', { status: 200 }));
    const client = createHttpClient({
      baseUrl: '',
      fetchImpl: fetchMock,
    });

    const result = await client.request<void>('/api/ping', { method: 'GET' });
    expect(result).toBeUndefined();
  });

  it('parses AuthApi detail-based ProblemDetails into ApiError', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(
        {
          type: 'https://tools.ietf.org/html/rfc9110#section-15.5.10',
          title: 'Conflict',
          status: 409,
          detail: 'An account with this email already exists.',
        },
        409,
        'application/problem+json',
      ),
    );
    const client = createHttpClient({ baseUrl: '', fetchImpl: fetchMock });

    await expect(
      client.request('/api/auth/register', { method: 'POST', body: { email: 'a@b.com', password: 'long password' } }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.status).toBe(409);
      expect(apiError.message).toBe('An account with this email already exists.');
      return true;
    });
  });

  it('parses MovieWatchlistApi title and field-keyed ValidationProblem errors', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(
        {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: {
            Title: ['Title must be between 1 and 200 characters.'],
            status: ['Status must be planned or watched.'],
          },
        },
        400,
        'application/problem+json',
      ),
    );
    const client = createHttpClient({ baseUrl: '', getAccessToken: () => 't', fetchImpl: fetchMock });

    await expect(
      client.request('/api/watchlist/123', { method: 'PUT', body: { title: '', status: 'bad' }, auth: true }),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.status).toBe(400);
      expect(apiError.fieldErrors.title).toEqual(['Title must be between 1 and 200 characters.']);
      expect(apiError.fieldErrors.status).toEqual(['Status must be planned or watched.']);
      return true;
    });
  });

  it('invokes onUnauthorized for authenticated 401 responses including empty bearer challenges', async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 }));
    const client = createHttpClient({
      baseUrl: '',
      getAccessToken: () => 'expired-jwt',
      onUnauthorized,
      fetchImpl: fetchMock,
    });

    await expect(client.request('/api/watchlist', { method: 'GET', auth: true })).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does NOT invoke onUnauthorized for anonymous 401 responses such as login', async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ title: 'Unauthorized', status: 401, detail: 'Email or password is invalid.' }, 401, 'application/problem+json'),
    );
    const client = createHttpClient({
      baseUrl: '',
      onUnauthorized,
      fetchImpl: fetchMock,
    });

    await expect(
      client.request('/api/auth/login', { method: 'POST', body: { email: 'a@b.com', password: 'wrong' }, auth: false }),
    ).rejects.toMatchObject({ status: 401, message: 'Email or password is invalid.' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('maps network errors and AbortErrors cleanly', async () => {
    const networkClient = createHttpClient({
      baseUrl: '',
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
    });
    await expect(networkClient.request('/api/watchlist', { method: 'GET' })).rejects.toMatchObject({
      isNetworkError: true,
      isAborted: false,
    });

    const abortErr = new DOMException('Aborted', 'AbortError');
    const abortClient = createHttpClient({
      baseUrl: '',
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(abortErr),
    });
    await expect(abortClient.request('/api/movies/search?title=a', { method: 'GET' })).rejects.toMatchObject({
      isAborted: true,
      isNetworkError: false,
    });
  });
});
