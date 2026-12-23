// 1Password CLI adapter: `op read <reference>`. Soft-skips: with no `op`, a locked vault or an unknown reference it
// returns null, and the command says what to set instead.

import { spawnSync } from "node:child_process";

import type { SecretReader } from "../domain/secrets";

export class OpCliReader implements SecretReader {
	constructor(private readonly spawnImpl: typeof spawnSync = spawnSync) {}

	read(reference: string): string | null {
		const out = this.spawnImpl("op", ["read", "--no-newline", reference], {
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "ignore"],
		});
		if (out.error || out.status !== 0) return null;
		const value = (out.stdout ?? "").trim();
		return value === "" ? null : value;
	}
}
