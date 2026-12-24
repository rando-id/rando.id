import { coverage } from "@theholocron/vitest-config/coverage";
import { node } from "@theholocron/vitest-config/node";
import { defineConfig } from "vitest/config";

// `src/**/types.ts` are type-only modules: nothing executes.
export default defineConfig(
	node({
		globals: false,
		include: ["src/**/*.test.ts"],
		coverage: {
			...coverage,
			reporter: ["text", "lcov", "cobertura", "json-summary"],
			reportsDirectory: "coverage",
			include: ["src/**/*.ts"],
			exclude: [
				...coverage.exclude,
				"src/**/__tests__/**",
				"src/**/*.test.ts",
				"src/**/*.d.ts",
				"src/**/types.ts",
			],
			thresholds: { lines: 94, functions: 95, branches: 87, statements: 94 },
		},
	})
);
