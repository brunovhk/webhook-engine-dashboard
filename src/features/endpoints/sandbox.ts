import { parseUrl } from '../../shared/lib/parseUrl';

/** The backend's `SANDBOX_BASE_URL` in its Compose file. */
export const DEFAULT_SANDBOX_ORIGIN = 'http://api:3000';

export const SANDBOX_RECEIVERS = [
  'ok',
  'flaky',
  'always-fail',
  'slow',
] as const;

const PATHS = SANDBOX_RECEIVERS.map((name) => `/sandbox/receiver/${name}`);

/**
 * The browser cannot ask for the sandbox origin, so it is read from an endpoint
 * that already points to a receiver, such as the seeded ones.
 */
export function sandboxOrigin(urls: readonly string[]): string {
  for (const value of urls) {
    const url = parseUrl(value);
    if (url && PATHS.includes(url.pathname)) return url.origin;
  }
  return DEFAULT_SANDBOX_ORIGIN;
}
