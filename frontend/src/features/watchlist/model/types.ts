export type WatchlistStatus = 'planned' | 'watched';

export type WatchlistFilter = 'all' | WatchlistStatus;

export interface WatchlistEntry {
  id: string;
  title: string;
  status: WatchlistStatus;
  imdbId: string | null;
}

export interface AddWatchlistEntryRequest {
  title: string;
  imdbId?: string | null;
}

export interface UpdateWatchlistEntryRequest {
  title: string;
  status: WatchlistStatus;
}

export interface MovieSearchItem {
  title: string;
  imdbId: string;
}

export interface MovieSearchResponse {
  items: MovieSearchItem[];
  page: number;
  totalResults: number;
}
