import { env } from '../../../config/env';
import { createHttpClient } from '../../../lib/http/httpClient';
import { tokenStorage } from '../../auth/state/tokenStorage';
import type { MovieCoverResponse, MovieSearchResponse } from '../model/types';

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
    lookupCover(title: string, year?: number | null, signal?: AbortSignal): Promise<MovieCoverResponse> {
      const params = new URLSearchParams({ title });
      if (year !== undefined && year !== null) {
        params.set('year', String(year));
      }

      return client.request<MovieCoverResponse>(`/api/movies/cover?${params.toString()}`, {
        method: 'GET',
        auth: true,
        signal,
      });
    },
  };
}
