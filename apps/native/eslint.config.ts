import { fileURLToPath } from "node:url";

import { base, packageJson, typescript } from "@theholocron/eslint-config";
import { react } from "@theholocron/eslint-config/react";
import { vitest } from "@theholocron/eslint-config/vitest";
import type { Linter } from "eslint";

import clients from "../../eslint.clients";

const config: Linter.Config[] = [
	...base(),
	...typescript(),
	...react(),
	...vitest(),
	...packageJson(),
	...clients,
	// Resolve each package's `tsconfig.json` from this folder, not from the folder `eslint` was started in: the
	// pre-commit hook lints from the repository root, where several configs apply and the parser cannot choose.
	{
		languageOptions: {
			parserOptions: { tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)) },
		},
	},
	// Expo reads Metro's config as CommonJS (`require`), whatever the package's `type` says.
	{ files: ["metro.config.js"], rules: { "@typescript-eslint/no-require-imports": "off" } },
	// Expo starts the app from `main`; an `exports` map would not replace it.
	{ files: ["package.json"], rules: { "package-json/prefer-exports": "off" } },
];

export default config;
