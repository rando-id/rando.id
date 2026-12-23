"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import logo from "@rando/brand/assets/v0/logo/logo-transparent.png";
import Image from "next/image";
import Link from "next/link";
import { XStack } from "tamagui";

import { ThemePicker } from "./ThemePicker";

// A client component: `tamagui` calls `React.createContext`, which the Server Component build of React does not have, so
// the root layout (a Server Component, for the theme cookie) must not import it.
export function AppHeader() {
	return (
		<XStack
			justify="space-between"
			items="center"
			px="$5"
			py="$3"
			gap="$3"
			borderBottomWidth={1}
			borderBottomColor="$borderColor"
		>
			<Link href="/" aria-label="Rando home" style={{ display: "inline-flex", alignItems: "center" }}>
				<Image
					src={logo}
					alt="Rando"
					height={32}
					width={Math.round((logo.width / logo.height) * 32)}
					priority
				/>
			</Link>
			<XStack items="center" gap="$3">
				<ThemePicker />
				<Show when="signed-out">
					<SignInButton mode="modal" />
				</Show>
				<Show when="signed-in">
					{/* The avatar shows the signed-in person: a screenshot covers it (`holocron screenshot`). */}
					<span data-redacted="true" style={{ display: "inline-flex" }}>
						<UserButton />
					</span>
				</Show>
			</XStack>
		</XStack>
	);
}
