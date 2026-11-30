import { env } from '../../../config/env';
import { createHttpClient } from '../../../lib/http/httpClient';
import { tokenStorage } from '../../auth/state/tokenStorage';
import type { MovieSearchResponse } from '../model/types';

export function createMovieSearchApi(onUnauthorized?: () => void) {
  const client = createHttpClient({
    baseUrl: env.watchlistApiUrl,
    getAccessToken: () => tokenStorage.getToken(),
    onUnauthorized,
  });

  return {
    search(title: string, page = 1, signal?: AbortSignal): Promise<MovieSearchResponse> {
      const params = new URLSearchParams({
        title,
        page: String(page),
      });

      return client.request<MovieSearchResponse>(`/api/movies/search?${params.toString()}`, {
        method: 'GET',
        auth: true,
        signal,
      });
    },
  };
}
