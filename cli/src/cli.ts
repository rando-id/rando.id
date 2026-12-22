// Top-level CLI entry point. Wires commander, registers the verb groups (sync, copy, create, enable, render, lint, start),
// and handles errors uniformly (exits non-zero with a stderr message).

import { Command } from "commander";

import { completionCommand } from "./commands/completion";
import { copyCommand } from "./commands/copy";
import { createCommand } from "./commands/create";
import { enableCommand } from "./commands/enable";
import { lintCommand } from "./commands/lint";
import { renderCommand } from "./commands/render";
import { startCommand } from "./commands/start";
import { syncCommand } from "./commands/sync";
import { type Adapters, createAdapters } from "./config";
import { MissingConfigError, NotFoundError, ProviderApiError } from "./domain/errors";
import { defaultIo, type Io } from "./output";

export interface RunOptions {
	/** Override adapters (used in tests). Defaults to env-driven factory. */
	adapters?: Adapters;
	/** Override stdout/stderr (used in tests). */
	io?: Io;
	/** Override `process.exit` (used in tests). */
	exit?: (code: number) => never;
}

/**
 * Build the commander program and execute it with the given argv. Returns
 * a promise that resolves once the command (sync or async) finishes.
 */
export async function run(argv: string[], options: RunOptions = {}): Promise<void> {
	const io = options.io ?? defaultIo;
	const adapters = options.adapters ?? createAdapters();
	const exit = options.exit ?? ((code: number) => process.exit(code));

	const program = new Command("rando")
		.description("Rando.id helpers: sync and copy databases, create users")
		.exitOverride() // throw instead of process.exit so we control teardown
		.showSuggestionAfterError() // commander prints "did you mean ..." on typos
		.showHelpAfterError(); // and shows --help so users see options after errors

	program.addCommand(syncCommand(adapters, io));
	program.addCommand(copyCommand(io));
	program.addCommand(createCommand(adapters, io));
	program.addCommand(enableCommand(adapters, io));
	program.addCommand(renderCommand(io));
	program.addCommand(lintCommand(io));
	program.addCommand(startCommand(io));
	program.addCommand(completionCommand(io));

	try {
		await program.parseAsync(["node", "rando", ...argv]);
	} catch (e) {
		handleError(e, io, exit);
	}
}

function handleError(error: unknown, io: Io, exit: (code: number) => never): void {
	const errLabel = io.colors.error("error:");
	const hintLabel = io.colors.hint("hint:");
	if (error instanceof MissingConfigError) {
		io.stderr(`${errLabel} ${error.message}`);
		io.stderr(`${hintLabel} set ${io.colors.bold(error.variable)} in your environment (see .env.example)`);
		exit(2);
	}
	if (error instanceof NotFoundError) {
		io.stderr(`${errLabel} ${error.message}`);
		exit(3);
	}
	if (error instanceof ProviderApiError) {
		io.stderr(`${errLabel} ${io.colors.bold(error.provider)} API ${error.status}`);
		io.stderr(io.colors.hint(error.body));
		exit(4);
	}
	// Commander throws CommanderError for things like --help and invalid args.
	// It already prints its own message; we just translate the exit code.
	if (error && typeof error === "object" && "code" in error && "exitCode" in error) {
		const exitCode = (error as { exitCode: number }).exitCode;
		exit(exitCode || 0);
	}
	if (error instanceof Error) {
		io.stderr(`${errLabel} ${error.message}`);
		exit(1);
	}
	io.stderr(`${errLabel} ${String(error)}`);
	exit(1);
}
