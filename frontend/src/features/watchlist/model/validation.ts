export const MAX_MOVIE_TITLE_LENGTH = 200;
export const MIN_MOVIE_YEAR = 1888;
export const MAX_MOVIE_YEAR = 2100;
export const MAX_MOVIE_DIRECTOR_LENGTH = 200;
export const MAX_MOVIE_POSTER_URL_LENGTH = 2048;

export function normalizeMovieTitle(title: string): string {
  return title.trim();
}

export function validateMovieTitle(title: string): string | undefined {
  const trimmed = normalizeMovieTitle(title);
  if (trimmed.length === 0) {
    return 'Title is required.';
  }
  if (trimmed.length > MAX_MOVIE_TITLE_LENGTH) {
    return `Title must be at most ${MAX_MOVIE_TITLE_LENGTH} characters.`;
  }
  return undefined;
}

export function parseMovieYear(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^\d{4}$/.test(trimmed)) {
    return null;
  }
  const year = Number.parseInt(trimmed, 10);
  if (year < MIN_MOVIE_YEAR || year > MAX_MOVIE_YEAR) {
    return null;
  }
  return year;
}

export function validateMovieYear(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (parseMovieYear(trimmed) === null) {
    return `Year must be a whole number between ${MIN_MOVIE_YEAR} and ${MAX_MOVIE_YEAR}.`;
  }
  return undefined;
}

export function normalizeMovieDirector(director: string): string | null {
  const trimmed = director.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function validateMovieDirector(director: string): string | undefined {
  const normalized = normalizeMovieDirector(director);
  if (normalized && normalized.length > MAX_MOVIE_DIRECTOR_LENGTH) {
    return `Director must be at most ${MAX_MOVIE_DIRECTOR_LENGTH} characters.`;
  }
  return undefined;
}

export function normalizeMoviePosterUrl(posterUrl: string): string | null {
  const trimmed = posterUrl.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function validateMoviePosterUrl(posterUrl: string): string | undefined {
  const normalized = normalizeMoviePosterUrl(posterUrl);
  if (!normalized) {
    return undefined;
  }
  if (normalized.length > MAX_MOVIE_POSTER_URL_LENGTH) {
    return `Poster URL must be a valid HTTP or HTTPS URL up to ${MAX_MOVIE_POSTER_URL_LENGTH} characters.`;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `Poster URL must be a valid HTTP or HTTPS URL up to ${MAX_MOVIE_POSTER_URL_LENGTH} characters.`;
    }
  } catch {
    return `Poster URL must be a valid HTTP or HTTPS URL up to ${MAX_MOVIE_POSTER_URL_LENGTH} characters.`;
  }
  return undefined;
}
