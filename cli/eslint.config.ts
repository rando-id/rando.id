import { fileURLToPath } from "node:url";

import library from "@theholocron/eslint-config/bundles/library";
import type { Linter } from "eslint";

import clients from "../eslint.clients";

const config: Linter.Config[] = [
	...library,
	...clients,
	// Resolve each package's `tsconfig.json` from this folder, not from the folder `eslint` was started in: the
	// pre-commit hook lints from the repository root, where several configs apply and the parser cannot choose.
	{
		languageOptions: {
			parserOptions: { tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)) },
		},
	},
];

export default config;
