import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("tamagui", async () => await import("../../test/tamagui-mock"));
vi.mock("../../icons", async () => await import("../../test/icons-mock"));

type Geo = { status: "pending" } | { status: "ready"; lat: number; lng: number } | { status: "denied"; error: string };
let geo: Geo;
vi.mock("../../lib/use-geolocation", () => ({ useGeolocation: () => geo }));

interface Row {
	id: string;
	firstName: string | null;
	lastName: string | null;
	favorite?: boolean;
	location: { name: string; meters: number } | null;
}
let result: { data?: Row[]; isLoading: boolean; error: Error | null };
const useContacts = vi.fn();
vi.mock("../../lib/hooks", () => ({
	useContacts: (...args: unknown[]) => {
		useContacts(...args);
		return result;
	},
}));

import { ContactsScreen } from "../ContactsScreen";

const ROWS: Row[] = [
	{
		id: "1",
		firstName: "Ann",
		lastName: "Lee",
		favorite: true,
		location: { name: "Park", meters: 450.4 },
	},
	{ id: "2", firstName: "Bo", lastName: null, location: { name: "Cafe", meters: 1500 } },
	{ id: "3", firstName: null, lastName: "Cruz", location: null },
	{ id: "4", firstName: null, lastName: null, location: null },
];

describe("ContactsScreen", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		geo = { status: "ready", lat: 1, lng: 2 };
		result = { data: ROWS, isLoading: false, error: null };
		useContacts.mockReset();
	});
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	it("renders names, favorite star, locations and formatted distances", () => {
		render(<ContactsScreen />);
		expect(screen.getByText(/Ann Lee/)).toBeTruthy();
		expect(screen.getAllByLabelText("Favorite")).toHaveLength(1);
		expect(screen.getByText("Bo")).toBeTruthy();
		expect(screen.getByText("Cruz")).toBeTruthy();
		expect(screen.getByText("Unnamed")).toBeTruthy();
		expect(screen.getByText("450 m")).toBeTruthy();
		expect(screen.getByText("1.5 km")).toBeTruthy();
		expect(screen.getAllByText("No location yet")).toHaveLength(2);
		expect(screen.queryByText(/Location unavailable/)).toBeNull();
	});

	it("queries near the device and sorts by distance once located", () => {
		render(<ContactsScreen />);
		expect(useContacts).toHaveBeenLastCalledWith({ lat: 1, lng: 2 }, undefined);
		expect(screen.getByTestId("select").getAttribute("data-value")).toBe("distance");
	});

	it("shows the header and New button only when onNew is given", () => {
		const onNew = vi.fn();
		render(<ContactsScreen onNew={onNew} />);
		expect(document.querySelector('[data-icon="plus"]')).toBeTruthy();
		fireEvent.click(screen.getByText("New"));
		expect(onNew).toHaveBeenCalled();
		cleanup();
		render(<ContactsScreen />);
		expect(screen.queryByText("New")).toBeNull();
	});

	it("opens a contact when a row is pressed (and is inert without onOpen)", () => {
		const onOpen = vi.fn();
		render(<ContactsScreen onOpen={onOpen} />);
		fireEvent.click(screen.getByText("Bo"));
		expect(onOpen).toHaveBeenCalledWith("2");
		cleanup();
		render(<ContactsScreen />);
		fireEvent.click(screen.getByText("Bo"));
		expect(onOpen).toHaveBeenCalledTimes(1);
	});

	it("waits for the location before querying, and shows Loading", () => {
		geo = { status: "pending" };
		result = { isLoading: true, error: null };
		render(<ContactsScreen />);
		expect(useContacts).toHaveBeenLastCalledWith(undefined, undefined);
		expect(screen.getByText("Loading…")).toBeTruthy();
		expect(screen.getByText(/Location unavailable/)).toBeTruthy();
	});

	it("shows Loading when there is no data yet even if not loading", () => {
		result = { isLoading: false, error: null };
		render(<ContactsScreen />);
		expect(screen.getByText("Loading…")).toBeTruthy();
	});

	it("falls back to last-name sort and says so when location is denied", () => {
		geo = { status: "denied", error: "x" };
		render(<ContactsScreen />);
		expect(useContacts).toHaveBeenLastCalledWith(undefined, undefined);
		expect(screen.getByTestId("select").getAttribute("data-value")).toBe("last_name");
		expect(screen.getByText(/Location unavailable/)).toBeTruthy();
	});

	it("shows the load error", () => {
		result = { isLoading: false, error: new Error("down") };
		result.data = [];
		render(<ContactsScreen />);
		expect(screen.getByText(/Couldn't load contacts: down/)).toBeTruthy();
	});

	it("shows the empty state", () => {
		result = { data: [], isLoading: false, error: null };
		render(<ContactsScreen />);
		expect(screen.getByText(/No contacts yet/)).toBeTruthy();
	});

	it("debounces the search by 250ms, trims it, and reports an empty match", () => {
		result = { data: [], isLoading: false, error: null };
		render(<ContactsScreen />);
		fireEvent.change(screen.getByPlaceholderText("Search name or company"), {
			target: { value: "  zed " },
		});
		act(() => {
			vi.advanceTimersByTime(249);
		});
		expect(useContacts).toHaveBeenLastCalledWith({ lat: 1, lng: 2 }, undefined);
		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(useContacts).toHaveBeenLastCalledWith({ lat: 1, lng: 2 }, { q: "zed" });
		expect(screen.getByText('No contacts match "zed".')).toBeTruthy();
	});

	it("treats a whitespace-only search as no filter", () => {
		render(<ContactsScreen />);
		fireEvent.change(screen.getByPlaceholderText("Search name or company"), {
			target: { value: "  " },
		});
		act(() => {
			vi.advanceTimersByTime(250);
		});
		expect(useContacts).toHaveBeenLastCalledWith({ lat: 1, lng: 2 }, undefined);
	});

	it("applies a chosen sort", () => {
		render(<ContactsScreen />);
		fireEvent.click(screen.getByTestId("option-date_added"));
		expect(useContacts).toHaveBeenLastCalledWith({ lat: 1, lng: 2 }, { sort: "date_added" });
		expect(screen.getByTestId("select").getAttribute("data-value")).toBe("date_added");
	});
});
