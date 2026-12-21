import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithTamagui } from "../../../test/render";

type Geo = { status: "pending" } | { status: "denied"; error: string } | { status: "ready"; lat: number; lng: number };
let geo: Geo = { status: "ready", lat: 1, lng: 2 };
vi.mock("../../contacts/use-geolocation", () => ({ useGeolocation: () => geo }));

let favQ: { data?: unknown[]; isLoading: boolean; error: Error | null } = {
	data: [],
	isLoading: false,
	error: null,
};
const useFavorites = vi.fn((..._a: unknown[]) => favQ);
vi.mock("../../contacts/hooks", () => ({ useFavorites: (...a: unknown[]) => useFavorites(...a) }));

import { FavoritesView } from "../FavoritesView";

beforeEach(() => {
	geo = { status: "ready", lat: 1, lng: 2 };
	favQ = { data: [], isLoading: false, error: null };
	useFavorites.mockClear();
});

describe("FavoritesView", () => {
	it("shows loading while geolocation is pending", () => {
		geo = { status: "pending" };
		renderWithTamagui(<FavoritesView />);
		expect(screen.getByText("Loading…")).toBeInTheDocument();
		expect(useFavorites).toHaveBeenCalledWith(undefined);
	});

	it("shows loading while the query loads", () => {
		favQ = { isLoading: true, error: null };
		renderWithTamagui(<FavoritesView />);
		expect(screen.getByText("Loading…")).toBeInTheDocument();
	});

	it("shows the error", () => {
		favQ = { data: [], isLoading: false, error: new Error("nope") };
		renderWithTamagui(<FavoritesView />);
		expect(screen.getByText(/Couldn't load favorites: nope/)).toBeInTheDocument();
	});

	it("shows the empty state", () => {
		renderWithTamagui(<FavoritesView />);
		expect(screen.getByText(/No favorites yet/)).toBeInTheDocument();
	});

	it("renders rows with distance when the device location is known", () => {
		favQ = {
			data: [
				{
					id: "a",
					firstName: "Jane",
					lastName: null,
					location: { name: "Park", meters: 2500 },
				},
				{ id: "b", firstName: null, lastName: null, location: null },
			],
			isLoading: false,
			error: null,
		};
		renderWithTamagui(<FavoritesView />);
		expect(useFavorites).toHaveBeenCalledWith({ lat: 1, lng: 2 });
		expect(screen.getByText("2.5 km")).toBeInTheDocument();
		expect(screen.getByText("No location yet")).toBeInTheDocument();
		expect(screen.getByText("★ Unnamed")).toBeInTheDocument();
	});

	it("marks each favorite's name, location and distance as redacted, for the screenshot to cover", () => {
		favQ = {
			data: [{ id: "a", firstName: "Jane", lastName: "Doe", location: { name: "Park", meters: 2500 } }],
			isLoading: false,
			error: null,
		};
		renderWithTamagui(<FavoritesView />);
		for (const text of ["★ Jane Doe", "Park", "2.5 km"]) {
			expect(screen.getByText(text)).toHaveAttribute("data-redacted", "true");
		}
	});

	it("queries without a position when location is denied", () => {
		geo = { status: "denied", error: "x" };
		renderWithTamagui(<FavoritesView />);
		expect(useFavorites).toHaveBeenCalledWith(undefined);
	});
});
