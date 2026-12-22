import { describe, expect, it } from 'vitest';
import { createApiProxy, parseEnv } from './env.schema';

describe('parseEnv', () => {
  it.each([{}, { VITE_API_BASE_URL: '', VITE_API_PROXY_TARGET: '' }])(
    'applies defaults for %o',
    (source) => {
      expect(parseEnv(source)).toEqual({
        apiBaseUrl: '/api',
        apiProxyTarget: 'http://localhost:3000',
      });
    },
  );

  it.each([
    'https://api.example.com',
    '//api.example.com',
    '/api/',
    '/',
    'api',
  ])('rejects the base URL %s', (value) => {
    expect(() => parseEnv({ VITE_API_BASE_URL: value })).toThrow(
      /VITE_API_BASE_URL/,
    );
  });

  it.each(['localhost:3000', 'ftp://localhost', 'not a url'])(
    'rejects the proxy target %s',
    (value) => {
      expect(() => parseEnv({ VITE_API_PROXY_TARGET: value })).toThrow(
        /VITE_API_PROXY_TARGET/,
      );
    },
  );
});

describe('createApiProxy', () => {
  it('matches only the API prefix and strips it', () => {
    const proxy = createApiProxy(parseEnv({}));
    const [[pattern, options] = []] = Object.entries(proxy);

    expect(pattern).toBe('^/api/');
    expect(options?.rewrite('/api/events?page=2')).toBe('/events?page=2');
  });
});
