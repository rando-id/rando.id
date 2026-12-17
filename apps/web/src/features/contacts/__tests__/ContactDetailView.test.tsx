import { ApiError } from "@rando/api-client";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithTamagui } from "../../../test/render";

type Q<T> = { data?: T; isLoading: boolean; error: Error | null };
let contactQ: Q<unknown> = { isLoading: false, error: null };
let listsQ: Q<unknown[]> = { data: [], isLoading: false, error: null };
const update = vi.fn();
const addMember = vi.fn();
let updatePending = false;
vi.mock("../hooks", () => ({
	useContact: () => contactQ,
	useLists: () => listsQ,
	useUpdateContact: () => ({ mutateAsync: update, isPending: updatePending }),
	useAddListMember: () => ({ mutateAsync: addMember, isPending: false }),
}));

import { ContactDetailView } from "../ContactDetailView";

const contact = (over: Record<string, unknown> = {}) => ({
	id: "c1",
	firstName: "Jane",
	lastName: "Doe",
	favorite: false,
	location: { name: "Wilson Park", meters: 5 },
	...over,
});

// What the real hook does on success: the saved fields come back on the contact.
function saveIntoContact() {
	update.mockImplementation((patch: Record<string, unknown>) => {
		contactQ = {
			data: contact({ ...(contactQ.data as object), ...patch }),
			isLoading: false,
			error: null,
		};
		return Promise.resolve({});
	});
}

beforeEach(() => {
	update.mockReset();
	addMember.mockReset();
	updatePending = false;
	contactQ = { data: contact(), isLoading: false, error: null };
	listsQ = { data: [], isLoading: false, error: null };
});

describe("ContactDetailView", () => {
	it("shows the load error with a way back", () => {
		contactQ = { isLoading: false, error: new Error("gone") };
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByText(/Couldn't load contact: gone/)).toBeInTheDocument();
		expect(screen.getByRole("link")).toHaveAttribute("href", "/contacts");
	});

	it("shows loading while the contact is missing", () => {
		contactQ = { isLoading: true, error: null };
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByText("Loading…")).toBeInTheDocument();
	});

	it("renders the contact and its location, or says there is none", () => {
		const { unmount } = renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByText("Jane Doe")).toBeInTheDocument();
		expect(screen.getByText("Wilson Park")).toBeInTheDocument();
		unmount();
		contactQ = { data: contact({ location: null }), isLoading: false, error: null };
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByText("No location recorded.")).toBeInTheDocument();
	});

	it("toggles favorite, and shows an API error if that fails", async () => {
		const user = userEvent.setup();
		update.mockResolvedValueOnce({});
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "☆ Favorite" }));
		expect(update).toHaveBeenCalledWith({ favorite: true });
		update.mockRejectedValueOnce(new ApiError(503, "/p", "down"));
		await user.click(screen.getByRole("button", { name: "☆ Favorite" }));
		expect(await screen.findByText(/^API 503:/)).toBeInTheDocument();
		update.mockRejectedValueOnce("odd");
		await user.click(screen.getByRole("button", { name: "☆ Favorite" }));
		expect(await screen.findByText("odd")).toBeInTheDocument();
	});

	it("labels a favorited contact for removal and disables actions while busy", () => {
		contactQ = { data: contact({ favorite: true }), isLoading: false, error: null };
		updatePending = true;
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByRole("button", { name: "★ Unfavorite" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
	});

	it("edits the name and saves only the changed fields", async () => {
		const user = userEvent.setup();
		saveIntoContact();
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		const first = screen.getByLabelText("First name");
		await user.clear(first);
		await user.type(first, "Janet");
		await user.type(screen.getByLabelText("Notes"), "hi");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).toHaveBeenCalledWith({ firstName: "Janet", notes: "hi" });
		expect(await screen.findByText("hi")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
	});

	it("shows Saving… on a disabled Save button while the update is pending", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		updatePending = true;
		await user.type(screen.getByLabelText("First name"), "x");
		expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
	});

	it("leaves edit mode after saving an untouched draft without writing", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
	});

	it("shows the stored notes, opens the form with them, and leaves them out of a name-only save", async () => {
		const user = userEvent.setup();
		contactQ = { data: contact({ notes: "baseball mom" }), isLoading: false, error: null };
		saveIntoContact();
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByText("baseball mom")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Edit" }));
		expect(screen.getByLabelText("Notes")).toHaveValue("baseball mom");
		const first = screen.getByLabelText("First name");
		await user.clear(first);
		await user.type(first, "Janet");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).toHaveBeenCalledWith({ firstName: "Janet" });
	});

	it("sends notes: null when a saved note is intentionally cleared", async () => {
		const user = userEvent.setup();
		saveIntoContact();
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.type(screen.getByLabelText("Notes"), "hi");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).toHaveBeenCalledWith({ notes: "hi" });
		await user.click(await screen.findByRole("button", { name: "Edit" }));
		await user.clear(screen.getByLabelText("Notes"));
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).toHaveBeenLastCalledWith({ notes: null });
	});

	it("refuses to save with no name and reports a failed save", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.clear(screen.getByLabelText("First name"));
		await user.clear(screen.getByLabelText("Last name"));
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(screen.getByText("Add at least a first or last name.")).toBeInTheDocument();
		expect(update).not.toHaveBeenCalled();
		await user.type(screen.getByLabelText("First name"), "X");
		update.mockRejectedValueOnce(new ApiError(400, "/p", "bad"));
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText(/^API 400:/)).toBeInTheDocument();
	});

	it("cancel restores the draft and leaves edit mode", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.type(screen.getByLabelText("First name"), "zzz");
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(screen.getByText("Jane Doe")).toBeInTheDocument();
	});

	it("adds the contact to a chosen list and reports added / already / error", async () => {
		const user = userEvent.setup();
		listsQ = { data: [{ id: "l1", name: "Team" }], isLoading: false, error: null };
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
		await user.selectOptions(screen.getByRole("combobox"), "l1");
		addMember.mockResolvedValueOnce({ added: true });
		await user.click(screen.getByRole("button", { name: "Add" }));
		expect(addMember).toHaveBeenCalledWith({ contactId: "c1" });
		expect(await screen.findByText("Added to Team.")).toBeInTheDocument();
		addMember.mockResolvedValueOnce({ added: false });
		await user.click(screen.getByRole("button", { name: "Add" }));
		expect(await screen.findByText("Already in Team.")).toBeInTheDocument();
		addMember.mockRejectedValueOnce(new ApiError(404, "/p", "x"));
		await user.click(screen.getByRole("button", { name: "Add" }));
		expect(await screen.findByText(/^API 404:/)).toBeInTheDocument();
		addMember.mockRejectedValueOnce("str");
		await user.click(screen.getByRole("button", { name: "Add" }));
		expect(await screen.findByText("str")).toBeInTheDocument();
	});

	it("points to the lists page when there are none", () => {
		renderWithTamagui(<ContactDetailView id="c1" />);
		expect(screen.getByRole("link", { name: "create one" })).toHaveAttribute("href", "/lists");
	});

	it("seeds empty name fields for a contact with no first or last name, and restores them on cancel", async () => {
		const user = userEvent.setup();
		contactQ = {
			data: contact({ firstName: null, lastName: null }),
			isLoading: false,
			error: null,
		};
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		expect(screen.getByLabelText("First name")).toHaveValue("");
		expect(screen.getByLabelText("Last name")).toHaveValue("");
		await user.type(screen.getByLabelText("First name"), "typed");
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await user.click(screen.getByRole("button", { name: "Edit" }));
		expect(screen.getByLabelText("First name")).toHaveValue("");
	});

	it("shows a thrown non-API value when saving fails", async () => {
		const user = userEvent.setup();
		update.mockRejectedValueOnce("disk full");
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.type(screen.getByLabelText("First name"), "x");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("disk full")).toBeInTheDocument();
	});

	it('names "the list" when the chosen list is no longer in the loaded lists', async () => {
		const user = userEvent.setup();
		listsQ = { data: [{ id: "l1", name: "Team" }], isLoading: false, error: null };
		renderWithTamagui(<ContactDetailView id="c1" />);
		await user.selectOptions(screen.getByRole("combobox"), "l1");
		// The lists refetch and the chosen one is gone; a re-render picks that up.
		listsQ = { data: undefined, isLoading: false, error: null };
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		addMember.mockResolvedValueOnce({ added: true });
		await user.click(screen.getByRole("button", { name: "Add" }));
		expect(await screen.findByText("Added to the list.")).toBeInTheDocument();
	});
});
