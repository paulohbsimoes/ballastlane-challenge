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
      const payload =
        request.imdbId !== undefined && request.imdbId !== null
          ? { title: request.title, imdbId: request.imdbId }
          : { title: request.title };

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
