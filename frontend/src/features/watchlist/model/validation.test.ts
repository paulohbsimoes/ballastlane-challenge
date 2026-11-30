import { describe, expect, it } from 'vitest';
import { normalizeMovieTitle, validateMovieTitle } from './validation';

describe('watchlist validation', () => {
  it('rejects blank or whitespace-only titles', () => {
    expect(validateMovieTitle('')).toBeDefined();
    expect(validateMovieTitle('   \t\n  ')).toBeDefined();
  });

  it('accepts 1 to 200 trimmed characters while preserving case and internal whitespace', () => {
    expect(validateMovieTitle(' A ')).toBeUndefined();
    expect(validateMovieTitle(`  ${'x'.repeat(200)}  `)).toBeUndefined();
    expect(normalizeMovieTitle('  The   Matrix  ')).toBe('The   Matrix');
  });

  it('rejects titles longer than 200 characters after trimming', () => {
    expect(validateMovieTitle('x'.repeat(201))).toBeDefined();
  });
});
