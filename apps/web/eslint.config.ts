import { fileURLToPath } from "node:url";

import { base, packageJson, typescript } from "@theholocron/eslint-config";
import { next } from "@theholocron/eslint-config/next";
import { react } from "@theholocron/eslint-config/react";
import { vitest } from "@theholocron/eslint-config/vitest";
import type { Linter } from "eslint";

import clients from "../../eslint.clients";

// Holocron's `nextApp()` bundle without its Storybook and Cypress parts: this app has neither.
const config: Linter.Config[] = [
	...base(),
	...typescript(),
	...react(),
	...next(),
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
	// The Next.js rules look for the app (`app/`) next to where `eslint` was started; from the repository root that is the wrong folder.
	{ settings: { next: { rootDir: fileURLToPath(new URL(".", import.meta.url)) } } },
];

export default config;
