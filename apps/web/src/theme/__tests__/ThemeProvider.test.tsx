import { DEFAULT_PREFS, parsePrefs, THEME_COOKIE, type ThemePrefs } from "@rando/config/themes";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useTheme } from "tamagui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ isSignedIn: false as boolean | undefined }));
const api = vi.hoisted(() => ({ getThemePrefs: vi.fn(), putThemePrefs: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => auth }));
vi.mock("@rando/api-client", () => api);
vi.mock("../../lib/client-api", () => ({ useApiClient: () => ({}) }));

import { renderWithTamagui } from "../../test/render";
import { PENDING_ATTR, SCHEME_COOKIE } from "../systemScheme";
import { AppThemeProvider, useThemePrefs } from "../ThemeProvider";

function Probe() {
	const theme = useTheme();
	const { prefs, limit, setMode, select, shuffle, toggleSave } = useThemePrefs();
	return (
		<div>
			<output data-testid="limit">{limit}</output>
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

beforeEach(() => {
	auth.isSignedIn = false;
	api.getThemePrefs.mockReset();
	api.putThemePrefs.mockReset();
	api.putThemePrefs.mockImplementation(async (_client: unknown, prefs: ThemePrefs) => ({ prefs, limit: 2 }));
});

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

describe("system mode first paint", () => {
	const stubScheme = (dark: boolean) =>
		vi.stubGlobal(
			"matchMedia",
			vi.fn(() => ({ matches: dark, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
		);
	afterEach(() => {
		document.cookie = `${SCHEME_COOKIE}=; max-age=0; path=/`;
		document.documentElement.removeAttribute(PENDING_ATTR);
	});

	it("renders the hinted scheme on the first render", () => {
		stubScheme(true);
		renderWithTamagui(
			<AppThemeProvider initialPrefs={{ ...DEFAULT_PREFS, mode: "system" }} systemHint="dark">
				<Probe />
			</AppThemeProvider>
		);
		expect(screen.getByTestId("bg")).toHaveTextContent("#1A1D1C");
	});

	it("remembers the resolved scheme in a cookie and reveals the page", async () => {
		stubScheme(true);
		document.documentElement.setAttribute(PENDING_ATTR, "");
		mount({ ...DEFAULT_PREFS, mode: "system" });
		await waitFor(() => expect(document.documentElement.hasAttribute(PENDING_ATTR)).toBe(false));
		expect(document.cookie).toContain(`${SCHEME_COOKIE}=dark`);
		expect(screen.getByTestId("bg")).toHaveTextContent("#1A1D1C");
	});
});

describe("account sync", () => {
	const account = { mode: "dark" as const, selection: "valentines", saved: ["valentines"] };
	const shown = () => JSON.parse(screen.getByTestId("prefs").textContent ?? "{}") as ThemePrefs;

	it("does not touch the API when signed out", async () => {
		mount();
		await userEvent.click(screen.getByText("halloween"));
		expect(api.getThemePrefs).not.toHaveBeenCalled();
		expect(api.putThemePrefs).not.toHaveBeenCalled();
		expect(screen.getByTestId("limit")).toHaveTextContent("2");
	});

	it("adopts the account's choice and limit, and rewrites the cookie", async () => {
		auth.isSignedIn = true;
		api.getThemePrefs.mockResolvedValue({ prefs: account, limit: 5 });
		mount();
		await waitFor(() => expect(shown()).toEqual(account));
		expect(screen.getByTestId("limit")).toHaveTextContent("5");
		expect(cookiePrefs()).toEqual(account);
		expect(api.putThemePrefs).not.toHaveBeenCalled();
	});

	it("seeds a new account with this browser's choice", async () => {
		auth.isSignedIn = true;
		api.getThemePrefs.mockResolvedValue({ prefs: null, limit: 2 });
		const local = { ...DEFAULT_PREFS, selection: "halloween" };
		mount(local);
		await waitFor(() => expect(api.putThemePrefs).toHaveBeenCalledWith({}, local));
		expect(shown()).toEqual(local);
	});

	it("sends each later change, in order", async () => {
		auth.isSignedIn = true;
		api.getThemePrefs.mockResolvedValue({ prefs: account, limit: 2 });
		mount();
		await waitFor(() => expect(shown()).toEqual(account));
		await userEvent.click(screen.getByText("halloween"));
		await userEvent.click(screen.getByText("save"));
		await waitFor(() => expect(api.putThemePrefs).toHaveBeenCalledTimes(2));
		expect(api.putThemePrefs.mock.calls.map((call) => (call[1] as ThemePrefs).saved)).toEqual([
			["valentines"],
			["valentines", "halloween"],
		]);
	});

	it("keeps a change made before the account answered", async () => {
		auth.isSignedIn = true;
		let answer: (value: unknown) => void = () => {};
		api.getThemePrefs.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		mount();
		await userEvent.click(screen.getByText("halloween"));
		await act(async () => answer({ prefs: account, limit: 2 }));
		await waitFor(() => expect(api.putThemePrefs).toHaveBeenCalled());
		expect(shown().selection).toBe("halloween");
		expect((api.putThemePrefs.mock.calls[0]?.[1] as ThemePrefs).selection).toBe("halloween");
	});

	it("keeps working when the API fails", async () => {
		auth.isSignedIn = true;
		api.getThemePrefs.mockRejectedValue(new Error("offline"));
		mount();
		await userEvent.click(screen.getByText("halloween"));
		expect(shown().selection).toBe("halloween");
		expect(api.putThemePrefs).not.toHaveBeenCalled();
	});

	it("survives a failed save and ignores a late answer after unmount", async () => {
		auth.isSignedIn = true;
		api.getThemePrefs.mockResolvedValue({ prefs: account, limit: 2 });
		api.putThemePrefs.mockRejectedValue(new Error("400"));
		const view = mount();
		await waitFor(() => expect(shown()).toEqual(account));
		await userEvent.click(screen.getByText("dark"));
		await waitFor(() => expect(api.putThemePrefs).toHaveBeenCalled());
		expect(shown().mode).toBe("dark");

		let answer: (value: unknown) => void = () => {};
		api.getThemePrefs.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		view.unmount();
		const second = mount();
		second.unmount();
		await act(async () => answer({ prefs: { ...account, selection: "halloween" }, limit: 5 }));
		expect(api.putThemePrefs).toHaveBeenCalledTimes(1);
	});
});

describe("useThemePrefs", () => {
	it("refuses to run outside the provider", () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() => renderWithTamagui(<Probe />)).toThrow(/AppThemeProvider/);
		spy.mockRestore();
	});
});
