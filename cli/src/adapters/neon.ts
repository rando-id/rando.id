// Neon (https://neon.tech) implementation of DbProvider, over Holocron's Neon client.
// API reference: https://api-docs.neon.tech/reference/getting-started-with-neon-api

import { ProviderApiError as HolocronApiError } from "@theholocron/http-client";
import { createNeonClient, type NeonBranch, type NeonClient, type NeonProject } from "@theholocron/neon-client";

import type { DbBranch, DbProject, DbProvider } from "../domain/db";
import { ProviderApiError } from "../domain/errors";

export interface NeonDbProviderOptions {
	apiKey: string;
	/** Override for tests. Defaults to global fetch. */
	fetch?: typeof fetch;
	/** Override base URL for tests. */
	baseUrl?: string;
}

export class NeonDbProvider implements DbProvider {
	private readonly neon: NeonClient;

	constructor(options: NeonDbProviderOptions) {
		this.neon = createNeonClient({ token: options.apiKey, fetch: options.fetch, baseUrl: options.baseUrl });
	}

	async listProjects(): Promise<DbProject[]> {
		const body = await this.call(() => this.neon.projects.list());
		return body.projects.map(mapProject);
	}

	async listBranches(input: { projectId: string }): Promise<DbBranch[]> {
		const body = await this.call(() => this.neon.branches.list(input.projectId));
		return body.branches.map(mapBranch);
	}

	async resetBranch(input: { projectId: string; branchId: string; sourceBranchId: string }): Promise<void> {
		// Neon's "Restore branch" endpoint resets the target branch to match the
		// state of another branch. The previous state is preserved by Neon
		// under an automatic backup snapshot so the operation is reversible
		// within Neon, even though we treat it as one-way from the CLI.
		await this.call(() => this.neon.branches.restore(input.projectId, input.branchId, input.sourceBranchId));
	}

	async enableExtension(input: { projectId: string; branchId: string; extension: string }): Promise<void> {
		// Neon doesn't have a dedicated "create extension" endpoint: extensions
		// are created by running SQL on the branch through `run_sql`.
		const { databases } = await this.call(() => this.neon.databases.list(input.projectId, input.branchId));
		const database = databases[0];
		if (!database) {
			throw new ProviderApiError(
				"neon",
				404,
				"no databases on branch",
				`branch ${input.branchId} has no databases — initialize the branch first`
			);
		}
		await this.call(() =>
			this.neon.databases.runSql(
				input.projectId,
				input.branchId,
				database.name,
				`CREATE EXTENSION IF NOT EXISTS "${input.extension}"`
			)
		);
	}

	/** Runs one client call and reports a failure as this CLI's `ProviderApiError`, so commands print it as before. */
	private async call<T>(run: () => Promise<T>): Promise<T> {
		try {
			return await run();
		} catch (e) {
			if (e instanceof HolocronApiError) {
				// The client sets `status` to 0 when no response came back, and `details` is the raw body text.
				throw new ProviderApiError("neon", e.status as number, e.details as string, e.message);
			}
			throw e;
		}
	}
}

function mapProject(raw: NeonProject): DbProject {
	return { id: raw.id, name: raw.name ?? raw.id };
}

function mapBranch(raw: NeonBranch): DbBranch {
	return {
		id: raw.id,
		name: raw.name,
		parentId: raw.parent_id ?? null,
		createdAt: raw.created_at,
	};
}
