import { ApiError } from "@rando/api-client";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithTamagui } from "../../../test/render";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let listQ: { data?: unknown; isLoading: boolean; error: Error | null } = {
	isLoading: false,
	error: null,
};
const update = vi.fn();
const del = vi.fn();
const remove = vi.fn();
let pending = false;
vi.mock("../../contacts/hooks", () => ({
	useList: () => listQ,
	useUpdateList: () => ({ mutateAsync: update, isPending: pending }),
	useDeleteList: () => ({ mutateAsync: del, isPending: false }),
	useRemoveListMember: () => ({ mutateAsync: remove, isPending: false }),
}));

import { ListDetailView } from "../ListDetailView";

const list = (members: unknown[] = []) => ({ id: "l1", name: "Team", members });
const member = (over: Record<string, unknown> = {}) => ({
	id: "m1",
	firstName: "Jane",
	lastName: null,
	favorite: false,
	location: { name: "Park", meters: 1 },
	...over,
});

beforeEach(() => {
	push.mockReset();
	update.mockReset();
	del.mockReset();
	remove.mockReset();
	pending = false;
	listQ = { data: list(), isLoading: false, error: null };
	vi.restoreAllMocks();
});

describe("ListDetailView", () => {
	it("shows the load error and loading states", () => {
		listQ = { isLoading: false, error: new Error("x") };
		const { unmount } = renderWithTamagui(<ListDetailView id="l1" />);
		expect(screen.getByText(/Couldn't load list: x/)).toBeInTheDocument();
		unmount();
		listQ = { isLoading: true, error: null };
		renderWithTamagui(<ListDetailView id="l1" />);
		expect(screen.getByText("Loading…")).toBeInTheDocument();
	});

	it("shows an empty list and singular / plural counts", () => {
		const { unmount } = renderWithTamagui(<ListDetailView id="l1" />);
		expect(screen.getByText("0 contacts")).toBeInTheDocument();
		expect(screen.getByText(/Nobody's on this list yet/)).toBeInTheDocument();
		unmount();
		listQ = { data: list([member()]), isLoading: false, error: null };
		renderWithTamagui(<ListDetailView id="l1" />);
		expect(screen.getByText("1 contact")).toBeInTheDocument();
	});

	it("renders members with favorite star and a location fallback", () => {
		listQ = {
			data: list([member({ favorite: true }), member({ id: "m2", location: null })]),
			isLoading: false,
			error: null,
		};
		renderWithTamagui(<ListDetailView id="l1" />);
		expect(screen.getByRole("img", { name: "Favorite" })).toBeInTheDocument();
		expect(screen.getAllByText("Jane").length).toBeGreaterThan(0);
		expect(screen.getByText("No location yet")).toBeInTheDocument();
	});

	it("removes a member and reports a failure", async () => {
		const user = userEvent.setup();
		listQ = { data: list([member()]), isLoading: false, error: null };
		remove.mockResolvedValueOnce({});
		renderWithTamagui(<ListDetailView id="l1" />);
		await user.click(screen.getByRole("button", { name: "Remove" }));
		expect(remove).toHaveBeenCalledWith({ contactId: "m1" });
		remove.mockRejectedValueOnce(new ApiError(500, "/p", "x"));
		await user.click(screen.getByRole("button", { name: "Remove" }));
		expect(await screen.findByText(/^API 500:/)).toBeInTheDocument();
		remove.mockRejectedValueOnce("s");
		await user.click(screen.getByRole("button", { name: "Remove" }));
		expect(await screen.findByText("s")).toBeInTheDocument();
	});

	it("renames: validates, skips an unchanged name, saves a new one, reports failure", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ListDetailView id="l1" />);
		await user.click(screen.getByRole("button", { name: "Rename" }));
		const input = screen.getByPlaceholderText("List name");
		await user.clear(input);
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(screen.getByText("Name cannot be empty.")).toBeInTheDocument();
		await user.type(input, "Team");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Rename" }));
		await user.type(screen.getByPlaceholderText("List name"), "2");
		update.mockRejectedValueOnce(new ApiError(409, "/p", "dup"));
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText(/^API 409:/)).toBeInTheDocument();
		update.mockResolvedValueOnce({});
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(update).toHaveBeenLastCalledWith({ name: "Team2" });
		expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();
	});

	it("shows a thrown non-API value when a rename fails", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ListDetailView id="l1" />);
		await user.click(screen.getByRole("button", { name: "Rename" }));
		await user.type(screen.getByPlaceholderText("List name"), "2");
		update.mockRejectedValueOnce("disk full");
		await user.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText("disk full")).toBeInTheDocument();
	});

	it("cancel leaves rename mode", async () => {
		const user = userEvent.setup();
		renderWithTamagui(<ListDetailView id="l1" />);
		await user.click(screen.getByRole("button", { name: "Rename" }));
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();
	});

	it("deletes after confirmation and navigates; does nothing when declined", async () => {
		const user = userEvent.setup();
		const confirm = vi.spyOn(window, "confirm");
		renderWithTamagui(<ListDetailView id="l1" />);
		confirm.mockReturnValueOnce(false);
		await user.click(screen.getByRole("button", { name: "Delete list" }));
		expect(del).not.toHaveBeenCalled();
		confirm.mockReturnValueOnce(true);
		del.mockResolvedValueOnce({});
		await user.click(screen.getByRole("button", { name: "Delete list" }));
		expect(del).toHaveBeenCalledWith({ id: "l1" });
		expect(push).toHaveBeenCalledWith("/lists");
	});

	it("reports a failed delete", async () => {
		const user = userEvent.setup();
		vi.spyOn(window, "confirm").mockReturnValue(true);
		renderWithTamagui(<ListDetailView id="l1" />);
		del.mockRejectedValueOnce(new ApiError(500, "/p", "x"));
		await user.click(screen.getByRole("button", { name: "Delete list" }));
		expect(await screen.findByText(/^API 500:/)).toBeInTheDocument();
		del.mockRejectedValueOnce("plain");
		await user.click(screen.getByRole("button", { name: "Delete list" }));
		expect(await screen.findByText("plain")).toBeInTheDocument();
		expect(push).not.toHaveBeenCalled();
	});
});
