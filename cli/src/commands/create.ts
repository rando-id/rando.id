// `rando create users` — create a Clerk user through the Backend API, for seeding a development or preview instance
// without the dashboard. `CLERK_SECRET_KEY` (from the environment) decides which Clerk instance the user lands in.

import { Command } from "commander";

import type { Adapters } from "../config";
import { MissingConfigError } from "../domain/errors";
import type { Io } from "../output";

// The test user's login in the Rando vault; its `username` field is the email. Read last, after the argument and the env var.
const TEST_USER_OP_REFERENCE = "op://Rando/Holocron CI Test User/username";

export function createCommand(adapters: Adapters, io: Io): Command {
	const create = new Command("create").description("Make something new");

	create
		.command("users")
		.description(
			"Create a Clerk user via the Backend API. The instance is the one $CLERK_SECRET_KEY belongs to (sk_test_ is development)."
		)
		.requiredOption("--email <email>", "Primary email address.")
		.requiredOption("--password <password>", "Initial password.")
		.option("--first-name <name>", "First name.")
		.option("--last-name <name>", "Last name.")
		.action(async (opts: { email: string; password: string; firstName?: string; lastName?: string }) => {
			const user = await adapters.clerk().createUser({
				email: opts.email,
				password: opts.password,
				firstName: opts.firstName,
				lastName: opts.lastName,
			});
			io.stdout(
				`${io.colors.success("✓")} created clerk user ${io.colors.bold(user.email)} ${io.colors.hint(`(${user.id})`)}`
			);
		});

	create
		.command("token")
		.description(
			"Print a fresh Clerk session token for the test user, to use as AUTH_TOKEN. The instance is the one $CLERK_SECRET_KEY belongs to (development only)."
		)
		.argument(
			"[email]",
			"The user's email. Default: $RANDO_TEST_USER_EMAIL, else the Holocron CI Test User login in the Rando 1Password vault."
		)
		.option(
			"--ttl <seconds>",
			"How long the token should last, in seconds (Clerk's default is 60, too short to try requests by hand).",
			"3600"
		)
		.action(async (email: string | undefined, opts: { ttl: string }) => {
			const ttl = Number.parseInt(opts.ttl, 10);
			if (!Number.isInteger(ttl) || ttl < 1 || ttl > 86_400) {
				throw new Error(`--ttl must be a whole number of seconds from 1 to 86400, got "${opts.ttl}"`);
			}
			const address =
				email || process.env.RANDO_TEST_USER_EMAIL || adapters.secrets().read(TEST_USER_OP_REFERENCE);
			if (!address) {
				throw new MissingConfigError(
					"RANDO_TEST_USER_EMAIL",
					"clerk token (pass the email, set it, or sign in to 1Password for op://Rando/Holocron CI Test User)"
				);
			}
			const { token } = await adapters.clerk().createSessionToken(address, ttl);
			// Only the token goes to stdout, so `AUTH_TOKEN=$(rando create token)` captures it and nothing else.
			io.stdout(token);
		});

	return create;
}
