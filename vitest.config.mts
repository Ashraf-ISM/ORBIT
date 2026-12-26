import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
      'server-only': path.resolve(rootDir, './tests/setup/server-only-mock.ts'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup/vitest.setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: [
        'src/lib/money/**',
        'src/lib/dates/**',
        'src/lib/entitlements/**',
        'src/lib/auth/**',
        'src/lib/security/**',
        'src/lib/monitoring/redaction.ts',
        'src/lib/offline/sync-logic.ts',
        'src/lib/i18n/**',
        'src/features/*/domain/**',
      ],
    },
  },
});
