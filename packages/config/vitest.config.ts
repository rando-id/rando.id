import { coverage } from "@theholocron/vitest-config/coverage";
import { node } from "@theholocron/vitest-config/node";
import { defineConfig } from "vitest/config";

export default defineConfig(
	node({
		globals: false,
		include: ["src/**/*.test.ts"],
		coverage: {
			...coverage,
			reporter: ["text", "lcov", "html", "json-summary", "cobertura"],
			include: ["src/**/*.ts"],
			exclude: [
				...coverage.exclude,
				"src/**/__tests__/**",
				"src/**/*.test.ts",
				"src/**/*.d.ts",
				"src/index.ts",
				"src/themes/example.theme.ts",
			],
			thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
		},
	})
);
