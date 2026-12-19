// `rando create users` — create a Clerk user through the Backend API, for seeding a development or preview instance
// without the dashboard. `CLERK_SECRET_KEY` (from the environment) decides which Clerk instance the user lands in.

import { Command } from "commander";

import type { Adapters } from "../config";
import type { Io } from "../output";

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

	return create;
}
