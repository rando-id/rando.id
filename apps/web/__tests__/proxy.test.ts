import { beforeEach, describe, expect, it, vi } from "vitest";

type Auth = { protect: () => Promise<void> };
type Handler = (auth: Auth, req: { url: string }) => Promise<void>;

// Clerk is the boundary: clerkMiddleware returns the handler so the
// route policy runs as written (and records the options it was given); the matcher
// is a regex stand-in with the same contract.
const middlewareOptions = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock("@clerk/nextjs/server", () => ({
	clerkMiddleware: (handler: Handler, options: unknown) => {
		middlewareOptions.value = options;
		return handler;
	},
	createRouteMatcher: (patterns: string[]) => (req: { url: string }) =>
		patterns.some((p) => new RegExp(`^${p}$`).test(new URL(req.url).pathname)),
}));

import proxy, { config } from "../proxy";

const handler = proxy as unknown as Handler;
const protect = vi.fn(async () => {});
const run = (path: string) => handler({ protect }, { url: `https://rando.test${path}` });

beforeEach(() => protect.mockClear());

describe("web proxy", () => {
	it.each(["/", "/login", "/login/sso-callback", "/sign-up", "/sign-up/verify"])("leaves %s public", async (path) => {
		await run(path);
		expect(protect).not.toHaveBeenCalled();
	});

	it.each(["/contacts", "/contacts/new", "/lists/abc", "/favorites"])("requires a session for %s", async (path) => {
		await run(path);
		expect(protect).toHaveBeenCalledOnce();
	});

	it("names its own sign-in and sign-up pages to the middleware, which `auth.protect()` redirects to (#648)", () => {
		// `ClerkProvider`'s props do not reach the middleware: without these options a signed-out visitor is sent to the hosted
		// Account Portal (accounts.rando.id), as production did after #640.
		expect(middlewareOptions.value).toEqual({ signInUrl: "/login", signUpUrl: "/sign-up" });
	});

	it("skips static assets and covers api routes in its matcher", () => {
		expect(config.matcher).toEqual(["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"]);
	});
});
