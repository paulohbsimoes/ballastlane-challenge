export function normalizeBaseUrl(value?: string): string {
  if (!value) {
    return '';
  }

  return value.trim().replace(/\/+$/, '');
}

export const env = {
  authApiUrl: normalizeBaseUrl(import.meta.env.VITE_AUTH_API_URL),
  watchlistApiUrl: normalizeBaseUrl(import.meta.env.VITE_WATCHLIST_API_URL),
} as const;
