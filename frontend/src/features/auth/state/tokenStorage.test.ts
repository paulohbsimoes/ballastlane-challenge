import { describe, expect, it } from 'vitest';
import { tokenStorage } from './tokenStorage';

describe('tokenStorage', () => {
  it('stores, reads, and clears access token in sessionStorage', () => {
    expect(tokenStorage.getToken()).toBeNull();
    tokenStorage.setToken('jwt-123');
    expect(tokenStorage.getToken()).toBe('jwt-123');
    expect(window.sessionStorage.getItem('ballastlane.accessToken')).toBe('jwt-123');

    tokenStorage.clearToken();
    expect(tokenStorage.getToken()).toBeNull();
  });
});
