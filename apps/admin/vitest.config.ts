import { coverage } from "@theholocron/vitest-config/coverage";
import { node } from "@theholocron/vitest-config/node";
import { defineConfig } from "vitest/config";

export default defineConfig(
	node({
		globals: false,
		include: ["__tests__/**/*.test.ts"],
		exclude: ["node_modules", ".next"],
		coverage: {
			...coverage,
			reporter: ["text", "lcov", "cobertura"],
			reportsDirectory: "coverage",
			// Only the files that hold logic: the access gate, the token route and the response
			// headers. app/ is static markup around Clerk components.
			include: ["proxy.ts", "next.config.ts", "app/me/token/route.ts"],
			exclude: [...coverage.exclude, "**/__tests__/**", "**/*.test.{ts,tsx}", "**/*.d.ts"],
			thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
		},
	})
);
