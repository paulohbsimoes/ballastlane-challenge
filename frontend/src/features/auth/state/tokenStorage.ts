const ACCESS_TOKEN_STORAGE_KEY = 'ballastlane.accessToken';

export const tokenStorage = {
  getToken(): string | null {
    try {
      return window.sessionStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  },
  setToken(token: string): void {
    try {
      window.sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
    } catch {
      // Ignore storage quota / privacy mode write errors; in-memory state still works for the current view.
    }
  },
  clearToken(): void {
    try {
      window.sessionStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
  },
};
