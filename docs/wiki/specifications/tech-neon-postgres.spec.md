---
status: accepted
issue: 273
---

# Postgres on Neon + PostGIS — database

## Decision

Neon-hosted Postgres for the deployed environments (Docker locally, a long-lived
Neon `preview` branch for the preview of `main`, a branch forked from `main` for
each preview deployment, and the `main` branch for production). PostGIS, for
distance queries, is enabled by `db:migrate` itself on every branch it migrates.

## Why

- **Neon's branching model is exactly what we need.** Per-PR DB branches via the Vercel integration; the preview branch diverges from main without affecting it; copy-on-write keeps cost low.
- **PostGIS, not a separate spatial service.** The contacts feature ("sort by closest") needs real geographic distance queries with proper great-circle math + a geography index. PostGIS gives us this in one extension; alternatives (Algolia GeoSearch, MongoDB geo, etc) would mean a second data store to keep in sync.
- **Standard Postgres.** No proprietary query language. Drizzle works against any Postgres. Migrations work against any Postgres. If Neon disappears tomorrow, we restore the dump anywhere.
- **Vercel-managed integration.** Neon is in Vercel's marketplace; one-click provisioning from a Vercel project sets up the DB + injects `DATABASE_URL`. The CLI's `vercel install neon` flow uses this.
- **Serverless connection pooling.** Vercel functions are inherently bursty; Neon's pgbouncer handles the connection lifecycle natively.

## Options considered

- **Supabase** — also Postgres, also has PostGIS, also has branching. Loses on: pulls in Supabase Auth (we picked Clerk), pulls in Supabase Storage (we picked Vercel Blob), pulls in Supabase Edge Functions (we use Next.js route handlers). Bundling-by-default makes it harder to swap one piece later.
- **PlanetScale (MySQL)** — branching model is great but no PostGIS. We'd have to roll spatial queries by hand. Killer for our distance feature.
- **Vercel Postgres** — under the hood is Neon anyway (Neon partnership) — and historically less feature-complete on the branching side.
- **CockroachDB** — overkill for our scale, more expensive, distributed-by-default complexity we don't need.
- **Self-host on a Hetzner VPS** — possible, painful to maintain, no managed branching.

## What we accept

- **PostGIS-on-Neon quirk:** Neon's REST API has no SQL-execution endpoint, so `CREATE EXTENSION IF NOT EXISTS postgis;` has to happen via a real pg connection. `db:migrate` (`packages/db`) enables it on a real connection before it applies the migrations, and `rando enable extension` does the same on one branch by hand.
- **Connection pooling considerations.** Pooled vs unpooled URLs; we use pooled for app runtime, unpooled for migrations.
- **Branch creation requires endpoint provisioning.** Neon's API will create a "metadata-only" branch without a compute endpoint by default. Our `createBranch` adapter now passes `endpoints: [{ type: 'read_write' }]` so this is solved.

## What would make us reconsider

- Neon pricing surprises us at scale.
- We need a feature Postgres can't do well (graph queries, full-text search beyond `pg_trgm`, etc) → consider adding a specialized data store alongside, not replacing Postgres.
- Vercel's Neon integration evolves in a way that locks us in further than we want.
