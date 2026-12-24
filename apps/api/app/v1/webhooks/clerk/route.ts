import { clerkWebhookSchema, displayNameFromClerk } from "@rando/auth/webhooks";
import { eq, users } from "@rando/db";
import { errorMessage } from "@theholocron/misc-utils";
import { NextResponse } from "next/server";
import { Webhook } from "svix";

import { getDb } from "@/lib/db";

export async function POST(req: Request) {
	const secret = process.env.CLERK_WEBHOOK_SECRET;
	if (!secret) return new Response("webhook secret not configured", { status: 500 });

	const svixId = req.headers.get("svix-id");
	const svixTimestamp = req.headers.get("svix-timestamp");
	const svixSignature = req.headers.get("svix-signature");
	if (!svixId || !svixTimestamp || !svixSignature) {
		return new Response("missing svix headers", { status: 400 });
	}

	const body = await req.text();
	try {
		// svix 2's `verify()` returns nothing (1.x returned the parsed payload), so the payload is read from the body it
		// has just verified.
		new Webhook(secret).verify(body, {
			"svix-id": svixId,
			"svix-timestamp": svixTimestamp,
			"svix-signature": svixSignature,
		});
	} catch {
		return new Response("invalid signature", { status: 401 });
	}

	let payload: unknown;
	try {
		payload = JSON.parse(body);
	} catch {
		return new Response("invalid payload: not JSON", { status: 400 });
	}

	const parsed = clerkWebhookSchema.safeParse(payload);
	if (!parsed.success) {
		return new Response(`invalid payload: ${parsed.error.message}`, { status: 400 });
	}

	const db = getDb();
	const event = parsed.data;

	try {
		if (event.type === "user.created" || event.type === "user.updated") {
			const displayName = displayNameFromClerk(event.data);
			await db
				.insert(users)
				.values({
					clerkId: event.data.id,
					displayName,
				})
				.onConflictDoUpdate({
					target: users.clerkId,
					set: { displayName, updatedAt: new Date() },
				});
		} else {
			await db.delete(users).where(eq(users.clerkId, event.data.id));
		}
	} catch (e) {
		const detail = describeError(e);
		console.error(`[clerk-webhook] ${event.type} failed for ${event.data.id}: ${detail}`);
		return NextResponse.json({ error: "internal error processing webhook" }, { status: 500 });
	}

	return NextResponse.json({ ok: true });
}

/** An error's message followed by its `cause` chain: drizzle wraps the database's own error as the cause of a "Failed query". */
function describeError(error: unknown): string {
	const messages: string[] = [];
	let current: unknown = error;
	for (let depth = 0; current !== undefined && depth < 4; depth++) {
		messages.push(errorMessage(current));
		current = current instanceof Error ? current.cause : undefined;
	}
	return messages.join(" <- caused by: ");
}
