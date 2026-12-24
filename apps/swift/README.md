# Rando for iOS

Native SwiftUI + SwiftData app. People list, a contact form with a MapKit place picker, contact detail, a map of
everyone you have met, lists, and optional sign-in with Clerk that syncs with `apps/api`.

## Running it

```sh
brew install xcodegen          # once
cd apps/swift
xcodegen generate              # the .xcodeproj is generated and gitignored; project.yml is the source
open Rando.xcodeproj           # pick a simulator, press ⌘R
```

With no configuration the app is **local-only**: no sign-in, data stays on the device.

To turn on sign-in and sync, fill `Config/Local.xcconfig` (gitignored) from the vault, like the other apps do:

```sh
pnpm exec holocron dev -- apps/swift/scripts/render-config.sh   # reads the `dev` layer (1Password Environment)
xcodegen generate
```

The script accepts the names in `.env.example` and, as a fallback, the ones the Expo and Next apps already use
(`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_RANDO_API_URL`), so the existing Environment needs no new entry. To
do it by hand instead, copy `Config/Local.xcconfig.example` and set:

| Key                     | Value                                                                             |
| ----------------------- | --------------------------------------------------------------------------------- |
| `CLERK_PUBLISHABLE_KEY` | the `pk_test_…` key of the Clerk application the web and native apps use          |
| `API_BASE_URL`          | `http://localhost:4000` for `pnpm dev` on the API; the deployed API URL otherwise |

In the Clerk dashboard the application also needs the **Native API** enabled and this app registered under
_Native applications_ (bundle id `id.rando.ios`). Associated Domains (passkeys) and Sign in with Apple are not set up yet.

## How data flows

SwiftData is the source of truth for the UI. When signed in, `SyncEngine` pushes local edits and then pulls the
server state (pull-to-refresh on People, and after every save). `Sync.swift` documents the rules; they are tested in
`RandoTests/SyncEngineTests.swift` against a stubbed `URLSession`.

The API carries only part of what the app stores. These stay on the device:

- phones, emails, socials, addresses, pets, tags, birthday, job title, avatars (photo/emoji), list emoji
- every meeting after the first; the API has one location per contact and no way to add another

## Known API gaps (follow-ups)

- no `DELETE /v1/contacts/:id`, so deletes are remembered on the device and never reach the server
- creating a contact requires a location, so a contact without a place stays local until it gets one
- the contact payload has no `company`, no meeting time and no multi-value fields
- `PATCH /v1/contacts/:id` cannot change `promoted`

## Tests

```sh
xcodebuild test -project Rando.xcodeproj -scheme Rando -destination 'platform=iOS Simulator,name=iPhone 17 Pro'
```

Debug launch arguments: `-seed` (sample contacts, skips the welcome), `-inMemory` (throwaway store),
`-tab N` (start on a tab), `-openFirst` (open the first contact), `-showForm` (open the new-contact form).
