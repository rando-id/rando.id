import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Auth = {
	(): Promise<{ userId: string | null; sessionClaims?: Record<string, unknown> }>;
	protect: () => Promise<void>;
};
type Handler = (auth: Auth, req: { url: string }) => Promise<Response | undefined>;
type ClerkAddress = { id: string; emailAddress: string; verification: { status: string } | null };
type ClerkUser = { emailAddresses: ClerkAddress[]; primaryEmailAddressId: string | null };

const getUser = vi.hoisted(() => vi.fn<(id: string) => Promise<ClerkUser>>());
const middlewareOptions = vi.hoisted(() => ({ value: undefined as unknown }));

// The Clerk boundary is replaced: clerkMiddleware hands back the handler
// so the gate's own logic runs unmodified (and records the options it was given). The route matcher is a small
// regex stand-in with the same contract (pattern list in, predicate out),
// and the Backend API client is a stub whose `users.getUser` each test sets.
vi.mock("@clerk/nextjs/server", () => ({
	clerkMiddleware: (handler: Handler, options: unknown) => {
		middlewareOptions.value = options;
		return handler;
	},
	clerkClient: async () => ({ users: { getUser } }),
	createRouteMatcher: (patterns: string[]) => (req: { url: string }) =>
		patterns.some((p) => new RegExp(`^${p}$`).test(new URL(req.url).pathname)),
}));

function makeAuth(session: { userId: string | null; sessionClaims?: Record<string, unknown> }) {
	const protect = vi.fn(async () => {});
	const auth = Object.assign(async () => session, { protect }) as Auth;
	return { auth, protect };
}

/** A Clerk user whose one address is the primary one, with the given verification. */
function clerkUser(emailAddress: string, verification: ClerkAddress["verification"]): ClerkUser {
	return { emailAddresses: [{ id: "ea_1", emailAddress, verification }], primaryEmailAddressId: "ea_1" };
}

const req = (path: string) => ({ url: `https://admin.test${path}` });

let handler: Handler;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
	warn = vi.spyOn(console, "warn").mockImplementation(() => {});
	getUser.mockReset();
	vi.resetModules();
	handler = (await import("../proxy")).default as unknown as Handler;
});
afterEach(() => {
	vi.unstubAllEnvs();
	warn.mockRestore();
});

describe("admin proxy", () => {
	it("names its own sign-in page to the middleware, which `auth.protect()` redirects to (#648)", () => {
		// `ClerkProvider`'s `signInUrl` does not reach the middleware: without this option a signed-out visitor is sent to the
		// hosted Account Portal (accounts.rando.id), as production did after #640.
		expect(middlewareOptions.value).toEqual({ signInUrl: "/login" });
	});

	it("lets the login route through without checking the session", async () => {
		const { auth, protect } = makeAuth({ userId: null });
		expect(await handler(auth, req("/login/factor-one"))).toBeUndefined();
		expect(protect).not.toHaveBeenCalled();
	});

	it("sends a signed-out visitor to Clerk", async () => {
		const { auth, protect } = makeAuth({ userId: null });
		expect(await handler(auth, req("/"))).toBeUndefined();
		expect(protect).toHaveBeenCalledOnce();
	});

	it("rejects a signed-in user when no allowlist is configured, without asking Clerk", async () => {
		vi.stubEnv("ADMIN_ALLOWED_EMAILS", "");
		const { auth } = makeAuth({ userId: "u", sessionClaims: { email: "a@x.com" } });
		const res = await handler(auth, req("/"));
		expect(res?.status).toBe(403);
		expect(await res?.json()).toEqual({ error: "forbidden" });
		expect(warn).toHaveBeenCalledWith("admin: 403, ADMIN_ALLOWED_EMAILS is empty or not set");
		expect(getUser).not.toHaveBeenCalled();
	});

	it("rejects an email that is not on the allowlist", async () => {
		vi.stubEnv("ADMIN_ALLOWED_EMAILS", "a@x.com, b@x.com");
		const { auth } = makeAuth({ userId: "u", sessionClaims: { email: "c@x.com" } });
		expect((await handler(auth, req("/")))?.status).toBe(403);
		expect(warn).toHaveBeenCalledWith("admin: 403, the signed-in address is not on ADMIN_ALLOWED_EMAILS");
		expect(JSON.stringify(warn.mock.calls)).not.toContain("c@x.com");
	});

	it("admits an allowlisted email regardless of case and spacing, without asking Clerk", async () => {
		vi.stubEnv("ADMIN_ALLOWED_EMAILS", " A@X.com ,b@x.com,");
		const { auth } = makeAuth({ userId: "u", sessionClaims: { email: "a@X.COM" } });
		expect(await handler(auth, req("/"))).toBeUndefined();
		expect(warn).not.toHaveBeenCalled();
		expect(getUser).not.toHaveBeenCalled();
	});

	it("treats an unset allowlist as empty", async () => {
		delete process.env.ADMIN_ALLOWED_EMAILS;
		const { auth } = makeAuth({ userId: "u", sessionClaims: { email: "a@x.com" } });
		expect((await handler(auth, req("/")))?.status).toBe(403);
	});

	describe("when the session token has no email claim", () => {
		beforeEach(() => {
			vi.stubEnv("ADMIN_ALLOWED_EMAILS", "a@x.com");
		});

		it("admits the user's verified primary address from Clerk, regardless of case", async () => {
			getUser.mockResolvedValue(clerkUser("A@X.com", { status: "verified" }));
			const { auth } = makeAuth({ userId: "user_1" });
			expect(await handler(auth, req("/"))).toBeUndefined();
			expect(getUser).toHaveBeenCalledWith("user_1");
			expect(warn).not.toHaveBeenCalled();
		});

		it("asks Clerk when the claim is an empty string", async () => {
			getUser.mockResolvedValue(clerkUser("a@x.com", { status: "verified" }));
			const { auth } = makeAuth({ userId: "u", sessionClaims: { email: "" } });
			expect(await handler(auth, req("/"))).toBeUndefined();
			expect(getUser).toHaveBeenCalledOnce();
		});

		it("rejects a verified address that is not on the list", async () => {
			getUser.mockResolvedValue(clerkUser("c@x.com", { status: "verified" }));
			const { auth } = makeAuth({ userId: "u" });
			expect((await handler(auth, req("/")))?.status).toBe(403);
			expect(warn).toHaveBeenCalledWith("admin: 403, the signed-in address is not on ADMIN_ALLOWED_EMAILS");
			expect(JSON.stringify(warn.mock.calls)).not.toContain("c@x.com");
		});

		it("rejects a primary address that is not verified, even on the list", async () => {
			getUser.mockResolvedValue(clerkUser("a@x.com", { status: "unverified" }));
			const { auth } = makeAuth({ userId: "u" });
			expect((await handler(auth, req("/")))?.status).toBe(403);
			expect(warn).toHaveBeenCalledWith(expect.stringContaining("no verified primary email address"));
		});

		it("rejects a primary address with no verification record", async () => {
			getUser.mockResolvedValue(clerkUser("a@x.com", null));
			const { auth } = makeAuth({ userId: "u" });
			expect((await handler(auth, req("/")))?.status).toBe(403);
		});

		it("rejects a user with no primary address, even when another address is on the list", async () => {
			getUser.mockResolvedValue({
				emailAddresses: [{ id: "ea_2", emailAddress: "a@x.com", verification: { status: "verified" } }],
				primaryEmailAddressId: null,
			});
			const { auth } = makeAuth({ userId: "u" });
			expect((await handler(auth, req("/")))?.status).toBe(403);
			expect(warn).toHaveBeenCalledWith(expect.stringContaining("no verified primary email address"));
		});

		it("does not admit when Clerk cannot be reached: the request fails instead", async () => {
			getUser.mockRejectedValue(new Error("clerk is down"));
			const { auth } = makeAuth({ userId: "u" });
			await expect(handler(auth, req("/"))).rejects.toThrow("clerk is down");
		});
	});

	it("exports a matcher that skips static assets and covers api routes", async () => {
		const { config } = await import("../proxy");
		expect(config.matcher).toEqual(["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"]);
	});
});
