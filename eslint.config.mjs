import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const __dirname = dirname(fileURLToPath(import.meta.url));
void __dirname;

const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'public/sw.js',
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    name: 'orbit/global-boundaries',
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/lib/supabase/browser', '**/lib/supabase/browser*'],
              message:
                'ADR-03: Browser-side Supabase client is forbidden. Use server-only BFF clients.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'orbit/admin-client-allowlist',
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/lib/supabase/admin.ts',
      'src/lib/rate-limit/**',
      'src/features/auth/server/account-deletion.ts',
      'src/features/settings/server/account-deletion.ts',
      'src/features/billing/server/**',
      'src/features/vault/server/storage.ts',
      'src/features/ai/server/**',
      'src/app/api/webhooks/**',
      'src/app/api/billing/**',
      'src/app/api/account/export/**',
      'src/app/api/calendar/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/lib/supabase/admin', '**/lib/supabase/admin*'],
              message:
                'Security boundary: lib/supabase/admin.ts may only be imported by allowlisted privileged server modules (see docs/architecture/06-software-architecture.md §2.1).',
            },
            {
              group: ['@/lib/supabase/browser', '**/lib/supabase/browser*'],
              message:
                'ADR-03: Browser-side Supabase client is forbidden. Use server-only BFF clients.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'orbit/routes-no-repositories',
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/features/*/server/repository*'],
              message:
                'Layer boundary: app routes must call feature queries/actions/services, never repositories directly.',
            },
            {
              group: ['@/lib/supabase/browser', '**/lib/supabase/browser*'],
              message: 'ADR-03: Browser-side Supabase client is forbidden.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'orbit/domain-pure',
    files: ['src/features/*/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['next/*', '@supabase/*', '@/lib/supabase/*'],
              message: 'Layer boundary: domain/ modules must stay pure and framework-independent.',
            },
          ],
        },
      ],
    },
  },
];

export default config;
