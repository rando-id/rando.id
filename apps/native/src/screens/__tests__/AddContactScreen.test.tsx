import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("tamagui", async () => await import("../../test/tamagui-mock"));

const requestForegroundPermissionsAsync = vi.fn();
const getCurrentPositionAsync = vi.fn();
vi.mock("expo-location", () => ({
	requestForegroundPermissionsAsync: () => requestForegroundPermissionsAsync(),
	getCurrentPositionAsync: () => getCurrentPositionAsync(),
	PermissionStatus: { GRANTED: "granted" },
}));

const reverseGeocode = vi.fn();
vi.mock("@rando/maps", () => ({
	osmAdapter: { reverseGeocode: (p: unknown) => reverseGeocode(p) },
}));

const mutateAsync = vi.fn();
let isPending = false;
vi.mock("../../lib/hooks", () => ({
	useCreateContact: () => ({ mutateAsync, isPending }),
}));

import { ApiError } from "@rando/api-client";

import { AddContactScreen } from "../AddContactScreen";

const POS = { coords: { latitude: 40.7, longitude: -74 } };

function typeInto(placeholder: string, value: string) {
	fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

describe("AddContactScreen", () => {
	beforeEach(() => {
		requestForegroundPermissionsAsync.mockReset().mockResolvedValue({ status: "granted" });
		getCurrentPositionAsync.mockReset().mockResolvedValue(POS);
		reverseGeocode.mockReset().mockResolvedValue({ name: "Wilson Park" });
		mutateAsync.mockReset().mockResolvedValue({});
		isPending = false;
	});
	afterEach(cleanup);

	it("fills the coordinates and place name from the device location on mount", async () => {
		render(<AddContactScreen onDone={vi.fn()} />);
		expect(screen.getByText("Getting your current location…")).toBeTruthy();
		expect(await screen.findByText("40.70000, -74.00000")).toBeTruthy();
		await waitFor(() =>
			expect((screen.getByPlaceholderText("e.g. Wilson Park") as HTMLInputElement).value).toBe("Wilson Park")
		);
	});

	it("keeps the fallback location when permission is denied", async () => {
		requestForegroundPermissionsAsync.mockResolvedValue({ status: "denied" });
		render(<AddContactScreen onDone={vi.fn()} />);
		expect(await screen.findByText("34.05220, -118.24370")).toBeTruthy();
		expect(getCurrentPositionAsync).not.toHaveBeenCalled();
	});

	it("keeps the fallback location when reading the position throws", async () => {
		getCurrentPositionAsync.mockRejectedValue(new Error("no gps"));
		render(<AddContactScreen onDone={vi.fn()} />);
		expect(await screen.findByText("34.05220, -118.24370")).toBeTruthy();
	});

	it("leaves the name empty when reverse geocoding finds nothing", async () => {
		reverseGeocode.mockResolvedValue(null);
		render(<AddContactScreen onDone={vi.fn()} />);
		await screen.findByText("40.70000, -74.00000");
		expect((screen.getByPlaceholderText("e.g. Wilson Park") as HTMLInputElement).value).toBe("");
	});

	it("ignores a location that resolves after unmount", async () => {
		let resolve: (v: unknown) => void = () => {};
		getCurrentPositionAsync.mockReturnValue(new Promise((r) => (resolve = r)));
		const { unmount } = render(<AddContactScreen onDone={vi.fn()} />);
		await waitFor(() => expect(getCurrentPositionAsync).toHaveBeenCalled());
		unmount();
		resolve(POS);
		await Promise.resolve();
		expect(reverseGeocode).not.toHaveBeenCalled();
	});

	it("keeps a place name typed while the location is still being read", async () => {
		let resolve: (v: unknown) => void = () => {};
		getCurrentPositionAsync.mockReturnValue(new Promise((r) => (resolve = r)));
		render(<AddContactScreen onDone={vi.fn()} />);
		await waitFor(() => expect(getCurrentPositionAsync).toHaveBeenCalled());
		typeInto("e.g. Wilson Park", "My own spot");
		resolve(POS);
		await screen.findByText("40.70000, -74.00000");
		expect(reverseGeocode).not.toHaveBeenCalled();
		expect((screen.getByPlaceholderText("e.g. Wilson Park") as HTMLInputElement).value).toBe("My own spot");
	});

	it("ignores a denied permission that resolves after unmount", async () => {
		let resolve: (v: unknown) => void = () => {};
		requestForegroundPermissionsAsync.mockReturnValue(new Promise((r) => (resolve = r)));
		const { unmount } = render(<AddContactScreen onDone={vi.fn()} />);
		unmount();
		resolve({ status: "denied" });
		await Promise.resolve();
		expect(getCurrentPositionAsync).not.toHaveBeenCalled();
	});

	it("ignores a position error that arrives after unmount", async () => {
		let reject: (e: unknown) => void = () => {};
		getCurrentPositionAsync.mockReturnValue(new Promise((_, r) => (reject = r)));
		const { unmount } = render(<AddContactScreen onDone={vi.fn()} />);
		await waitFor(() => expect(getCurrentPositionAsync).toHaveBeenCalled());
		unmount();
		reject(new Error("late"));
		await Promise.resolve();
		expect(reverseGeocode).not.toHaveBeenCalled();
	});

	it("requires a first or last name, then a location name", async () => {
		reverseGeocode.mockResolvedValue(null);
		render(<AddContactScreen onDone={vi.fn()} />);
		await screen.findByText("40.70000, -74.00000");
		fireEvent.click(screen.getByText("Save"));
		expect(screen.getByText("Add at least a first or last name.")).toBeTruthy();
		typeInto("e.g. Jane", "Jane");
		fireEvent.click(screen.getByText("Save"));
		expect(screen.getByText("Give the location a name.")).toBeTruthy();
		expect(mutateAsync).not.toHaveBeenCalled();
	});

	it("submits trimmed values and calls onDone", async () => {
		const onDone = vi.fn();
		render(<AddContactScreen onDone={onDone} />);
		await screen.findByText("40.70000, -74.00000");
		typeInto("e.g. Jane", "  Jane ");
		typeInto("e.g. Wilson Park", " Elm St ");
		typeInto("Baseball mom, knows my kid's coach", " coach ");
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(onDone).toHaveBeenCalled());
		expect(mutateAsync).toHaveBeenCalledWith({
			firstName: "Jane",
			lastName: null,
			notes: "coach",
			location: { lat: 40.7, lng: -74, name: "Elm St" },
		});
	});

	it("sends null for blank notes and a last-name-only contact", async () => {
		render(<AddContactScreen onDone={vi.fn()} />);
		await screen.findByText("40.70000, -74.00000");
		typeInto("(optional)", "Doe");
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
		expect(mutateAsync.mock.calls[0]?.[0]).toMatchObject({
			firstName: null,
			lastName: "Doe",
			notes: null,
		});
	});

	it("shows an API error, and stringifies any other error", async () => {
		render(<AddContactScreen onDone={vi.fn()} />);
		await screen.findByText("40.70000, -74.00000");
		typeInto("e.g. Jane", "Jane");
		mutateAsync.mockRejectedValueOnce(new ApiError(500, "/contacts", "oops"));
		fireEvent.click(screen.getByText("Save"));
		expect(await screen.findByText("API 500: API 500 /contacts: oops")).toBeTruthy();
		mutateAsync.mockRejectedValueOnce("plain");
		fireEvent.click(screen.getByText("Save"));
		expect(await screen.findByText("plain")).toBeTruthy();
	});

	it("Cancel calls onDone", async () => {
		const onDone = vi.fn();
		render(<AddContactScreen onDone={onDone} />);
		await screen.findByText("40.70000, -74.00000");
		fireEvent.click(screen.getByText("Cancel"));
		expect(onDone).toHaveBeenCalled();
	});

	it("shows Saving… while the mutation is pending", async () => {
		isPending = true;
		render(<AddContactScreen onDone={vi.fn()} />);
		expect(screen.getByText("Saving…")).toBeTruthy();
		await screen.findByText("40.70000, -74.00000");
	});

	describe("Use my current location", () => {
		it("refreshes the coordinates and name", async () => {
			requestForegroundPermissionsAsync.mockResolvedValue({ status: "denied" });
			render(<AddContactScreen onDone={vi.fn()} />);
			await screen.findByText("34.05220, -118.24370");
			requestForegroundPermissionsAsync.mockResolvedValue({ status: "granted" });
			fireEvent.click(screen.getByText("Use my current location"));
			expect(await screen.findByText("40.70000, -74.00000")).toBeTruthy();
			await waitFor(() =>
				expect((screen.getByPlaceholderText("e.g. Wilson Park") as HTMLInputElement).value).toBe("Wilson Park")
			);
		});

		it("does not overwrite a name the user typed, and tolerates no geocode result", async () => {
			render(<AddContactScreen onDone={vi.fn()} />);
			await screen.findByText("40.70000, -74.00000");
			typeInto("e.g. Wilson Park", "Mine");
			reverseGeocode.mockClear();
			fireEvent.click(screen.getByText("Use my current location"));
			await waitFor(() => expect(getCurrentPositionAsync).toHaveBeenCalledTimes(2));
			await screen.findByText("40.70000, -74.00000");
			expect(reverseGeocode).not.toHaveBeenCalled();
			expect((screen.getByPlaceholderText("e.g. Wilson Park") as HTMLInputElement).value).toBe("Mine");
		});

		it("keeps the existing name when reverse geocoding finds nothing", async () => {
			reverseGeocode.mockResolvedValue(null);
			render(<AddContactScreen onDone={vi.fn()} />);
			await screen.findByText("40.70000, -74.00000");
			fireEvent.click(screen.getByText("Use my current location"));
			await waitFor(() => expect(reverseGeocode).toHaveBeenCalledTimes(2));
			expect((screen.getByPlaceholderText("e.g. Wilson Park") as HTMLInputElement).value).toBe("");
		});

		it("reports a denied permission", async () => {
			render(<AddContactScreen onDone={vi.fn()} />);
			await screen.findByText("40.70000, -74.00000");
			requestForegroundPermissionsAsync.mockResolvedValue({ status: "denied" });
			fireEvent.click(screen.getByText("Use my current location"));
			expect(await screen.findByText("Location permission denied.")).toBeTruthy();
		});

		it("reports an Error message, or stringifies a non-Error", async () => {
			render(<AddContactScreen onDone={vi.fn()} />);
			await screen.findByText("40.70000, -74.00000");
			getCurrentPositionAsync.mockRejectedValueOnce(new Error("gps off"));
			fireEvent.click(screen.getByText("Use my current location"));
			expect(await screen.findByText("gps off")).toBeTruthy();
			getCurrentPositionAsync.mockRejectedValueOnce("weird");
			fireEvent.click(screen.getByText("Use my current location"));
			expect(await screen.findByText("weird")).toBeTruthy();
		});
	});
});
