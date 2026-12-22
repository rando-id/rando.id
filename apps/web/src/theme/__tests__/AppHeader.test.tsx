import { DEFAULT_PREFS } from "@rando/config/themes";
import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { renderWithTamagui } from "../../test/render";
import { AppHeader } from "../AppHeader";
import { AppThemeProvider } from "../ThemeProvider";

// Vitest imports an image as a plain path; Next gives it a size, which the header reads.
vi.mock("@rando/brand/assets/v0/logo/logo-transparent.png", () => ({
	default: { src: "/logo.png", width: 320, height: 96 },
}));

// `Show` renders its children only for the matching state, so each test picks one.
let signedIn = false;
vi.mock("@rando/api-client", () => ({ getThemePrefs: vi.fn(), putThemePrefs: vi.fn() }));
vi.mock("../../lib/client-api", () => ({ useApiClient: () => ({}) }));
vi.mock("@clerk/nextjs", () => ({
	// The provider only reads the account when signed in; these tests only look at the header.
	useAuth: () => ({ isSignedIn: false }),
	Show: ({ when, children }: { when: "signed-in" | "signed-out"; children: ReactNode }) =>
		(when === "signed-in") === signedIn ? <>{children}</> : null,
	SignInButton: () => <button type="button">Sign in</button>,
	UserButton: () => <span data-testid="user-button" />,
}));

function renderHeader() {
	renderWithTamagui(
		<AppThemeProvider initialPrefs={DEFAULT_PREFS}>
			<AppHeader />
		</AppThemeProvider>
	);
}

describe("AppHeader", () => {
	it("links the logo home and offers the theme picker", () => {
		signedIn = false;
		renderHeader();
		expect(screen.getByRole("link", { name: "Rando home" })).toHaveAttribute("href", "/");
		expect(screen.getByRole("button", { name: "Theme" })).toBeInTheDocument();
	});

	it("offers sign in when signed out", () => {
		signedIn = false;
		renderHeader();
		expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
		expect(screen.queryByTestId("user-button")).not.toBeInTheDocument();
	});

	it("shows the redacted avatar when signed in", () => {
		signedIn = true;
		renderHeader();
		expect(screen.getByTestId("user-button").parentElement).toHaveAttribute("data-redacted", "true");
		expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
	});
});
