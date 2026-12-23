// Lazy adapter factory. Each adapter validates its own env vars on
// instantiation, so a command only needs the variables it uses.
//
// Neon: `NEON_API_KEY`, scoped to the project the branches live in.
// Clerk: `CLERK_SECRET_KEY` (`sk_test_*` for the development instance, `sk_live_*` for production). The secret key
// decides which Clerk instance a command talks to, so it is read from the environment and never from a flag or a
// file; run the command with the layer's Environment loaded (`op run --environment <id> -- rando create users ...`).

import { z } from "zod";

import { ClerkCliAdapter } from "./adapters/clerk-cli";
import { NeonDbProvider } from "./adapters/neon";
import { OpCliReader } from "./adapters/op";
import type { ClerkProvider } from "./domain/clerk";
import type { DbProvider } from "./domain/db";
import { MissingConfigError } from "./domain/errors";
import type { SecretReader } from "./domain/secrets";

const NeonEnv = z.object({
	NEON_API_KEY: z.string().min(1),
});

const ClerkEnv = z.object({
	CLERK_SECRET_KEY: z.string().min(1),
});

export interface Adapters {
	db(): DbProvider;
	clerk(): ClerkProvider;
	secrets(): SecretReader;
}

/**
 * Build the lazy adapter set. Each getter reads the env vars its adapter
 * requires; throws MissingConfigError if a required var is unset.
 */
export function createAdapters(env: NodeJS.ProcessEnv = process.env): Adapters {
	return {
		db: () => {
			const parsed = NeonEnv.safeParse(env);
			if (!parsed.success) throw missingVar(parsed.error, "neon");
			return new NeonDbProvider({ apiKey: parsed.data.NEON_API_KEY });
		},
		secrets: () => new OpCliReader(),
		clerk: () => {
			const parsed = ClerkEnv.safeParse(env);
			if (!parsed.success) throw missingVar(parsed.error, "clerk");
			return new ClerkCliAdapter({ secretKey: parsed.data.CLERK_SECRET_KEY });
		},
	};
}

function missingVar(error: z.ZodError, adapter: string): MissingConfigError {
	const first = error.issues[0];
	const variable = first?.path[0]?.toString() ?? "<unknown>";
	return new MissingConfigError(variable, adapter);
}
