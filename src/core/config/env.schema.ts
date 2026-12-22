import { z } from 'zod';

/**
 * Pure schema shared by the browser bundle and `vite.config.ts`.
 * It must not read `import.meta.env` or any Node API.
 */
const emptyToUndefined = (value: unknown): unknown =>
  value === '' ? undefined : value;

const envSchema = z.object({
  // Relative on purpose: the session cookie is SameSite=Lax, so the browser
  // must always reach the API through the dashboard's own origin.
  VITE_API_BASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(
        /^(\/[A-Za-z0-9_-]+)+$/,
        'must be a same-origin path such as "/api", without a trailing slash',
      )
      .default('/api'),
  ),
  VITE_API_PROXY_TARGET: z.preprocess(
    emptyToUndefined,
    z
      .url({ protocol: /^https?$/, error: 'must be an http(s) URL' })
      .default('http://localhost:3000'),
  ),
});

export interface Env {
  apiBaseUrl: string;
  apiProxyTarget: string;
}

export function parseEnv(source: unknown): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return {
    apiBaseUrl: result.data.VITE_API_BASE_URL,
    apiProxyTarget: result.data.VITE_API_PROXY_TARGET,
  };
}

/** Dev/preview reverse proxy. The browser's `Origin` header is left untouched. */
export function createApiProxy({ apiBaseUrl, apiProxyTarget }: Env) {
  return {
    [`^${apiBaseUrl}/`]: {
      target: apiProxyTarget,
      changeOrigin: true,
      rewrite: (path: string): string => path.slice(apiBaseUrl.length),
    },
  };
}
