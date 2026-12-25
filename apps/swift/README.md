# Rando for iOS

Native SwiftUI + SwiftData app, laid out like iOS Contacts: the People tab opens on the last list you viewed ("All Randos" at first), with your account card on top and an A-Z index; the back arrow goes to Lists. People list, a contact form with a MapKit place picker, contact detail, a map of
everyone you have met, lists, and optional sign-in with Clerk that syncs with `apps/api`.

## Running it

```sh
brew bundle --file .humans/Brewfile   # once (installs xcodegen; Xcode comes from the App Store)
cd apps/swift
xcodegen generate              # the .xcodeproj is generated and gitignored; project.yml is the source
open Rando.xcodeproj           # pick a simulator, press ⌘R
```

With no configuration the app is **local-only**: no sign-in, data stays on the device.

To turn on sign-in and sync, fill `Config/Local.xcconfig` (gitignored) from the vault, like the other apps do:

```sh
pnpm swift:dev      # holocron dev: vault values, the rando-dev tunnel, database, API, and Xcode opened
```

The names are in `.env.example`: `RANDO_CLERK_PUBLISHABLE_KEY` and `RANDO_API_URL` (add both to the
`dev` Environment in 1Password). `RANDO_API_URL` is `http://localhost:4000` for the simulator, or
`https://dev-api.rando-id.dev`, the `rando-dev` Cloudflare tunnel that `swift:dev` opens (`dev` in
`apps/api/holocron.config.ts`) and a real device can reach. To
do it by hand instead, copy `Config/Local.xcconfig.example` and set:

| Key                     | Value                                                                             |
| ----------------------- | --------------------------------------------------------------------------------- |
| `CLERK_PUBLISHABLE_KEY` | the `pk_test_…` key of the Clerk application the web and native apps use          |
| `API_BASE_URL`          | `http://localhost:4000` for `pnpm dev` on the API; the deployed API URL otherwise |

In the Clerk dashboard the application also needs the **Native API** enabled and this app registered under
_Native applications_ (bundle id `id.rando.ios`). Associated Domains (passkeys) and Sign in with Apple are not set up yet.

## How data flows

SwiftData is the source of truth for the UI, and the account is only a bridge to the web: signing out keeps every contact on the device. When signed in, `SyncEngine` pushes local edits and then pulls the
server state (pull-to-refresh on People, and after every save). `Sync.swift` documents the rules; they are tested in
`RandoTests/SyncEngineTests.swift` against a stubbed `URLSession`. A new contact goes up with its own id, so a retry (or a second device) cannot create a duplicate, and deletes are kept as tombstones in the store until `DELETE /v1/contacts/:id` has succeeded.

The API carries only part of what the app stores. These stay on the device:

- phones, emails, socials, addresses, pets, tags, birthday, job title, avatars (photo/emoji), list emoji
- every meeting after the first; the API has one location per contact and no way to add another

## Known API gaps (follow-ups)

- creating a contact requires a location, so a contact without a place stays local until it gets one
- the contact payload has no `company`, no meeting time and no multi-value fields
- `PATCH /v1/contacts/:id` cannot change `promoted`

## Tests

From the repo root (each soft-skips off macOS, so nothing breaks on a Linux runner):

```sh
pnpm swift:test     # xcodegen + xcodebuild test on the iPhone 17 simulator (SIMULATOR='iPhone 17 Pro' to change)
pnpm swift:build    # the same build without the tests
pnpm swift:dev      # one command: config from the vault, Xcode project opened, database and API started (Ctrl-C stops the API)
```

`apps/swift` is deliberately not a pnpm workspace package: a package gets a Codecov flag and an lcov upload in the
generated workflows, and Xcode has neither. The scripts live in the root `package.json` instead.

Debug launch arguments: `-seed` (sample contacts, skips the welcome), `-random N` (add N made-up people), `-inMemory` (throwaway store),
`-tab N` (start on a tab), `-openFirst` (open the first contact), `-showForm` (open the new-contact form).
