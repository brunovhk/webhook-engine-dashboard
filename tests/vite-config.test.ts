// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { describe, expect, it, vi } from 'vitest';
import viteConfig from '../vite.config.ts';

const envEntry = fileURLToPath(
  new URL('../src/core/config/env.ts', import.meta.url),
);

describe('vite config', () => {
  it.each(['server', 'preview'] as const)(
    'pins the port and proxies the API on the %s',
    (name) => {
      vi.stubEnv('VITE_API_BASE_URL', '/backend');
      vi.stubEnv('VITE_API_PROXY_TARGET', 'http://api.test:4000');

      const config = viteConfig({ mode: 'test', command: 'serve' });

      expect(config[name]).toMatchObject({
        port: 5173,
        strictPort: true,
        proxy: { '^/backend/': { target: 'http://api.test:4000' } },
      });
    },
  );

  it('keeps the proxy target out of the browser bundle', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '/backend');
    vi.stubEnv('VITE_API_PROXY_TARGET', 'http://internal-proxy-target.test');
    vi.stubEnv('VITE_UNUSED', 'unused-env-sentinel');

    const result = await build({
      configFile: false,
      logLevel: 'silent',
      build: {
        write: false,
        lib: { entry: envEntry, formats: ['es'] },
      },
    });
    const code = JSON.stringify(result);

    expect(code).toContain('/backend');
    expect(code).not.toContain('internal-proxy-target');
    expect(code).not.toContain('unused-env-sentinel');
  }, 30_000);
});
