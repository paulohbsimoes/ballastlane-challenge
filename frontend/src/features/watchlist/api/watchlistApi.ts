import { env } from '../../../config/env';
import { createHttpClient } from '../../../lib/http/httpClient';
import { tokenStorage } from '../../auth/state/tokenStorage';
import type {
  AddWatchlistEntryRequest,
  UpdateWatchlistEntryRequest,
  WatchlistEntry,
} from '../model/types';

export function createWatchlistApi(onUnauthorized?: () => void) {
  const client = createHttpClient({
    baseUrl: env.watchlistApiUrl,
    getAccessToken: () => tokenStorage.getToken(),
    onUnauthorized,
  });

  return {
    list(signal?: AbortSignal): Promise<WatchlistEntry[]> {
      return client.request<WatchlistEntry[]>('/api/watchlist', {
        method: 'GET',
        auth: true,
        signal,
      });
    },
    add(request: AddWatchlistEntryRequest): Promise<WatchlistEntry> {
      const payload: Record<string, unknown> = { title: request.title };
      if (request.imdbId !== undefined && request.imdbId !== null) {
        payload.imdbId = request.imdbId;
      }
      if (request.year !== undefined && request.year !== null) {
        payload.year = request.year;
      }
      if (request.director !== undefined && request.director !== null) {
        payload.director = request.director;
      }
      if (request.posterUrl !== undefined && request.posterUrl !== null) {
        payload.posterUrl = request.posterUrl;
      }

      return client.request<WatchlistEntry>('/api/watchlist', {
        method: 'POST',
        body: payload,
        auth: true,
      });
    },
    update(id: string, request: UpdateWatchlistEntryRequest): Promise<WatchlistEntry> {
      return client.request<WatchlistEntry>(`/api/watchlist/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: request,
        auth: true,
      });
    },
    remove(id: string): Promise<void> {
      return client.request<void>(`/api/watchlist/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        auth: true,
      });
    },
  };
}
