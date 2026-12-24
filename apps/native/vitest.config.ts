import { coverage } from "@theholocron/vitest-config/coverage";
import { react } from "@theholocron/vitest-config/react";
import { defineConfig } from "vitest/config";

// src/lib (token cache, API-client hook, TanStack Query hooks) and src/screens
// run under vitest + jsdom. The screens render with a DOM stand-in for the
// `tamagui` primitives (src/test/tamagui-mock.tsx), because real Tamagui needs
// react-native-web and its compiler config; the screens' logic does not depend
// on styling. Expo, Clerk and the hooks layer are mocked in each test.
// App.tsx (provider wiring and routing) is not covered yet.
export default defineConfig(
	react({
		globals: false,
		// The tests import what they use; the preset's jest-dom matchers are not installed here.
		setupFiles: [],
		include: ["src/**/*.test.{ts,tsx}"],
		coverage: {
			...coverage,
			reporter: ["text", "lcov", "cobertura", "json-summary"],
			reportsDirectory: "coverage",
			include: ["src/lib/**/*.ts", "src/screens/**/*.tsx"],
			exclude: [...coverage.exclude, "src/**/__tests__/**", "src/**/*.test.{ts,tsx}", "src/**/*.d.ts"],
			thresholds: {
				"src/lib/**/*.ts": { lines: 100, functions: 100, branches: 100, statements: 100 },
				// The screens keep a few defensive `if (!contact) return` guards
				// and a `locationNameTouched` check that no user action can reach
				// (the controls only render once the data exists), so statements
				// and branches sit just under 100.
				"src/screens/**/*.tsx": {
					lines: 100,
					functions: 100,
					branches: 96,
					statements: 98,
				},
			},
		},
	})
);
