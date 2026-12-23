import { auth, currentUser } from "@clerk/nextjs/server";
import { displayNameFromClerk } from "@rando/auth/webhooks";
import { eq, users } from "@rando/db";

import { getDb } from "./db";

/** Display name for a user the webhook has not delivered yet: from the Clerk profile, else a default. */
async function displayNameForNewUser(): Promise<string> {
	try {
		const clerkUser = await currentUser();
		if (!clerkUser) return "Unnamed";
		return displayNameFromClerk({
			id: clerkUser.id,
			first_name: clerkUser.firstName,
			last_name: clerkUser.lastName,
			email_addresses: clerkUser.emailAddresses.map((e) => ({
				id: e.id,
				email_address: e.emailAddress,
			})),
			primary_email_address_id: clerkUser.primaryEmailAddressId,
		});
	} catch {
		return "Unnamed";
	}
}

/**
 * The signed-in user's row, created on first use. The Clerk `user.created` webhook is not guaranteed to have run (PR
 * preview databases and dev instances have none), so a missing row is inserted here. The insert is idempotent on
 * `clerk_id` and never overwrites an existing row: the webhook stays the source of profile updates.
 */
export async function getCurrentUser() {
	const { userId: clerkId } = await auth();
	if (!clerkId) return null;
	const db = getDb();
	const existing = await db.select().from(users).where(eq(users.clerkId, clerkId)).limit(1);
	if (existing[0]) return existing[0];

	const displayName = await displayNameForNewUser();
	await db.insert(users).values({ clerkId, displayName }).onConflictDoNothing({ target: users.clerkId });
	const rows = await db.select().from(users).where(eq(users.clerkId, clerkId)).limit(1);
	return rows[0] ?? null;
}

export async function requireCurrentUser() {
	const user = await getCurrentUser();
	if (!user) {
		throw new Response("Unauthorized", { status: 401 });
	}
	return user;
}
