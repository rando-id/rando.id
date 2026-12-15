import { defineConfig } from 'vitest/config'

// Only the non-visual layer (src/lib) runs under vitest: the token cache, the
// API-client hook and the TanStack Query hooks. Expo and Clerk modules are
// mocked in each test. The screens and App.tsx render Tamagui / React Native
// components, which need react-native-web or jest-expo to mount; that is a
// separate toolchain (see the coverage exclusions below).
export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'cobertura', 'json-summary'],
      reportsDirectory: 'coverage',
      include: ['src/lib/**/*.ts'],
      exclude: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
    },
  },
})
