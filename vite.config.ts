import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { createApiProxy, parseEnv } from './src/core/config/env.schema.ts';

export default defineConfig(({ mode }) => {
  const env = parseEnv(loadEnv(mode, import.meta.dirname, 'VITE_'));

  return {
    plugins: [react(), tailwindcss()],
    server: {
      // The backend CSRF check compares Origin against CORS_ORIGINS exactly,
      // so silently moving to another port would break every mutation.
      port: 5173,
      strictPort: true,
      proxy: createApiProxy(env),
    },
    preview: {
      port: 5173,
      strictPort: true,
      proxy: createApiProxy(env),
    },
  };
});
