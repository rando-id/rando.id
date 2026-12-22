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
2. **`rando token [email]` in `cli/`.** Uses the Clerk Backend API (the secret key of the layer named by `--env`) to
   create a session for the dedicated test user (the email argument, else `RANDO_TEST_USER_EMAIL` from the layer's 1Password Environment) and mint a token from it, and prints the token. For scripts and CI:
   `AUTH_TOKEN=$(rando token --env preview) pnpm api:test`. It follows the adapter pattern of the other
   `cli/` commands, is idempotent, and soft-skips with a message when the secret key is not set.

## Safety

- The token is the user's own session token, short-lived (Clerk's default is 60 seconds); the route does not extend
  it and never logs it. `Cache-Control: no-store`.
- Admin only, on the same allowlist as every admin page. A 403 is the same answer for every refusal.
- `rando token` needs the Clerk secret key, which is already the trust level of `rando create users`. It refuses the
  `prod` layer.
- Neither path is reachable from the public web app or the API.

## Open

- Whether a longer-lived Clerk JWT template is worth it for the script (it would need its own Clerk setting); a
  fresh 60-second token per run is enough for `pnpm api:test`.
- Running the Bruno collection with a token is a Holocron concern (`holocron open requests` fills the desktop
  workspace from the vault Environment; no Holocron command runs `bru` against a target yet).
