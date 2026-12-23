import { ClerkProvider } from "@clerk/nextjs";
import banner from "@rando/brand/assets/v0/banner/banner-light.png";
import { parsePrefs, THEME_COOKIE } from "@rando/config/themes";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { QueryProvider } from "../src/providers/QueryProvider";
import { TamaguiProviderClient } from "../src/providers/Tamagui";
import { AppHeader } from "../src/theme/AppHeader";
import { parseScheme, PENDING_CSS, SCHEME_COOKIE, systemSchemeScript } from "../src/theme/systemScheme";
import { AppThemeProvider } from "../src/theme/ThemeProvider";

const title = "Rando";
const description = "Contacts organized by where you met them.";

export const metadata = {
	title,
	description,
	openGraph: {
		title,
		description,
		images: [{ url: banner.src, width: banner.width, height: banner.height, alt: title }],
	},
};

export default async function RootLayout({ children }: { children: ReactNode }) {
	// The cookie is the fast path for the saved theme: reading it here means the first paint is already themed.
	const jar = await cookies();
	const initialPrefs = parsePrefs(jar.get(THEME_COOKIE)?.value);
	// `system` mode: the server cannot see the OS scheme, so it renders the last one this browser resolved.
	const systemHint = parseScheme(jar.get(SCHEME_COOKIE)?.value);

	return (
		<ClerkProvider signInUrl="/login" signUpUrl="/sign-up" afterSignOutUrl="/login">
			<html lang="en" suppressHydrationWarning>
				<head>
					{initialPrefs.mode === "system" && (
						<>
							<style>{PENDING_CSS}</style>
							{/* Blocking on purpose: it must run before first paint to hide a wrong-scheme render. */}
							<script dangerouslySetInnerHTML={{ __html: systemSchemeScript(systemHint) }} />
						</>
					)}
				</head>
				<body style={{ margin: 0 }}>
					<TamaguiProviderClient>
						<AppThemeProvider initialPrefs={initialPrefs} systemHint={systemHint}>
							<QueryProvider>
								<AppHeader />
								{children}
							</QueryProvider>
						</AppThemeProvider>
					</TamaguiProviderClient>
				</body>
			</html>
		</ClerkProvider>
	);
}
