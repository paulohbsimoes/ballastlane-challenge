export const MAX_MOVIE_TITLE_LENGTH = 200;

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
