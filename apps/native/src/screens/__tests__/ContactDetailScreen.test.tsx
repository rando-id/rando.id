import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("tamagui", async () => await import("../../test/tamagui-mock"));
vi.mock("../../icons", async () => await import("../../test/icons-mock"));

interface TestContact {
	firstName: string | null;
	lastName: string | null;
	favorite: boolean;
	notes?: string | null;
	location: { name: string } | null;
}

let query: { data?: TestContact; isLoading: boolean; error: Error | null };
const mutateAsync = vi.fn();
let isPending = false;
vi.mock("../../lib/hooks", () => ({
	useContact: () => query,
	useUpdateContact: () => ({ mutateAsync, isPending }),
}));

import { ApiError } from "@rando/api-client";

import { ContactDetailScreen } from "../ContactDetailScreen";

const JANE: TestContact = {
	firstName: "Jane",
	lastName: "Doe",
	favorite: false,
	location: { name: "Wilson Park" },
};

function renderScreen(onDone = vi.fn()) {
	render(<ContactDetailScreen id="c1" onDone={onDone} />);
	return onDone;
}

function startEdit() {
	fireEvent.click(screen.getByText("Edit"));
}

function field(id: string) {
	return document.getElementById(id) as HTMLInputElement;
}

describe("ContactDetailScreen", () => {
	beforeEach(() => {
		query = { data: JANE, isLoading: false, error: null };
		mutateAsync.mockReset().mockResolvedValue({});
		isPending = false;
	});
	afterEach(cleanup);

	it("shows an error and a working Back button when loading fails", () => {
		query = { isLoading: false, error: new Error("nope") };
		const onDone = renderScreen();
		expect(screen.getByText(/Couldn't load contact: nope/)).toBeTruthy();
		fireEvent.click(screen.getByText("Back"));
		expect(onDone).toHaveBeenCalled();
	});

	it("shows Loading while loading or before data arrives", () => {
		query = { isLoading: true, error: null };
		renderScreen();
		expect(screen.getByText("Loading…")).toBeTruthy();
		cleanup();
		query = { isLoading: false, error: null };
		renderScreen();
		expect(screen.getByText("Loading…")).toBeTruthy();
	});

	it("shows the name and location, and Back calls onDone", () => {
		const onDone = renderScreen();
		expect(screen.getByText("Jane Doe")).toBeTruthy();
		expect(screen.getByText("Wilson Park")).toBeTruthy();
		fireEvent.click(screen.getByText("Back"));
		expect(onDone).toHaveBeenCalled();
	});

	it("falls back to Unnamed and to no location", () => {
		query = {
			data: { firstName: " ", lastName: null, favorite: false, location: null },
			isLoading: false,
			error: null,
		};
		renderScreen();
		expect(screen.getByText("Unnamed")).toBeTruthy();
		expect(screen.getByText("No location recorded.")).toBeTruthy();
	});

	it("toggles favorite on and off", async () => {
		renderScreen();
		expect(document.querySelector('[data-icon="star"]')).toBeTruthy();
		expect(document.querySelector('[data-icon="left"]')).toBeTruthy();
		fireEvent.click(screen.getByText("Favorite"));
		await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ favorite: true }));
		cleanup();
		query = { data: { ...JANE, favorite: true }, isLoading: false, error: null };
		renderScreen();
		fireEvent.click(screen.getByText("Unfavorite"));
		await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ favorite: false }));
	});

	it("shows an API error when toggling favorite fails, and stringifies other errors", async () => {
		renderScreen();
		mutateAsync.mockRejectedValueOnce(new ApiError(403, "/c", "denied"));
		fireEvent.click(screen.getByText("Favorite"));
		expect(await screen.findByText("API 403: API 403 /c: denied")).toBeTruthy();
		mutateAsync.mockRejectedValueOnce("plain");
		fireEvent.click(screen.getByText("Favorite"));
		expect(await screen.findByText("plain")).toBeTruthy();
	});

	it("does not toggle favorite while a mutation is pending", () => {
		isPending = true;
		renderScreen();
		fireEvent.click(screen.getByText("Favorite"));
		expect(mutateAsync).not.toHaveBeenCalled();
	});

	it("saves only the changed fields and returns to the read view with the notes", async () => {
		renderScreen();
		startEdit();
		expect(field("firstName").value).toBe("Jane");
		fireEvent.change(field("firstName"), { target: { value: " Janet " } });
		fireEvent.change(field("lastName"), { target: { value: "" } });
		fireEvent.change(field("notes"), { target: { value: "likes tea" } });
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(screen.getByText("likes tea")).toBeTruthy());
		expect(mutateAsync).toHaveBeenCalledWith({
			firstName: "Janet",
			lastName: null,
			notes: "likes tea",
		});
	});

	it("restores empty name fields on cancel for a contact with no first or last name", () => {
		query = {
			data: { firstName: null, lastName: null, favorite: false, location: null },
			isLoading: false,
			error: null,
		};
		renderScreen();
		startEdit();
		fireEvent.change(field("firstName"), { target: { value: "typed" } });
		fireEvent.click(screen.getByText("Cancel"));
		startEdit();
		expect(field("firstName").value).toBe("");
		expect(field("lastName").value).toBe("");
	});

	it("skips the request when nothing changed", async () => {
		renderScreen();
		startEdit();
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(screen.getByText("Edit")).toBeTruthy());
		expect(mutateAsync).not.toHaveBeenCalled();
	});

	it("requires a first or last name", () => {
		renderScreen();
		startEdit();
		fireEvent.change(field("firstName"), { target: { value: "" } });
		fireEvent.change(field("lastName"), { target: { value: " " } });
		fireEvent.click(screen.getByText("Save"));
		expect(screen.getByText("Add at least a first or last name.")).toBeTruthy();
		expect(mutateAsync).not.toHaveBeenCalled();
	});

	it("keeps editing and shows the error when the save fails", async () => {
		renderScreen();
		startEdit();
		fireEvent.change(field("firstName"), { target: { value: "X" } });
		mutateAsync.mockRejectedValueOnce(new ApiError(500, "/c", "bad"));
		fireEvent.click(screen.getByText("Save"));
		expect(await screen.findByText("API 500: API 500 /c: bad")).toBeTruthy();
		expect(field("firstName")).toBeTruthy();
		mutateAsync.mockRejectedValueOnce("plain");
		fireEvent.click(screen.getByText("Save"));
		expect(await screen.findByText("plain")).toBeTruthy();
	});

	it("Cancel discards edits and clears the error", () => {
		renderScreen();
		startEdit();
		fireEvent.change(field("firstName"), { target: { value: "" } });
		fireEvent.change(field("lastName"), { target: { value: "" } });
		fireEvent.click(screen.getByText("Save"));
		fireEvent.click(screen.getByText("Cancel"));
		expect(screen.getByText("Jane Doe")).toBeTruthy();
		expect(screen.queryByText("Add at least a first or last name.")).toBeNull();
		startEdit();
		expect(field("firstName").value).toBe("Jane");
	});

	it("shows Saving… while editing with a pending mutation", () => {
		const { rerender } = render(<ContactDetailScreen id="c1" onDone={vi.fn()} />);
		startEdit();
		isPending = true;
		rerender(<ContactDetailScreen id="c1" onDone={vi.fn()} />);
		expect(screen.getByText("Saving…")).toBeTruthy();
	});

	it("treats a missing first name as unchanged when left blank, and diffs notes on a second edit", async () => {
		query = {
			data: { ...JANE, firstName: null },
			isLoading: false,
			error: null,
		};
		renderScreen();
		startEdit();
		fireEvent.change(field("notes"), { target: { value: "one" } });
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(screen.getByText("one")).toBeTruthy());
		expect(mutateAsync).toHaveBeenLastCalledWith({ notes: "one" });
		startEdit();
		expect(field("notes").value).toBe("one");
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(screen.getByText("Edit")).toBeTruthy());
		expect(mutateAsync).toHaveBeenCalledTimes(1);
	});

	it("shows the stored notes and opens the form with them", async () => {
		query = { data: { ...JANE, notes: "baseball mom" }, isLoading: false, error: null };
		renderScreen();
		expect(screen.getByText("baseball mom")).toBeTruthy();
		startEdit();
		expect(field("notes").value).toBe("baseball mom");
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(screen.getByText("Edit")).toBeTruthy());
		expect(mutateAsync).not.toHaveBeenCalled();
	});

	it("treats a missing last name as unchanged when left blank", async () => {
		query = { data: { ...JANE, lastName: null }, isLoading: false, error: null };
		renderScreen();
		startEdit();
		fireEvent.change(field("firstName"), { target: { value: "Jo" } });
		fireEvent.click(screen.getByText("Save"));
		await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ firstName: "Jo" }));
	});
});
