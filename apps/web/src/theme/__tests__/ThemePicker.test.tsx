import { DEFAULT_PREFS, type ThemePrefs } from "@rando/config/themes";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderWithTamagui } from "../../test/render";
import { ThemePicker } from "../ThemePicker";
import { AppThemeProvider, useThemePrefs } from "../ThemeProvider";

const december = new Date(2026, 11, 22);

function Selected() {
	return <output data-testid="selected">{useThemePrefs().prefs.selection}</output>;
}

async function open(prefs: ThemePrefs = DEFAULT_PREFS, limit?: number) {
	renderWithTamagui(
		<AppThemeProvider initialPrefs={prefs}>
			<ThemePicker now={december} limit={limit} />
			<Selected />
		</AppThemeProvider>
	);
	await userEvent.click(screen.getByRole("button", { name: "Theme" }));
}

describe("ThemePicker", () => {
	it("starts closed and opens a dialog", async () => {
		await open();
		expect(screen.getByRole("dialog", { name: "Choose a theme" })).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Theme" }));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("offers the in-season theme, and the rest under More themes", async () => {
		await open();
		expect(screen.getByRole("button", { name: /Winter Holidays · in season/ })).toBeInTheDocument();
		expect(screen.getByText("More themes")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: /Halloween/ }));
		expect(screen.getByTestId("selected")).toHaveTextContent("halloween");
	});

	it("switches mode", async () => {
		await open();
		await userEvent.click(screen.getByRole("button", { name: "Dark" }));
		expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
	});

	it("shuffles", async () => {
		await open();
		await userEvent.click(screen.getByRole("button", { name: "Shuffle" }));
		expect(screen.getByTestId("selected")).toHaveTextContent(/^seed:/);
		expect(screen.getByRole("button", { name: /Shuffled · not saved/ })).toBeInTheDocument();
	});

	it("saves and unsaves, counting slots", async () => {
		await open({ ...DEFAULT_PREFS, selection: "halloween" });
		expect(screen.getByText("0 of 2 saved themes used")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(screen.getByText("1 of 2 saved themes used")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Unsave" }));
		expect(screen.getByText("0 of 2 saved themes used")).toBeInTheDocument();
	});

	it("disables Save when the slots are full, but not for an in-season theme", async () => {
		await open({ mode: "light", selection: "valentines", saved: ["halloween", "seed:abc1"] });
		expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
		await userEvent.click(screen.getByRole("button", { name: /Winter Holidays/ }));
		expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
	});

	it("lists saved themes, labelling seeded ones", async () => {
		await open({ mode: "light", selection: "default", saved: ["halloween", "seed:abc1"] }, 5);
		expect(screen.getByRole("button", { name: /Halloween · saved/ })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: /Shuffled · saved/ })).toBeInTheDocument();
		expect(screen.getByText("2 of 5 saved themes used")).toBeInTheDocument();
	});

	it("falls back to the id for a saved theme that no longer exists", async () => {
		await open({ mode: "light", selection: "default", saved: ["retired-theme"] }, 5);
		expect(screen.getByRole("button", { name: /retired-theme · saved/ })).toBeInTheDocument();
	});
});
