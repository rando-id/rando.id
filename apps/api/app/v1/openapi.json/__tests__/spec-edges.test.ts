// Edge paths of buildSpec that the real contract never reaches: a route
// outside the known tag prefixes, and an error response whose schema is
// not the shared ErrorBody. A small extra route is added to the real
// contract so both are exercised through the public entrypoint.

import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@rando/api-client", async (importOriginal) => {
	const original = await importOriginal<{ contract: Record<string, unknown> }>();
	return {
		...original,
		contract: {
			...original.contract,
			extra: {
				method: "GET",
				path: "/v1/extra",
				responses: {
					200: z.object({ ok: z.boolean() }),
					// An error status whose body is not ErrorBody.
					404: z.undefined(),
				},
			},
		},
	};
});

import { buildSpec } from "../spec";

type Operation = { tags?: string[]; responses: Record<string, unknown> };
type Spec = { paths: Record<string, { get?: Operation }> };

describe("buildSpec edge paths", () => {
	const spec = buildSpec() as Spec;
	const op = spec.paths["/v1/extra"]?.get;

	it("leaves a route outside the known prefixes untagged", () => {
		expect(op).toBeDefined();
		expect(op?.tags ?? []).toEqual([]);
	});

	it("keeps an error response that is not ErrorBody inline", () => {
		expect(op?.responses["404"]).not.toHaveProperty("$ref");
	});

	it("still tags and references the real routes", () => {
		const contacts = spec.paths["/v1/contacts"]?.get;
		expect(contacts?.tags).toEqual(["Contacts"]);
	});
});
