import { describe, expect, it } from "vitest";

import { completionCommand } from "../commands/completion";
import { captureIo } from "./helpers";

async function emit(shell: string): Promise<string> {
	const cap = captureIo();
	await completionCommand(cap.io).parseAsync(["node", "completion", shell]);
	return cap.stdout.join("\n");
}

describe("completion command", () => {
	it("prints a bash script that registers the completer", async () => {
		const out = await emit("bash");
		expect(out).toContain("complete -F _rando_completion rando");
		expect(out).toContain('compgen -W "sync copy create enable render lint start completion help"');
		expect(out).toContain('compgen -W "users token"');
	});

	it("prints a zsh script", async () => {
		const out = await emit("zsh");
		expect(out).toContain("#compdef rando");
		expect(out).toContain("_values 'subcommand' 'bash' 'zsh' 'fish'");
	});

	it("prints fish completions for top-level and nested commands", async () => {
		const out = await emit("fish");
		expect(out).toContain('complete -c rando -n "__fish_use_subcommand" -a "sync"');
		expect(out).toContain('__fish_seen_subcommand_from sync" -a "db"');
	});

	it("rejects an unknown shell", async () => {
		await expect(emit("powershell")).rejects.toThrow(/Unsupported shell "powershell"/);
	});
});
