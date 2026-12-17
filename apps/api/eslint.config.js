import { fileURLToPath } from 'node:url'

import { base, packageJson, typescript } from '@theholocron/eslint-config'
import { next } from '@theholocron/eslint-config/next'
import { react } from '@theholocron/eslint-config/react'
import { vitest } from '@theholocron/eslint-config/vitest'

// Holocron's `nextApp()` bundle without its Storybook and Cypress parts: this app has neither.
export default [
	...base(),
	...typescript(),
	...react(),
	...next(),
	...vitest(),
	...packageJson(),
	// Resolve each package's `tsconfig.json` from this folder, not from the folder `eslint` was started in: the
	// pre-commit hook lints from the repository root, where several configs apply and the parser cannot choose.
	{
		languageOptions: {
			parserOptions: { tsconfigRootDir: fileURLToPath(new URL('.', import.meta.url)) },
		},
	},
	// Holocron's react() does not set the version, and the plugin warns on every run without it.
	{ settings: { react: { version: 'detect' } } },
	// The Next.js rules look for the app (`app/`) next to where `eslint` was started; from the repository root that is the wrong folder.
	{ settings: { next: { rootDir: fileURLToPath(new URL('.', import.meta.url)) } } },
	// Next.js writes `next-env.d.ts` itself (with a triple-slash reference) on every `next dev` and `next build`.
	{ ignores: ['next-env.d.ts'] },
	// `requireCurrentUser()` throws a `Response` (401) and every route handler catches it with
	// `e instanceof Response`. Keep the rule on for everything else.
	{
		files: ['src/lib/current-user.ts'],
		rules: {
			'@typescript-eslint/only-throw-error': [
				'error',
				{ allow: [{ from: 'lib', name: 'Response' }] },
			],
		},
	},
]
