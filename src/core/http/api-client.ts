import createClient from 'openapi-fetch';
import type { paths } from '../api/schema.gen';
import { env } from '../config/env';
import { createSessionFetch } from './session-fetch';
import { createSessionManager } from './session-manager';

const SESSION_TIMEOUT_MS = 10_000;

/**
 * The typed Webhook Engine client and the session behind it. Authentication is
 * cookie only: the browser never holds an API key.
 */
export function createApi() {
  const options = {
    // An absolute same-origin URL, which `Request` needs outside the browser.
    baseUrl: new URL(env.apiBaseUrl, window.location.origin).href,
    credentials: 'include',
  } as const satisfies Parameters<typeof createClient>[0];

  // Session and health calls must not trigger a renewal themselves.
  const publicClient = createClient<paths>(options);
  const session = createSessionManager({
    probe: async () =>
      (
        await publicClient.GET('/endpoints', {
          params: { query: { limit: 1 } },
          signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
        })
      ).response,
    start: async () =>
      (
        await publicClient.POST('/auth/demo-session', {
          signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
        })
      ).response,
    end: async () =>
      (
        await publicClient.POST('/auth/logout', {
          signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
        })
      ).response,
  });
  const client = createClient<paths>({
    ...options,
    fetch: createSessionFetch(session),
  });

  return { client, publicClient, session };
}

export type Api = ReturnType<typeof createApi>;
