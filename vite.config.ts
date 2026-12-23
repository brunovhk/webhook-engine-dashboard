import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { createApiProxy, parseEnv } from './src/core/config/env.schema.ts';

export default defineConfig(({ mode }) => {
  const env = parseEnv(loadEnv(mode, import.meta.dirname, 'VITE_'));

  return {
    plugins: [react(), tailwindcss()],
    build: {
      // An inlined font or image would be a `data:` URL, which the
      // Content-Security-Policy refuses for fonts.
      assetsInlineLimit: 0,
      rolldownOptions: {
        output: {
          // React and the router change rarely, so browsers keep this chunk
          // across releases.
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              },
            ],
          },
        },
      },
    },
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
