import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublic = createRouteMatcher(["/", "/login(.*)", "/sign-up(.*)"]);

// `signInUrl` and `signUpUrl` are the middleware's own options: `auth.protect()` redirects a signed-out visitor to the
// sign-in URL it resolves from these (else from NEXT_PUBLIC_CLERK_SIGN_IN_URL, else Clerk's hosted Account Portal), and
// `ClerkProvider`'s props of the same name only reach Clerk's browser components (#648).
export default clerkMiddleware(
	async (auth, req) => {
		if (!isPublic(req)) {
			await auth.protect();
		}
	},
	{ signInUrl: "/login", signUpUrl: "/sign-up" }
);

export const config = {
	matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
