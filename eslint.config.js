// Root ESLint config: what `eslint` uses for a file with no `eslint.config.js` in a closer folder (ESLint 10 looks the
// config up from each linted file, so the apps and `packages/cli` use their own): `packages/*` except `cli`,
// `scripts/` and `tooling/`, and what the pre-commit hook (lint-staged) runs from here. It is Holocron's shared config
// as its README composes it for a React package.
import { fileURLToPath } from "node:url";

import { base, packageJson, typescript } from "@theholocron/eslint-config";
import { react } from "@theholocron/eslint-config/react";
import { vitest } from "@theholocron/eslint-config/vitest";

export default [
	...base(),
	...typescript(),
	...react(),
	...vitest(),
	...packageJson(),
	// Resolve each package's `tsconfig.json` from this folder, not from the folder `eslint` was started in: the
	// pre-commit hook lints from the repository root, where several configs apply and the parser cannot choose.
	{
		languageOptions: {
			parserOptions: { tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)) },
		},
	},
	// Holocron's react() does not set the version, and the plugin warns on every run without it.
	{ settings: { react: { version: "detect" } } },
];
