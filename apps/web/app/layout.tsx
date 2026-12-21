import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import { lightColors } from "@rando/brand";
import banner from "@rando/brand/assets/v0/banner/banner-light.png";
import logo from "@rando/brand/assets/v0/logo/logo-transparent.png";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { QueryProvider } from "../src/providers/QueryProvider";
import { TamaguiProviderClient } from "../src/providers/Tamagui";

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

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<ClerkProvider signInUrl="/login" signUpUrl="/sign-up" afterSignOutUrl="/login">
			<html lang="en" suppressHydrationWarning>
				<body
					style={{
						backgroundColor: lightColors.surface.base,
						color: lightColors.ink.primary,
						margin: 0,
					}}
				>
					<TamaguiProviderClient>
						<QueryProvider>
							<header
								style={{
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									padding: "12px 24px",
									borderBottom: `1px solid ${lightColors.ink.primary}1A`,
									gap: 12,
								}}
							>
								<Link
									href="/"
									aria-label="Rando home"
									style={{ display: "inline-flex", alignItems: "center" }}
								>
									<Image
										src={logo}
										alt="Rando"
										height={32}
										width={Math.round((logo.width / logo.height) * 32)}
										priority
									/>
								</Link>
								<div style={{ display: "flex", alignItems: "center", gap: 12 }}>
									<Show when="signed-out">
										<SignInButton mode="modal" />
									</Show>
									<Show when="signed-in">
										{/* The avatar shows the signed-in person: a screenshot covers it (`holocron screenshot`). */}
										<span data-redacted="true" style={{ display: "inline-flex" }}>
											<UserButton />
										</span>
									</Show>
								</div>
							</header>
							{children}
						</QueryProvider>
					</TamaguiProviderClient>
				</body>
			</html>
		</ClerkProvider>
	);
}
