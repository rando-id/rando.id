import { describe, expect, it } from "vitest";

import { NeonDbProvider } from "../adapters/neon";
import { ProviderApiError } from "../domain/errors";
import { stubFetch } from "./helpers";

function adapter(stub: ReturnType<typeof stubFetch>) {
	return new NeonDbProvider({
		apiKey: "token-abc",
		baseUrl: "https://neon.test/api/v2",
		fetch: stub.fetch,
	});
}

describe("NeonDbProvider", () => {
	it("listProjects maps the response array", async () => {
		const stub = stubFetch([
			{
				body: {
					projects: [
						{ id: "p1", name: "one" },
						{ id: "p2", name: "two" },
					],
				},
			},
		]);
		const provider = adapter(stub);
		const result = await provider.listProjects();
		expect(result).toEqual([
			{ id: "p1", name: "one" },
			{ id: "p2", name: "two" },
		]);
	});

	it("listBranches maps the branches of a project", async () => {
		const stub = stubFetch([
			{
				body: {
					branches: [
						{ id: "br_1", name: "main", parent_id: undefined, created_at: "t0" },
						{ id: "br_2", name: "dev", parent_id: "br_1", created_at: "t1" },
					],
				},
			},
		]);
		const result = await adapter(stub).listBranches({ projectId: "proj_1" });
		expect(result.map((b) => [b.id, b.name, b.parentId])).toEqual([
			["br_1", "main", null],
			["br_2", "dev", "br_1"],
		]);
		expect(stub.calls[0]?.url).toMatch(/\/projects\/proj_1\/branches$/);
	});

	it("enableExtension names the branch when it has no database", async () => {
		const stub = stubFetch([{ body: { databases: [] } }]);
		await expect(
			adapter(stub).enableExtension({ projectId: "proj_1", branchId: "br_1", extension: "postgis" })
		).rejects.toThrow(/br_1 has no databases/);
	});

	it("enableExtension runs the right SQL via run_sql", async () => {
		const stub = stubFetch([
			{
				body: {
					databases: [{ id: 1, name: "neondb", owner_name: "rando" }],
				},
			},
			{ status: 200, body: {} },
		]);
		const provider = adapter(stub);
		await provider.enableExtension({
			projectId: "proj_1",
			branchId: "br_1",
			extension: "postgis",
		});
		expect(stub.calls[1]?.body).toEqual({
			query: 'CREATE EXTENSION IF NOT EXISTS "postgis"',
		});
	});

	it("throws ProviderApiError on non-success", async () => {
		const stub = stubFetch([{ status: 403, text: "forbidden" }]);
		const provider = adapter(stub);
		await expect(provider.listProjects()).rejects.toBeInstanceOf(ProviderApiError);
	});

	it("reports the status and body of a failed call", async () => {
		const stub = stubFetch([{ status: 403, text: "forbidden" }]);
		await expect(adapter(stub).listProjects()).rejects.toMatchObject({
			provider: "neon",
			status: 403,
			body: "forbidden",
		});
	});

	it("reports a request that never got an answer as a ProviderApiError", async () => {
		const provider = new NeonDbProvider({
			apiKey: "token-abc",
			baseUrl: "https://neon.test/api/v2",
			fetch: async () => {
				throw new TypeError("network down");
			},
		});
		await expect(provider.listProjects()).rejects.toMatchObject({ provider: "neon", status: 0 });
	});

	it("falls back to the id when a project has no name", async () => {
		const stub = stubFetch([{ body: { projects: [{ id: "p1" }] } }]);
		expect(await adapter(stub).listProjects()).toEqual([{ id: "p1", name: "p1" }]);
	});

	it("reports a failed call that carries no body", async () => {
		const stub = stubFetch([{ status: 500, text: "" }]);
		await expect(adapter(stub).listProjects()).rejects.toMatchObject({ provider: "neon", status: 500, body: "" });
	});

	it("passes on an error that is not an API failure", async () => {
		const stub = stubFetch([{ status: 200, text: "<html>not json</html>" }]);
		await expect(adapter(stub).listProjects()).rejects.not.toBeInstanceOf(ProviderApiError);
	});

	it("resetBranch POSTs to /restore with source_branch_id", async () => {
		const stub = stubFetch([{ status: 200, body: {} }]);
		await adapter(stub).resetBranch({
			projectId: "p1",
			branchId: "br_target",
			sourceBranchId: "br_main",
		});
		expect(stub.calls[0]?.method).toBe("POST");
		expect(stub.calls[0]?.url).toBe("https://neon.test/api/v2/projects/p1/branches/br_target/restore");
		expect(stub.calls[0]?.body).toEqual({ source_branch_id: "br_main" });
	});
});
