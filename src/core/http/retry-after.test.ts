import { describe, expect, it } from 'vitest';
import { toApiError } from './api-error';
import { parseRetryAfter } from './retry-after';

const NOW = Date.parse('2026-01-15T12:00:00.000Z');

describe('parseRetryAfter', () => {
  it.each([
    ['30', 30],
    ['0', 0],
    ['Thu, 15 Jan 2026 12:00:42 GMT', 42],
    ['Thu, 15 Jan 2026 11:00:00 GMT', 0],
    [null, 60],
    ['soon', 60],
  ])('reads %s as %i seconds', (value, seconds) => {
    expect(parseRetryAfter(value, NOW)).toBe(seconds);
  });
});

describe('toApiError', () => {
  it.each([
    [{ message: 'Nope' }, ['Nope']],
    [{ message: ['a', 'b'] }, ['a', 'b']],
    ['', ['Request failed with status 502']],
    [undefined, ['Request failed with status 502']],
    ['<html>', ['Request failed with status 502']],
  ])('normalizes the body %o', (body, messages) => {
    const error = toApiError(new Response(null, { status: 502 }), body);

    expect(error.messages).toEqual(messages);
    expect(error.retryAfterSeconds).toBeUndefined();
  });

  it('reads Retry-After on 429', () => {
    const response = new Response(null, {
      status: 429,
      headers: { 'Retry-After': '7' },
    });

    expect(toApiError(response, {}).retryAfterSeconds).toBe(7);
  });
});
