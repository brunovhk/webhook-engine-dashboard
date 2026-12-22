import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost:5173' } },
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      // `lcov` is what Codecov reads.
      reporter: ['text', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/core/api/schema.gen.ts', 'src/test/**', 'src/**/*.test.*'],
      // A little under the current numbers, so that a real drop fails.
      thresholds: {
        statements: 92,
        branches: 90,
        functions: 92,
        lines: 93,
      },
    },
  },
});
