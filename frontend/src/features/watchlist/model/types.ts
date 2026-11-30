export type WatchlistStatus = 'planned' | 'watched';

export type WatchlistFilter = 'all' | WatchlistStatus;

export interface WatchlistEntry {
  id: string;
  title: string;
  status: WatchlistStatus;
  imdbId: string | null;
  year: number | null;
  director: string | null;
  posterUrl: string | null;
}

export interface AddWatchlistEntryRequest {
  title: string;
  imdbId?: string | null;
  year?: number | null;
  director?: string | null;
  posterUrl?: string | null;
}

export interface UpdateWatchlistEntryRequest {
  title: string;
  status: WatchlistStatus;
  year?: number | null;
  director?: string | null;
  posterUrl?: string | null;
}

export interface MovieCoverResponse {
  posterUrl: string | null;
  year: number | null;
  director: string | null;
}

export interface MovieSearchItem {
  title: string;
  imdbId: string;
  year: number | null;
  director: string | null;
  posterUrl: string | null;
}

export interface MovieSearchResponse {
  items: MovieSearchItem[];
  page: number;
  totalResults: number;
}
