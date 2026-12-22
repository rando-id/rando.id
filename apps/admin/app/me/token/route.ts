import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Returns the signed-in admin's own Clerk session token, so a person can paste it into Bruno (`authToken`) to try the
// API signed in. Admin only: `proxy.ts` has already refused everyone not on `ADMIN_ALLOWED_EMAILS` before this runs. The
// token is short-lived (Clerk's default is 60 seconds), is never logged, and is never cached. Spec: security-api-token.
const NO_STORE = { "Cache-Control": "no-store" };

/** The `exp` claim (seconds since the epoch) of a JWT, or null when the token has none we can read. */
export function expiryOf(token: string): number | null {
	try {
		const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
			exp?: unknown;
		};
		return typeof payload.exp === "number" ? payload.exp : null;
	} catch {
		return null;
	}
}

export async function GET() {
	const { userId, getToken } = await auth();
	const token = userId ? await getToken() : null;
	if (!token) {
		return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
	}
	return NextResponse.json({ token, expiresAt: expiryOf(token) }, { headers: NO_STORE });
}
