import { coverage } from "@theholocron/vitest-config/coverage";
import { node } from "@theholocron/vitest-config/node";
import { defineConfig } from "vitest/config";

export default defineConfig(
	node({
		globals: false,
		include: ["src/**/*.test.ts"],
		coverage: {
			...coverage,
			reporter: ["text", "lcov", "cobertura", "json-summary"],
			reportsDirectory: "coverage",
			include: ["src/**/*.ts"],
			exclude: [...coverage.exclude, "src/**/__tests__/**", "src/**/*.test.ts", "src/**/*.d.ts"],
			thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
		},
	})
);
