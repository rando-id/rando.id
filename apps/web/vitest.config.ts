import { coverage } from "@theholocron/vitest-config/coverage";
import { react as reactPreset } from "@theholocron/vitest-config/react";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [react()],
	...reactPreset({
		setupFiles: ["./vitest.setup.ts"],
		// The pre-push hook runs every package's tests at once; a jsdom render of the picker took 5.5 s under that
		// load and passes alone in under one.
		testTimeout: 30_000,
		include: ["src/**/*.test.{ts,tsx}", "__tests__/**/*.test.{ts,tsx}"],
		exclude: ["node_modules", ".next", "dist"],
		coverage: {
			...coverage,
			reporter: ["text", "lcov", "cobertura"],
			reportsDirectory: "coverage",
			include: ["src/**/*.{ts,tsx}", "proxy.ts"],
			exclude: [
				...coverage.exclude,
				"src/**/__tests__/**",
				"src/**/*.test.{ts,tsx}",
				"src/**/*.d.ts",
				// Test helpers, not product code.
				"src/test/**",
				// MapPicker needs WebGL/canvas — not testable in jsdom.
				"src/features/contacts/MapPicker.tsx",
				// Tamagui provider is a thin wrapper around TamaguiProvider with no logic.
				"src/providers/Tamagui.tsx",
			],
			thresholds: { lines: 99, functions: 97, branches: 95, statements: 99 },
		},
	}),
});
