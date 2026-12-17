import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("tamagui", async () => await import("../../test/tamagui-mock"));

const create = vi.fn();
const setActive = vi.fn();
let isLoaded = true;
vi.mock("@clerk/clerk-expo", () => ({
	useSignIn: () => ({ signIn: { create }, setActive, isLoaded }),
}));

import { SignInScreen } from "../SignInScreen";

function fill() {
	fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "a@b.co" } });
	fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "pw" } });
	fireEvent.click(screen.getByText("Continue"));
}

describe("SignInScreen", () => {
	beforeEach(() => {
		create.mockReset();
		setActive.mockReset();
		isLoaded = true;
	});
	afterEach(cleanup);

	it("renders nothing until Clerk has loaded", () => {
		isLoaded = false;
		const { container } = render(<SignInScreen />);
		expect(container.innerHTML).toBe("");
	});

	it("activates the created session when sign-in completes", async () => {
		create.mockResolvedValue({ status: "complete", createdSessionId: "sess_1" });
		render(<SignInScreen />);
		fill();
		await waitFor(() => expect(setActive).toHaveBeenCalledWith({ session: "sess_1" }));
		expect(create).toHaveBeenCalledWith({ identifier: "a@b.co", password: "pw" });
	});

	it("shows the status when more steps are needed", async () => {
		create.mockResolvedValue({ status: "needs_second_factor" });
		render(<SignInScreen />);
		fill();
		expect(await screen.findByText("Status: needs_second_factor")).toBeTruthy();
		expect(setActive).not.toHaveBeenCalled();
	});

	it("shows an Error message, or stringifies a non-Error", async () => {
		create.mockRejectedValueOnce(new Error("bad password"));
		render(<SignInScreen />);
		fill();
		expect(await screen.findByText("bad password")).toBeTruthy();
		create.mockRejectedValueOnce("boom");
		fireEvent.click(screen.getByText("Continue"));
		expect(await screen.findByText("boom")).toBeTruthy();
	});
});
