import { coverage } from "@theholocron/vitest-config/coverage";
import { node } from "@theholocron/vitest-config/node";
import { defineConfig } from "vitest/config";

// `src/index.ts` is a barrel of re-exports; `src/generated.ts` is the output of `pnpm generate`
// (openapi-typescript), not hand-written. 100% across the board is locked: anything new without a test fails.
export default defineConfig(
	node({
		globals: false,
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
				"src/index.ts",
				"src/generated.ts",
			],
			thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
		},
	})
);
