// Interop proof: `verifyWebhook` (a node:crypto implementation) accepts what the real `svix` library signs, and rejects what
// svix's own verifier rejects. `svix` is a devDependency for this test alone.

import { ClerkWebhookVerificationError, verifyWebhook } from "@theholocron/clerk-client";
import { Webhook } from "svix";
import { describe, expect, it } from "vitest";

const SECRET = `whsec_${Buffer.from("svix-interop-signing-key").toString("base64")}`;
const BODY = JSON.stringify({ type: "user.created", data: { id: "user_1", first_name: "Jane" } });

function sign(body: string, timestamp: Date) {
	const id = "msg_interop";
	const signature = new Webhook(SECRET).sign(id, timestamp, body);
	return {
		"svix-id": id,
		"svix-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
		"svix-signature": signature,
	};
}

describe("verifyWebhook with payloads signed by svix", () => {
	it("accepts a payload signed by Webhook.sign", () => {
		const event = verifyWebhook(BODY, sign(BODY, new Date()), SECRET);
		expect(event).toMatchObject({ type: "user.created", data: { id: "user_1" } });
	});

	it("accepts the same headers as a Headers object", () => {
		const event = verifyWebhook(BODY, new Headers(sign(BODY, new Date())), SECRET);
		expect(event.type).toBe("user.created");
	});

	it("rejects a tampered body", () => {
		const headers = sign(BODY, new Date());
		expect(() => verifyWebhook(BODY.replace("Jane", "Mallory"), headers, SECRET)).toThrow(
			ClerkWebhookVerificationError
		);
	});

	it("rejects a stale timestamp, as svix does", () => {
		const headers = sign(BODY, new Date(Date.now() - 3_600_000));
		expect(() => verifyWebhook(BODY, headers, SECRET)).toThrow(
			expect.objectContaining({ code: "timestamp_too_old" })
		);
	});
});
