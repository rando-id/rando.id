import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    exclude: ['node_modules', '.next', 'dist'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'html', 'json-summary', 'cobertura'],
      // App Router routes live in `app/`, helpers in `src/`. Include both.
      include: ['app/**/*.ts', 'src/**/*.ts'],
      exclude: [
        '**/__tests__/**',
        '**/*.test.ts',
        '**/*.d.ts',
        // Next.js scaffolding the user didn't write.
        'app/**/layout.tsx',
        'app/**/error.tsx',
      ],
      // Measured: 99% lines / 93.3% branches / 100% functions. What is
      // left is unreachable from a handler test: the module-load
      // collision throw in openapi.json/spec.ts, `?? ''` fallbacks after
      // a split, and parseNear's duplicate defensive checks. The floor
      // sits just under that so coverage cannot regress.
      thresholds: { lines: 97, functions: 100, branches: 90, statements: 97 },
    },
  },
  resolve: {
    // Next.js's `@/...` alias points at apps/api/src — mirror it here so
    // route handlers can import `@/lib/...` in tests too.
    alias: {
      '@': resolve(here, 'src'),
    },
  },
})
