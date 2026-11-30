import { describe, expect, it } from 'vitest';
import {
  normalizeMovieDirector,
  normalizeMovieTitle,
  parseMovieYear,
  validateMovieDirector,
  validateMovieTitle,
  validateMovieYear,
} from './validation';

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

  it('validates and parses optional movie year between 1888 and 2100', () => {
    expect(validateMovieYear('')).toBeUndefined();
    expect(validateMovieYear('   ')).toBeUndefined();
    expect(parseMovieYear('   ')).toBeNull();

    expect(validateMovieYear('1888')).toBeUndefined();
    expect(validateMovieYear(' 1999 ')).toBeUndefined();
    expect(validateMovieYear('2100')).toBeUndefined();
    expect(parseMovieYear(' 1999 ')).toBe(1999);

    expect(validateMovieYear('1887')).toBeDefined();
    expect(validateMovieYear('2101')).toBeDefined();
    expect(validateMovieYear('99')).toBeDefined();
    expect(validateMovieYear('1999.5')).toBeDefined();
    expect(validateMovieYear('abcd')).toBeDefined();
  });

  it('validates and normalizes optional director up to 200 characters', () => {
    expect(validateMovieDirector('')).toBeUndefined();
    expect(validateMovieDirector('   ')).toBeUndefined();
    expect(normalizeMovieDirector('   ')).toBeNull();

    expect(validateMovieDirector('  Denis Villeneuve  ')).toBeUndefined();
    expect(normalizeMovieDirector('  Denis Villeneuve  ')).toBe('Denis Villeneuve');
    expect(validateMovieDirector(`  ${'a'.repeat(200)}  `)).toBeUndefined();
    expect(validateMovieDirector('a'.repeat(201))).toBeDefined();
  });
});
