import { parseEnv } from './env.schema';

// Name each variable: passing `import.meta.env` whole would make Vite inline
// every `VITE_` value, including the proxy target, into the public bundle.
const { apiBaseUrl } = parseEnv({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
});

export const env = { apiBaseUrl };
