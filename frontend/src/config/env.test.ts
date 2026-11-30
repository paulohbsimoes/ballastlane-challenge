import { describe, expect, it } from 'vitest';
import { normalizeBaseUrl } from './env';

describe('normalizeBaseUrl', () => {
  it('returns empty string for undefined or blank values', () => {
    expect(normalizeBaseUrl(undefined)).toBe('');
    expect(normalizeBaseUrl('')).toBe('');
    expect(normalizeBaseUrl('   ')).toBe('');
  });

  it('trims surrounding whitespace and trailing slashes', () => {
    expect(normalizeBaseUrl('  https://api.example.com/  ')).toBe('https://api.example.com');
    expect(normalizeBaseUrl('http://localhost:5101///')).toBe('http://localhost:5101');
  });

  it('preserves clean origins unchanged', () => {
    expect(normalizeBaseUrl('https://watchlist.example.com')).toBe('https://watchlist.example.com');
  });
});
