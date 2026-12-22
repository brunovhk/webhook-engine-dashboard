import createClient from 'openapi-fetch';
import type { paths } from '../api/schema.gen';
import { env } from '../config/env';

/**
 * Typed client for the Webhook Engine API. Authentication is cookie only:
 * the browser never holds an API key.
 */
export const apiClient = createClient<paths>({
  // An absolute same-origin URL, which `Request` needs outside the browser.
  baseUrl: new URL(env.apiBaseUrl, window.location.origin).href,
  credentials: 'include',
});
