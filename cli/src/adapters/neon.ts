// Neon (https://neon.tech) implementation of DbProvider.
// API reference: https://api-docs.neon.tech/reference/getting-started-with-neon-api

import type { DbBranch, DbProject, DbProvider } from "../domain/db";
import { ProviderApiError } from "../domain/errors";

const BASE_URL = "https://console.neon.tech/api/v2";

export interface NeonDbProviderOptions {
	apiKey: string;
	/** Override for tests. Defaults to global fetch. */
	fetch?: typeof fetch;
	/** Override base URL for tests. */
	baseUrl?: string;
}

export class NeonDbProvider implements DbProvider {
	private readonly fetch: typeof fetch;
	private readonly baseUrl: string;

	constructor(private readonly options: NeonDbProviderOptions) {
		this.fetch = options.fetch ?? globalThis.fetch;
		this.baseUrl = options.baseUrl ?? BASE_URL;
	}

	async listProjects(): Promise<DbProject[]> {
		const body = await this.request<{ projects: NeonProjectShape[] }>("GET", "/projects");
		return body.projects.map(mapProject);
	}

	async listBranches(input: { projectId: string }): Promise<DbBranch[]> {
		const body = await this.request<{ branches: NeonBranchShape[] }>(
			"GET",
			`/projects/${input.projectId}/branches`
		);
		return body.branches.map(mapBranch);
	}

	async resetBranch(input: { projectId: string; branchId: string; sourceBranchId: string }): Promise<void> {
		// Neon's "Restore branch" endpoint resets the target branch to match the
		// state of another branch. The previous state is preserved by Neon
		// under an automatic backup snapshot so the operation is reversible
		// within Neon, even though we treat it as one-way from the CLI.
		await this.request("POST", `/projects/${input.projectId}/branches/${input.branchId}/restore`, {
			source_branch_id: input.sourceBranchId,
		});
	}

	async enableExtension(input: { projectId: string; branchId: string; extension: string }): Promise<void> {
		// Neon doesn't have a dedicated "create extension" endpoint — extensions
		// are created by running SQL on the branch via the SQL Endpoint
		// (https://console.neon.tech/api/v2/projects/{id}/branches/{branchId}/databases/{name}/run_sql).
		const databases = await this.request<{ databases: NeonDbShape[] }>(
			"GET",
			`/projects/${input.projectId}/branches/${input.branchId}/databases`
		);
		const database = databases.databases[0];
		if (!database) {
			throw new ProviderApiError(
				"neon",
				404,
				"no databases on branch",
				`branch ${input.branchId} has no databases — initialize the branch first`
			);
		}
		await this.request(
			"POST",
			`/projects/${input.projectId}/branches/${input.branchId}/databases/${encodeURIComponent(database.name)}/run_sql`,
			{ query: `CREATE EXTENSION IF NOT EXISTS "${input.extension}"` }
		);
	}

	private async request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
		const fullUrl = `${this.baseUrl}${path}`;
		let response: Response;
		try {
			response = await this.fetch(fullUrl, {
				method,
				headers: {
					Authorization: `Bearer ${this.options.apiKey}`,
					"Content-Type": "application/json",
					Accept: "application/json",
				},
				...(body !== undefined ? { body: JSON.stringify(body) } : {}),
			});
		} catch (e) {
			const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
			throw new ProviderApiError("neon", 0, `fetch ${method} ${fullUrl} failed: ${detail}`);
		}
		if (!response.ok) {
			const text = await response.text();
			throw new ProviderApiError("neon", response.status, text);
		}
		if (response.status === 204) return undefined as T;
		return (await response.json()) as T;
	}
}

// --- raw response shapes (intentionally narrow; only fields we use) -------

interface NeonProjectShape {
	id: string;
	name: string;
}

interface NeonBranchShape {
	id: string;
	name: string;
	parent_id?: string;
	created_at: string;
}

interface NeonDbShape {
	id: number;
	name: string;
	owner_name: string;
}

function mapProject(raw: NeonProjectShape): DbProject {
	return { id: raw.id, name: raw.name };
}

function mapBranch(raw: NeonBranchShape): DbBranch {
	return {
		id: raw.id,
		name: raw.name,
		parentId: raw.parent_id ?? null,
		createdAt: raw.created_at,
	};
}
