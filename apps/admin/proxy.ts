import { clerkClient, clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublic = createRouteMatcher(["/login(.*)"]);

function parseAllowlist(): string[] {
	return (process.env.ADMIN_ALLOWED_EMAILS ?? "")
		.split(",")
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
}

/**
 * The signed-in user's verified primary address, lower-cased: the session token's `email` claim when it has one, else
 * the address Clerk holds for the user. The claim is optional (Clerk's default token has none, and it is set per Clerk
 * instance in the dashboard); without it this is one Clerk API call per request, which an admin's traffic can afford.
 * If Clerk cannot be reached the call throws and the visitor gets a 500, never an admit.
 */
async function signedInEmail(userId: string, claim: unknown): Promise<string | undefined> {
	if (typeof claim === "string" && claim) return claim.toLowerCase();
	const user = await (await clerkClient()).users.getUser(userId);
	const primary = user.emailAddresses.find((a) => a.id === user.primaryEmailAddressId);
	return primary?.verification?.status === "verified" ? primary.emailAddress.toLowerCase() : undefined;
}

/** Why a signed-in visitor is refused, worded as the fix: an empty list, no verified address, or an address not on the list. */
function refusalReason(email: string | undefined, allowlist: string[]): string | undefined {
	if (allowlist.length === 0) return "ADMIN_ALLOWED_EMAILS is empty or not set";
	if (!email)
		return "the user has no verified primary email address (the session token has no email claim, and Clerk has none)";
	if (!allowlist.includes(email)) return "the signed-in address is not on ADMIN_ALLOWED_EMAILS";
	return undefined;
}

// `signInUrl` is the middleware's own option: `auth.protect()` redirects a signed-out visitor to the sign-in URL it resolves
// from it (else from NEXT_PUBLIC_CLERK_SIGN_IN_URL, else Clerk's hosted Account Portal), and `ClerkProvider`'s prop of the
// same name only reaches Clerk's browser components (#648).
export default clerkMiddleware(
	async (auth, req) => {
		if (isPublic(req)) return;
		const { userId, sessionClaims } = await auth();
		if (!userId) {
			await auth.protect();
			return;
		}
		const allowlist = parseAllowlist();
		// With no list nobody is admitted, so Clerk is not asked for an address.
		const email = allowlist.length > 0 ? await signedInEmail(userId, sessionClaims?.email) : undefined;
		const reason = refusalReason(email, allowlist);
		if (reason) {
			// The visitor gets the same answer whatever the reason; the runtime log says which it was (never the address).
			console.warn(`admin: 403, ${reason}`);
			return NextResponse.json({ error: "forbidden" }, { status: 403 });
		}
	},
	{ signInUrl: "/login" }
);

export const config = {
	matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
