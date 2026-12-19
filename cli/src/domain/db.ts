// Database domain interface. Implemented by vendor-specific adapters (Neon,
// Supabase, etc.). All operations are scoped by a single project that the
// caller has access to.

export interface DbProject {
	id: string;
	name: string;
}

export interface DbBranch {
	id: string;
	name: string;
	parentId: string | null;
	createdAt: string;
}

export interface DbProvider {
	/** List all projects this account can see. */
	listProjects(): Promise<DbProject[]>;

	/** List branches in a project. */
	listBranches(input: { projectId: string }): Promise<DbBranch[]>;

	/** Enable an extension (e.g. "postgis") on a branch's default database. */
	enableExtension(input: { projectId: string; branchId: string; extension: string }): Promise<void>;

	/**
	 * Reset a branch to match a source branch's current state — analogous to
	 * `git reset --hard` between two branches in the same project. The dest
	 * branch is overwritten in place; its history is preserved by the
	 * provider under a snapshot name. Irreversible from the CLI's POV.
	 */
	resetBranch(input: {
		projectId: string;
		/** Branch to overwrite (destination). */
		branchId: string;
		/** Branch whose state will be copied (source). */
		sourceBranchId: string;
	}): Promise<void>;
}
