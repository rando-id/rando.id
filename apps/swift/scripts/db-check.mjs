// Says whether the DATABASE_URL in the environment can serve the API: reachable, has the schema, and has the signed-in
// person's row. Prints no credentials, hosts or data, only what to fix. Run under the vault:
//
//   cd apps/api && holocron dev -- node ../swift/scripts/db-check.mjs   (or `pnpm swift:doctor`)
import { createRequire } from "node:module";

// `postgres` is a dependency of @rando/db, not of the root, so resolve it from there.
const require = createRequire(new URL("../../../packages/db/package.json", import.meta.url));
const loaded = require("postgres");
const postgres = loaded.default ?? loaded;

const raw = process.env.DATABASE_URL;
if (!raw) {
	console.log("db: DATABASE_URL is not set in this environment");
	process.exit(1);
}

let url;
try {
	url = new URL(raw);
} catch {
	console.log("db: DATABASE_URL is not a valid URL");
	process.exit(1);
}

const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
console.log(`db: ${local ? "local Postgres" : "remote Postgres"}, database "${url.pathname.slice(1) || "(none)"}"`);

const sql = postgres(raw, { max: 1, connect_timeout: 8, onnotice: () => {} });
try {
	const [r] = await sql`
		select
			to_regclass('public.users') is not null as users_table,
			to_regclass('public.contacts') is not null as contacts_table,
			(select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'users') as user_columns
	`;
	console.log(
		`db: reachable. users table: ${r.users_table ? "yes" : "NO"}, contacts table: ${r.contacts_table ? "yes" : "NO"}`
	);
	if (!r.users_table || !r.contacts_table) {
		console.log("db: the schema is missing. Run: DATABASE_URL=<this database> pnpm --filter @rando/db db:migrate");
		process.exitCode = 1;
	} else {
		const [u] = await sql`select count(*)::int as n from users`;
		console.log(
			`db: ${u.n} user row(s). The API only knows people who have a row here (created by the Clerk webhook or \`rando create users\`).`
		);
		if (u.n === 0) process.exitCode = 1;
	}
} catch (e) {
	const code = e && typeof e === "object" && "code" in e ? e.code : "";
	const msg = e instanceof Error ? e.message.replace(/postgres(ql)?:\/\/\S+/g, "<url>") : String(e);
	console.log(
		`db: cannot query it (${code || "error"}): ${msg.slice(0, 200) || "nothing is listening there, or it timed out"}`
	);
	process.exitCode = 1;
} finally {
	await sql.end({ timeout: 2 });
}
