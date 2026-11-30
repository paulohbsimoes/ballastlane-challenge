import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokenStorage } from './tokenStorage';

describe('tokenStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores, reads, and clears access token in sessionStorage', () => {
    expect(tokenStorage.getToken()).toBeNull();
    tokenStorage.setToken('jwt-123');
    expect(tokenStorage.getToken()).toBe('jwt-123');
    expect(window.sessionStorage.getItem('ballastlane.accessToken')).toBe('jwt-123');

    tokenStorage.clearToken();
    expect(tokenStorage.getToken()).toBeNull();
  });

  it('gracefully handles sessionStorage errors in restricted environments', () => {
    const blockedError = new DOMException('Blocked', 'SecurityError');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw blockedError;
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw blockedError;
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw blockedError;
    });

    expect(tokenStorage.getToken()).toBeNull();
    expect(() => tokenStorage.setToken('jwt-123')).not.toThrow();
    expect(() => tokenStorage.clearToken()).not.toThrow();
  });
});
