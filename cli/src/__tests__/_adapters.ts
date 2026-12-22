// Test helper: an Adapters set with only the adapter a test needs; the other getter fails loudly if called.

import type { Adapters } from "../config";
import type { ClerkProvider } from "../domain/clerk";
import type { DbProvider } from "../domain/db";
import type { SecretReader } from "../domain/secrets";

const never = (): never => {
	throw new Error("not expected to be called");
};

export function adaptersWith(parts: {
	db?: Partial<DbProvider>;
	clerk?: Partial<ClerkProvider>;
	secrets?: Partial<SecretReader>;
}): Adapters {
	return {
		db: parts.db ? () => parts.db as DbProvider : never,
		clerk: parts.clerk ? () => parts.clerk as ClerkProvider : never,
		// With none given, the vault has nothing to offer.
		secrets: parts.secrets ? () => parts.secrets as SecretReader : () => ({ read: () => null }),
	};
}

export const exit = (code: number): never => {
	throw new Error(`exit ${code}`);
};

/** Run `fn` as if stdout were a terminal (prompts are only offered then). */
export async function withTty<T>(fn: () => Promise<T>): Promise<T> {
	const had = Object.prototype.hasOwnProperty.call(process.stdout, "isTTY");
	const prev = (process.stdout as { isTTY?: boolean }).isTTY;
	Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true, writable: true });
	try {
		return await fn();
	} finally {
		if (had) {
			Object.defineProperty(process.stdout, "isTTY", { value: prev, configurable: true, writable: true });
		} else {
			delete (process.stdout as { isTTY?: boolean }).isTTY;
		}
	}
}
