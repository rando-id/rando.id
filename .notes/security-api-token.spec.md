---
status: draft
issue: 687
---

# A signed-in API token for testing

## Problem

The Rando API takes a Clerk session token as a bearer token (`createApiClient({ getToken })`). The Bruno collection
has an `authToken` variable for it, but nothing produces one: the signed-in requests (`/v1/me/theme`, contacts,
lists) can only be checked as "rejected" (`oneOf([401, 403, 404])`, #63). A person trying a PR's API preview has to
copy a token out of the browser console, and it lasts about a minute.

## Decision

Two ways to get a token, one for people and one for scripts. Neither adds a route to the API.

1. **`GET /me/token` in the admin app.** Returns `{ "token": "...", "expiresAt": <epoch seconds> }` for the signed-in
   admin, from Clerk's `auth().getToken()`. The admin app's proxy already refuses anyone not on `ADMIN_ALLOWED_EMAILS`
   (403), so the route needs no gating of its own. It is a route in the admin app, not in the API: the API is on
   another host, so it cannot read the web session, and an API route that mints tokens would be a credential issuer
   on the public surface.
2. **`rando create token [email]` in `cli/`.** Uses the Clerk Backend API to create a session for the dedicated test
   user (the email argument, else `RANDO_TEST_USER_EMAIL`) and mint a token from it, and prints only the token. Like
   `rando create users`, the Clerk instance is the one `$CLERK_SECRET_KEY` belongs to, so the layer is chosen by
   loading its 1Password Environment (`op run --environment <id> -- rando create token`). For scripts and CI:
   `AUTH_TOKEN=$(op run --environment <id> -- rando create token) pnpm api:test`. It follows the adapter pattern of
   the other `cli/` commands and reports what is missing when the key or the email is not set.

## Safety

- The token is the user's own session token, short-lived (Clerk's default is 60 seconds); the route does not extend
  it and never logs it. `Cache-Control: no-store`.
- Admin only, on the same allowlist as every admin page. A 403 is the same answer for every refusal.
- `rando create token` needs the Clerk secret key, which is already the trust level of `rando create users`. Clerk
  only lets a development instance create a session, and the command refuses an `sk_live_` key before any call.
- Neither path is reachable from the public web app or the API.

## Open

- Whether a longer-lived Clerk JWT template is worth it for the script (it would need its own Clerk setting); a
  fresh 60-second token per run is enough for `pnpm api:test`.
- Running the Bruno collection with a token is a Holocron concern (`holocron open requests` fills the desktop
  workspace from the vault Environment; no Holocron command runs `bru` against a target yet).
