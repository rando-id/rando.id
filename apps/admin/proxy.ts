import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublic = createRouteMatcher(["/sign-in(.*)"]);

function parseAllowlist(): string[] {
	return (process.env.ADMIN_ALLOWED_EMAILS ?? "")
		.split(",")
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
}

/**
 * Why a signed-in visitor is refused, worded as the fix: an empty list, a session token with no `email` claim (the
 * claim is set per Clerk instance under Sessions, Customize session token), or an address that is not on the list.
 */
function refusalReason(email: string | undefined, allowlist: string[]): string | undefined {
	if (allowlist.length === 0) return "ADMIN_ALLOWED_EMAILS is empty or not set";
	if (!email) {
		return 'the session token has no "email" claim; add {"email": "{{user.primary_email_address}}"} under Sessions, Customize session token, in the Clerk dashboard';
	}
	if (!allowlist.includes(email)) return "the signed-in address is not on ADMIN_ALLOWED_EMAILS";
	return undefined;
}

export default clerkMiddleware(async (auth, req) => {
	if (isPublic(req)) return;
	const { userId, sessionClaims } = await auth();
	if (!userId) {
		await auth.protect();
		return;
	}
	const email = (sessionClaims?.email as string | undefined)?.toLowerCase();
	const reason = refusalReason(email, parseAllowlist());
	if (reason) {
		// The visitor gets the same answer whatever the reason; the runtime log says which it was (never the address).
		console.warn(`admin: 403, ${reason}`);
		return NextResponse.json({ error: "forbidden" }, { status: 403 });
	}
});

export const config = {
	matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
