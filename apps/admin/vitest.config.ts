import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "node",
		globals: false,
		include: ["__tests__/**/*.test.ts"],
		exclude: ["node_modules", ".next"],
		coverage: {
			provider: "v8",
			reporter: ["text", "lcov", "cobertura"],
			reportsDirectory: "coverage",
			// Only the files that hold logic: the access gate, the token route and the response
			// headers. app/ is static markup around Clerk components.
			include: ["proxy.ts", "next.config.ts", "app/me/token/route.ts"],
			exclude: ["**/__tests__/**", "**/*.test.{ts,tsx}", "**/*.d.ts"],
			thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
		},
	},
});
