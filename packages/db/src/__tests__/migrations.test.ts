// `db:migrate` applies the files of `migrations/` in the order of the drizzle journal, and a deploy runs it first, so the
// folder has to be whole: every journal entry needs its SQL file, and no SQL file may sit outside the journal. The check
// exists because the baseline once never reached the repository (a global `*.sql` git ignore hid it) while the journal and
// the snapshot did: every database but the one it was made on failed with "No file ... found".

import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const folder = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "migrations");

interface Journal {
	entries: { idx: number; tag: string }[];
}

describe("migrations folder", () => {
	const journal = JSON.parse(readFileSync(resolve(folder, "meta", "_journal.json"), "utf8")) as Journal;
	const files = readdirSync(folder)
		.filter((name) => name.endsWith(".sql"))
		.map((name) => name.replace(/\.sql$/, ""));

	it("has the SQL file of every journal entry, and no other", () => {
		expect([...files].sort()).toEqual(journal.entries.map((entry) => entry.tag).sort());
	});

	it("numbers its entries from 0 with no gap", () => {
		expect(journal.entries.map((entry) => entry.idx)).toEqual(journal.entries.map((_, index) => index));
	});
});
