import { DEFAULT_PREFS, parsePrefs, THEME_COOKIE, type ThemePrefs } from "@rando/config/themes";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useTheme } from "tamagui";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithTamagui } from "../../test/render";
import { AppThemeProvider, useThemePrefs } from "../ThemeProvider";

function Probe() {
	const theme = useTheme();
	const { prefs, setMode, select, shuffle, toggleSave } = useThemePrefs();
	return (
		<div>
			<output data-testid="bg">{String(theme.background?.val)}</output>
			<output data-testid="prefs">{JSON.stringify(prefs)}</output>
			<button onClick={() => setMode("dark")}>dark</button>
			<button onClick={() => setMode("system")}>system</button>
			<button onClick={() => select("halloween")}>halloween</button>
			<button onClick={shuffle}>shuffle</button>
			<button onClick={() => toggleSave("halloween")}>save</button>
		</div>
	);
}

const mount = (prefs: ThemePrefs = DEFAULT_PREFS) =>
	renderWithTamagui(
		<AppThemeProvider initialPrefs={prefs}>
			<Probe />
		</AppThemeProvider>
	);

const cookiePrefs = () => {
	const raw = document.cookie.split("; ").find((c) => c.startsWith(`${THEME_COOKIE}=`));
	return parsePrefs(raw?.slice(THEME_COOKIE.length + 1));
};

afterEach(() => {
	document.cookie = `${THEME_COOKIE}=; max-age=0; path=/`;
	vi.unstubAllGlobals();
});

describe("AppThemeProvider", () => {
	it("applies the registered pack's colours", async () => {
		mount({ ...DEFAULT_PREFS, selection: "halloween" });
		expect(screen.getByTestId("bg")).toHaveTextContent("#FFF6EB");
		await userEvent.click(screen.getByText("dark"));
		expect(screen.getByTestId("bg")).toHaveTextContent("#140A1C");
	});

	it("persists every change to the cookie", async () => {
		mount();
		await userEvent.click(screen.getByText("halloween"));
		await userEvent.click(screen.getByText("save"));
		await userEvent.click(screen.getByText("dark"));
		expect(cookiePrefs()).toEqual({ mode: "dark", selection: "halloween", saved: ["halloween"] });
	});

	it("shuffles to a seeded theme, laid on as CSS variables", async () => {
		const { container } = mount();
		await userEvent.click(screen.getByText("shuffle"));
		const prefs = JSON.parse(screen.getByTestId("prefs").textContent ?? "{}") as ThemePrefs;
		expect(prefs.selection).toMatch(/^seed:[a-z0-9]+$/);
		const surface = container.querySelector("[data-theme-pack]") as HTMLElement;
		expect(surface.dataset.themePack).toMatch(/^seed-/);
		expect(surface.style.getPropertyValue("--background")).toMatch(/^#[0-9A-F]{6}$/);
	});

	it("follows the system colour scheme and its changes", async () => {
		let listener: () => void = () => {};
		const query = {
			matches: true,
			addEventListener: (_: string, fn: () => void) => (listener = fn),
			removeEventListener: vi.fn(),
		};
		vi.stubGlobal(
			"matchMedia",
			vi.fn(() => query)
		);
		mount();
		await userEvent.click(screen.getByText("system"));
		expect(screen.getByTestId("bg")).toHaveTextContent("#1A1D1C");
		query.matches = false;
		act(() => listener());
		expect(screen.getByTestId("bg")).toHaveTextContent("#F7F5F0");
	});
});

describe("useThemePrefs", () => {
	it("refuses to run outside the provider", () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() => renderWithTamagui(<Probe />)).toThrow(/AppThemeProvider/);
		spy.mockRestore();
	});
});
