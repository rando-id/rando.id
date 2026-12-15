import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    // PostGIS-dependent tests are slow (real Postgres + migrations) so
    // we keep them serialized and give them a generous timeout.
    pool: 'forks',
    maxWorkers: 1,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'html', 'json-summary', 'cobertura'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/__tests__/**',
        'src/**/*.test.ts',
        'src/**/*.d.ts',
        // Standalone scripts run via tsx, not imported by tests.
        'src/migrate.ts',
        'src/seed.ts',
        'src/reset.ts',
        'src/load-env.ts',
        // Type-only / barrel.
        'src/index.ts',
        'src/types.ts',
        // Vitest 4+ counts the branches of a file no test loads (v3 counted
        // none), so without a database, where queries.test.ts is skipped,
        // queries.ts would drag the 95% branch floor down. Leave it out of
        // the report exactly then; with a database it is measured in full.
        ...(process.env.DATABASE_URL_TEST ? [] : ['src/queries.ts']),
      ],
      // queries.test.ts skips entirely without DATABASE_URL_TEST, so the
      // floor depends on whether the integration run is active.
      //   With a database (PostGIS, `docker compose up postgres`, then a
      //   separate `rando_test` database): 100% lines, 93.5% branches. The
      //   uncovered branches are the "insert returned no row" guards.
      //   Functions are ~46% because schema.ts's pgTable definitions
      //   generate callable helpers no query exercises; the query
      //   functions themselves are at 100%.
      //   Without one, only client.ts and schema.ts load: ~42% lines.
      thresholds: process.env.DATABASE_URL_TEST
        ? { lines: 98, functions: 40, branches: 90, statements: 98 }
        : { lines: 40, functions: 5, branches: 95, statements: 40 },
    },
  },
})
