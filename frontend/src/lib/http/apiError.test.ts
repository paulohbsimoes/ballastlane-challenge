import { describe, expect, it } from 'vitest';
import { ApiError, defaultStatusMessage, isAbortError, parseApiError } from './apiError';

describe('apiError', () => {
  it.each([
    [400, 'Please check your input and try again.'],
    [401, 'Authentication is required. Please sign in again.'],
    [403, 'You do not have permission to perform this action.'],
    [404, 'The requested item was not found.'],
    [409, 'This action conflicts with existing data.'],
    [502, 'The movie search provider returned an invalid response.'],
    [503, 'The service is temporarily unavailable.'],
    [504, 'The request timed out. Please try again.'],
    [500, 'Something went wrong. Please try again.'],
  ])('returns default status message for HTTP %i', (status, expected) => {
    expect(defaultStatusMessage(status)).toBe(expected);
  });

  it('prefers detail, then title, then default status message in ApiError', () => {
    const withDetail = new ApiError({ status: 400, title: 'Bad Request', detail: '  Specific detail  ' });
    expect(withDetail.message).toBe('Specific detail');

    const withTitleOnly = new ApiError({ status: 400, title: '  Custom title  ', detail: '   ' });
    expect(withTitleOnly.message).toBe('Custom title');

    const withFallback = new ApiError({ status: 503, title: '   ' });
    expect(withFallback.message).toBe('The service is temporarily unavailable.');
  });

  it('looks up firstFieldError case-insensitively', () => {
    const err = new ApiError({
      status: 400,
      title: 'Validation failed',
      fieldErrors: { posterurl: ['Invalid URL.', 'Must use http or https.'] },
    });

    expect(err.firstFieldError('posterUrl')).toBe('Invalid URL.');
    expect(err.firstFieldError('POSTERURL')).toBe('Invalid URL.');
    expect(err.firstFieldError('title')).toBeUndefined();
  });

  it('parses empty body, invalid JSON, and failed text reads using status fallback', async () => {
    const empty = await parseApiError(new Response('   ', { status: 404 }));
    expect(empty.status).toBe(404);
    expect(empty.message).toBe('The requested item was not found.');

    const invalidJson = await parseApiError(new Response('<html>Gateway Error</html>', { status: 502 }));
    expect(invalidJson.status).toBe(502);
    expect(invalidJson.message).toBe('The movie search provider returned an invalid response.');

    const failingResponse = {
      status: 504,
      text: () => Promise.reject(new Error('stream broken')),
    } as unknown as Response;
    const failedRead = await parseApiError(failingResponse);
    expect(failedRead.status).toBe(504);
    expect(failedRead.message).toBe('The request timed out. Please try again.');
  });

  it('normalizes array and string field errors while ignoring malformed entries', async () => {
    const response = new Response(
      JSON.stringify({
        title: '   ',
        detail: '   ',
        errors: {
          Title: ['Too long.', '', 42],
          Director: 'Single string error',
          EmptyString: '   ',
          EmptyArray: ['  ', null],
          NumberField: 123,
        },
      }),
      { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
    );

    const parsed = await parseApiError(response);
    expect(parsed.message).toBe('Please check your input and try again.');
    expect(parsed.fieldErrors).toEqual({
      title: ['Too long.'],
      director: ['Single string error'],
    });

    const arrayErrorsResponse = new Response(
      JSON.stringify({ title: 'Bad Request', errors: ['not-an-object'] }),
      { status: 400 },
    );
    const parsedArrayErrors = await parseApiError(arrayErrorsResponse);
    expect(parsedArrayErrors.fieldErrors).toEqual({});
  });

  it('identifies DOMException AbortError accurately', () => {
    expect(isAbortError(new DOMException('Aborted', 'AbortError'))).toBe(true);
    expect(isAbortError(new DOMException('Other', 'NotAllowedError'))).toBe(false);
    expect(isAbortError(new Error('AbortError'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
});
