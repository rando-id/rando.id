// Rule: no call to a vendor except through Holocron's clients (`@theholocron/*-client`, built on
// `@theholocron/http-client`). Rando's own API is called through `@rando/api-client`, the one place that may use `fetch`.
// Every ESLint config in the repository spreads this in, because ESLint 10 reads the config closest to each file.
import type { Linter } from "eslint";

const MESSAGE =
	"Call vendors through Holocron's clients (@theholocron/*-client over @theholocron/http-client), and Rando's own API through @rando/api-client.";

const config: Linter.Config[] = [
	{
		rules: {
			"no-restricted-globals": ["error", { name: "fetch", message: MESSAGE }],
			"no-restricted-properties": [
				"error",
				...["globalThis", "window", "global", "self"].map((object) => ({
					object,
					property: "fetch",
					message: MESSAGE,
				})),
			],
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["axios", "got", "ky", "undici", "node-fetch", "cross-fetch", "isomorphic-fetch"],
							message: MESSAGE,
						},
						{
							group: ["@octokit/*", "octokit", "@vercel/sdk", "@neondatabase/api-client", "stripe"],
							message: `A vendor SDK is a client of its own. ${MESSAGE}`,
						},
					],
				},
			],
		},
	},
	// A test replaces `fetch` with a stub; that is not a call to a vendor.
	{
		files: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
		rules: { "no-restricted-globals": "off", "no-restricted-properties": "off" },
	},
	// The Rando API client is where a call to the Rando API is made.
	{
		files: ["packages/api-client/src/**/*.ts"],
		rules: { "no-restricted-globals": "off" },
	},
];

export default config;
