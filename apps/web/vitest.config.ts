import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [react()],
	test: {
		environment: "jsdom",
		globals: true,
		setupFiles: ["./vitest.setup.ts"],
		include: ["src/**/*.test.{ts,tsx}", "__tests__/**/*.test.{ts,tsx}"],
		exclude: ["node_modules", ".next", "dist"],
		coverage: {
			provider: "v8",
			reporter: ["text", "lcov", "cobertura"],
			reportsDirectory: "coverage",
			include: ["src/**/*.{ts,tsx}", "proxy.ts"],
			exclude: [
				"src/**/__tests__/**",
				"src/**/*.test.{ts,tsx}",
				"src/**/*.d.ts",
				"src/test/**",
				// Test helpers, not product code.
				"src/test/**",
				// MapPicker needs WebGL/canvas — not testable in jsdom.
				"src/features/contacts/MapPicker.tsx",
				// Tamagui provider is a thin wrapper around TamaguiProvider with no logic.
				"src/providers/Tamagui.tsx",
			],
			thresholds: { lines: 99, functions: 97, branches: 95, statements: 99 },
		},
	},
});
