// Clerk webhook handler tests. Requests are signed for real (Svix scheme: HMAC-SHA256 over `id.timestamp.body`, keyed with
// the base64 part of the `whsec_` secret); @rando/db's `users` + `insert`/`delete` chain is mocked to capture what the
// handler tries to write.

import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const onConflictDoUpdate = vi.fn(async () => {});
const insertValues = vi.fn(() => ({ onConflictDoUpdate }));
const deleteWhere = vi.fn(async () => {});

vi.mock("@/lib/db", () => ({
	getDb: () => ({
		insert: () => ({ values: insertValues }),
		delete: () => ({ where: deleteWhere }),
	}),
}));

vi.mock("@rando/db", () => ({
	users: { clerkId: "users.clerkId" },
	eq: (col: unknown, val: unknown) => ({ col, val }),
}));

import { POST } from "../route";

const SECRET = `whsec_${Buffer.from("rando-test-signing-key").toString("base64")}`;

/** Signs `body` the way Clerk (Svix) does; `timestamp` is in seconds. */
function signedHeaders(
	body: string,
	secret = SECRET,
	timestamp = Math.floor(Date.now() / 1000)
): Record<string, string> {
	const id = "msg_1";
	const key = Buffer.from(secret.slice("whsec_".length), "base64");
	const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
	return { "svix-id": id, "svix-timestamp": String(timestamp), "svix-signature": `v1,${signature}` };
}

beforeEach(() => {
	vi.clearAllMocks();
	process.env.CLERK_WEBHOOK_SECRET = SECRET;
});

afterEach(() => {
	delete process.env.CLERK_WEBHOOK_SECRET;
});

/** A request whose body is signed with the configured secret, unless `headers` says otherwise. */
function req(body: unknown, headers?: Record<string, string>): Request {
	const raw = typeof body === "string" ? body : JSON.stringify(body);
	return new Request("http://localhost/v1/webhooks/clerk", {
		method: "POST",
		body: raw,
		headers: headers ?? signedHeaders(raw),
	});
}

describe("POST /v1/webhooks/clerk", () => {
	it("500s when the webhook secret is not configured", async () => {
		delete process.env.CLERK_WEBHOOK_SECRET;
		const res = await POST(req({ type: "user.created" }));
		expect(res.status).toBe(500);
	});

	it("400s when svix headers are missing", async () => {
		const res = await POST(req({ type: "user.created" }, {}));
		expect(res.status).toBe(400);
	});

	it("401s when the signature does not match the body", async () => {
		const body = JSON.stringify({ type: "user.created", data: { id: "u_1" } });
		const res = await POST(req(body, signedHeaders(body.replace("u_1", "u_2"))));
		expect(res.status).toBe(401);
		expect(insertValues).not.toHaveBeenCalled();
	});

	it("401s when it is signed with another secret", async () => {
		const body = JSON.stringify({ type: "user.created", data: { id: "u_1" } });
		const other = `whsec_${Buffer.from("another-key").toString("base64")}`;
		const res = await POST(req(body, signedHeaders(body, other)));
		expect(res.status).toBe(401);
	});

	it("401s when the timestamp is outside the tolerance", async () => {
		const body = JSON.stringify({ type: "user.created", data: { id: "u_1" } });
		const res = await POST(req(body, signedHeaders(body, SECRET, Math.floor(Date.now() / 1000) - 3600)));
		expect(res.status).toBe(401);
	});

	it("does not turn a failure that is not a verification error into a 401", async () => {
		// A body that cannot be turned into text makes the signature check itself throw a TypeError.
		const request = {
			text: async () => Symbol("not text"),
			headers: new Headers(signedHeaders("{}")),
		} as unknown as Request;
		await expect(POST(request)).rejects.toThrow(TypeError);
	});

	it("400s when the payload does not match clerkWebhookSchema", async () => {
		const res = await POST(req({ type: "something.unknown", data: {} }));
		expect(res.status).toBe(400);
	});

	it("400s when the verified body is not JSON", async () => {
		const res = await POST(req("not json"));
		expect(res.status).toBe(400);
	});

	it("upserts on user.created with values + onConflictDoUpdate", async () => {
		const res = await POST(
			req({ type: "user.created", data: { id: "u_clerk_1", first_name: "Jane", last_name: "Smith" } })
		);
		expect(res.status).toBe(200);
		expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({ clerkId: "u_clerk_1" }));
		expect(onConflictDoUpdate).toHaveBeenCalled();
	});

	it("deletes on user.deleted", async () => {
		const res = await POST(req({ type: "user.deleted", data: { id: "u_clerk_2" } }));
		expect(res.status).toBe(200);
		expect(deleteWhere).toHaveBeenCalled();
	});
	it("500s and logs when the upsert throws an Error", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		onConflictDoUpdate.mockRejectedValueOnce(new Error("db down"));
		const res = await POST(req({ type: "user.updated", data: { id: "u_clerk_3" } }));
		expect(res.status).toBe(500);
		expect(spy).toHaveBeenCalledWith(expect.stringContaining("db down"));
		spy.mockRestore();
	});

	it("logs the cause of a wrapped database error", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		onConflictDoUpdate.mockRejectedValueOnce(
			new Error("Failed query: insert into users", { cause: new Error('relation "users" does not exist') })
		);
		const res = await POST(req({ type: "user.created", data: { id: "u_clerk_5" } }));
		expect(res.status).toBe(500);
		expect(spy).toHaveBeenCalledWith(expect.stringContaining('caused by: relation "users" does not exist'));
		spy.mockRestore();
	});

	it("500s and logs when the delete throws a non-Error value", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		deleteWhere.mockRejectedValueOnce("boom");
		const res = await POST(req({ type: "user.deleted", data: { id: "u_clerk_4" } }));
		expect(res.status).toBe(500);
		expect(spy).toHaveBeenCalledWith(expect.stringContaining("boom"));
		spy.mockRestore();
	});
});
