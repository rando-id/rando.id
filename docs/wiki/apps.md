# Rando.id — Refined Specification

> Status: living document. Draft 1, 2026-06-02.

## 1. Product vision

A contacts application organized by **location**, not by name. The friction of conventional contact apps is that they require deliberate name+detail entry at the moment of meeting; the reality is that you accumulate repeated, casual encounters at recurring locations (the baseball field, the park, the school pickup line) and never capture them. Rando.id makes the location the anchor and the person a child of that anchor, so "I don't remember the name but they're a baseball parent" is a sufficient search query.

### Differentiators

- Default sort is **distance from current location**, not alphabetical.
- Locations are first-class entities, with per-user nicknames over a shared canonical row.
- Designed mobile-first for capture-in-the-moment, with **offline-first** sync.

## 2. Locked technical decisions

| Layer              | Choice                                            | Notes                                                      |
| ------------------ | ------------------------------------------------- | ---------------------------------------------------------- |
| Web app            | Next.js (App Router)                              | `apps/web`                                                 |
| Native app         | Expo (managed)                                    | `apps/native`                                              |
| Admin app          | Next.js                                           | `apps/admin`, separate deploy                              |
| Shared UI          | Tamagui                                           | `packages/ui`                                              |
| API surface        | REST + OpenAPI, URL-versioned (`/v1`)             | `apps/api` (Next.js, serverless on Vercel)                 |
| Auth               | Clerk                                             | Webhooks sync `users`; first request creates a missing row |
| Database           | Postgres on Neon, PostGIS extension               | Distance-to-location queries                               |
| ORM                | Drizzle + Drizzle Kit migrations                  |                                                            |
| Sync engine        | PowerSync                                         | Local SQLite on every client, Postgres logical replication |
| Object storage     | Vercel Blob                                       | Signed upload URLs from API                                |
| Cache / rate limit | Upstash Redis                                     |                                                            |
| Maps               | OpenStreetMap (via MapLibre / Leaflet)            | Adapter layer to swap to Mapbox later                      |
| Geocoding          | Nominatim (OSM) initially                         | Adapter for swap                                           |
| Observability      | Sentry + Vercel logs + PostHog                    |                                                            |
| Payments           | Stubbed `subscription_tier` enum, no provider yet | Stripe + RevenueCat once stable                            |
| API mocking        | MSW (Storybook + Vitest + Playwright)             | Handlers double as contract                                |
| Component dev      | Storybook                                         | Web target; native via on-device                           |
| E2E tests          | Playwright with visual snapshots                  | Web only; native via Maestro later                         |
| Hosting            | Vercel-first                                      | Accepting lock-in for velocity                             |
| Monorepo           | pnpm + Turborepo                                  |                                                            |

## 3. Proposed monorepo layout

```text
rando/
├── apps/
│   ├── web/            # Next.js — main user-facing web app
│   ├── native/         # Expo (iOS + Android)
│   ├── admin/          # Next.js — admin dashboard
│   └── api/            # Next.js — public REST/OpenAPI surface
├── packages/
│   ├── ui/             # Tamagui components shared between web + native
│   ├── api-client/     # Generated OpenAPI types + fetch client
│   ├── db/             # Drizzle schema + migrations + query helpers
│   ├── sync/           # PowerSync client wrappers + schema mirror
│   ├── auth/           # Clerk wrappers (web + native)
│   ├── maps/           # Map adapter (OSM today, Mapbox tomorrow)
│   ├── config/         # Themes, feature flags, env loaders
│   ├── observability/  # Sentry + PostHog + log wrappers
│   └── testing/        # MSW handlers, fixtures, Playwright helpers
├── tooling/
│   ├── tsconfig/
│   └── tailwind-preset/ (if used)
└── specs/             # apps.md (this file), cli.md, …
```

## 4. Data model (v1 sketch)

```text
users
  id, clerk_id, display_name, avatar_kind, avatar_value,
  subscription_tier ('free' | 'pro'), created_at, updated_at

locations  (canonical, shared)
  id, geo (PostGIS point), canonical_name, geocoded_address,
  source ('osm' | 'user'), created_at

location_aliases  (per-user override)
  id, location_id, user_id, nickname, notes

contacts  (owned by a user)
  id, owner_user_id, first_name, last_name, company,
  avatar_kind, avatar_value, favorite (bool), promoted (bool),
  notes, created_at, updated_at

contact_phones / contact_emails / contact_addresses / contact_socials / contact_pets
  multi-value child tables, each with (id, contact_id, label, value)

interactions  (the "I met this person here" event)
  id, contact_id, location_id, met_at, notes

lists
  id, owner_user_id, name, kind ('custom' | 'location' | 'group' | 'favorites' | 'promoted'),
  cover_image, created_at, updated_at

list_locations  (for kind='location')
  list_id, location_id

list_children   (for kind='group')
  parent_list_id, child_list_id

list_members
  list_id, contact_id, added_at

themes
  id, name, kind ('seasonal' | 'custom'), light_palette, dark_palette,
  active_from (nullable), active_to (nullable), is_paid

user_theme_prefs
  user_id, mode ('light' | 'dark' | 'system'),
  active_theme_id, saved_themes (text[])
```

### Spatial query — "sort by closest"

```sql
select c.*, l.canonical_name,
  ST_Distance(l.geo, ST_MakePoint(:lon, :lat)::geography) as meters
from contacts c
join interactions i on i.contact_id = c.id
join locations l on l.id = i.location_id
where c.owner_user_id = :uid
order by meters asc;
```

PostGIS index on `locations.geo` (GIST) makes this near-constant time.

## 5. Feature scope by phase

### MVP (v0.1)

- Auth (sign up, sign in, profile)
- Create contact with location + map picker + photo (photos/upload/monogram/emoji)
- Contact list, sorted by current distance, with group headers (Top Name Matches / Other Results)
- Search/filter by name & list
- Sort options: distance, last name, date added, date updated
- Contact detail page
- Edit contact
- Lists (custom + location-based + favorites)
- Favorite a contact
- Add/remove from list, list edit-mode with trash/checkmark
- Light/dark/system + one default theme
- QR code share (vCard payload) — both display and scan
- Offline-first: read + write while disconnected, sync on reconnect

### v0.2

- Groups of lists
- Promoted list + one-way push to OS contacts (Expo Contacts on native; vCard download on web)
- Multiple themes (free tier gets 2; paid gets all)
- Settings: theme selection, app version, sign out, delete account
- Admin dashboard skeleton (users list, manual merge, basic counts)

### v0.3+

- Auto-theme by date range _(paid)_
- Random-design avatars _(paid)_
- Artist-curated lists _(paid)_
- Stripe (web) + RevenueCat (native) wired up
- Admin: location heatmap, user-edit flows, merge tooling
- WhatsApp deep-links (per-contact + per-list)
- Native contacts two-way sync (if user-validated)

## 6. Cross-cutting

### Themes

Two-layer system: `mode` (light/dark/system, per user) × `theme` (palette pack). Each theme exports both light and dark palettes. Tamagui themes feature handles this natively — we define theme packs at build time and the user's selection switches Tamagui's active theme at runtime.

**Adding a theme.** Copy `packages/config/src/themes/example.theme.ts` (or add to `holiday.theme.ts`), fill in both palettes, and register it in `THEME_PACKS`. Nothing else: `@rando/ui` turns every registered pack into Tamagui `light_<id>` / `dark_<id>` themes, and the picker lists it. Rules the tests enforce: the id is unique and uses only `a-z`, `0-9` and `-` (Tamagui splits theme names on `_`; ids are stored in preferences, so never rename one), and `foreground` on `background` reaches WCAG AA (4.5:1) in both palettes. A seasonal pack sets `activeFrom` / `activeTo` and is suggested in the picker during that window, free and without using a saved slot.

<!--alex ignore black-->

**Packs shipped.** Seasonal (`holiday.theme.ts`): Winter Holidays, New Year, Lunar New Year, Black History Month, Valentine's, Mardi Gras, St. Patrick's, Easter, Earth Day, Cinco de Mayo, Pride, Juneteenth, Fireworks (4th of July), Summer, Autumn, Halloween, Diwali, Dia de Muertos and Harvest (Thanksgiving). Everyday (`everyday.theme.ts`, `kind: "custom"`, no window): Ocean, Forest, Sunset, Midnight, Mono, High Contrast, Sepia, Terminal, Candy, Nordic, Nocturne, Desert, Aurora, Lavender, Coffee, Sakura, Mint, Slate, Citrus, Blueprint, Ember, Glacier, Storm, Meadow, Neon, Retro and Tropical. Windows are month/day only and recur yearly, so a holiday whose date moves (Lunar New Year, Mardi Gras, Easter, Diwali, Thanksgiving) uses a fixed window wide enough for every year it can fall on. Lunar-calendar holidays that drift through the whole year (Eid, Ramadan) have no pack, and Hanukkah falls inside the Winter Holidays window. Every pack is also checked for text on the page and on the muted surface (4.5:1), primary and border (3:1) and text on the accent (3:1), in both modes (`theme-packs.test.ts`).

**Shuffle.** `generateThemePack(seed)` builds a pack from a seed, with the same contrast guarantee. It is not registered, so the web app applies it as CSS variables (`themeCssVars`) on the root surface; only the seed (`seed:<id>`) is stored.

**Choice and limits.** The choice lives in the `rando-theme` cookie (`apps/web/src/theme/prefs.ts`), which the root layout reads so the first paint is already themed. In `system` mode the server cannot see the OS scheme, so it renders from the `rando-scheme` cookie (the scheme this browser last resolved); a blocking inline script in the root layout hides the page before first paint when that hint is missing or wrong, and the theme provider reveals it once the real scheme is applied (a 3 second timeout reveals it regardless). Everyone can preview every theme. A user keeps `FREE_THEME_LIMIT` (2) or `PAID_THEME_LIMIT` (5) saved themes; the default and the in-season pack never use a slot. Signed in, the account is the source of truth: `GET`/`PUT /v1/me/theme` (stored in `user_theme_prefs`) is read once on load, every later change is sent to it in order, and the cookie is rewritten from it. The API checks theme ids and the limit with the same `@rando/config` rules as the picker, using the user's `subscription_tier` (`free` 2, `pro` 5), and the web app takes its limit from the response. If the API is unreachable the cookie keeps working.

### Icons

Both apps draw their icons with Holocron's `@theholocron/icon-component` from the Symbolset outlines in `@theholocron/symbolset-icons`. `apps/web/src/icons.ts` (a DOM `<svg>`, from `@theholocron/icon-component`) and `apps/native/src/icons.ts` (react-native-svg, from `@theholocron/icon-component/native`) each make every icon once (`makeIcon(name, outline)`) from the same outlines (Star, Left, Plus); a screen imports it from there, and only the outlines imported reach the bundle. `size` defaults to 24 and the colour is set with `color` (native) or the text colour (web). An icon beside a label is decorative (hidden from assistive technology); one that carries meaning alone, such as the favourite star in a list row, takes a `title` (native also accepts `accessibilityLabel`). Add an icon by importing its outline from `@theholocron/symbolset-icons/standard` (or another set) in both `icons.ts` files. Native needs `react-native-svg`, held at the version the Expo SDK expects (`~15.15.4` for SDK 56; check with `npx expo install --check` when the SDK moves). The native icons have not been run on a device yet, only under jsdom with the icon module mocked. The Symbolset sets are commercial: read the licence in `@theholocron/symbolset-icons` before adding a set.

### Avatars

Five variants: photo (uploaded to Vercel Blob), gravatar (resolve email → md5 hash → URL), monogram (computed from name initials + deterministic shade), emoji (single grapheme), random-design (paid; generative seeded by user_id). Stored as `(avatar_kind, avatar_value)` — value semantics depend on kind.

### Sharing (QR code)

QR payload is a signed `https://rando.id/v/<token>` URL. Scanning navigates to the shared profile preview where the user can save as a contact. vCard export is the fallback for non-Rando recipients.

### Offline / sync semantics

- Every client (web + native) holds a SQLite mirror of the user's data via PowerSync.
- Reads always hit local SQLite. Writes are written locally and queued for sync.
- Conflict resolution: last-write-wins on individual fields, except `contact_phones`/`emails`/etc which are additive (sets, not merges).
- The REST API handles only: auth-adjacent endpoints, signed photo upload URLs, share-token resolution, payments (later), admin operations. Per-user CRUD goes through PowerSync.

### Privacy

- GPS coordinates are stored on `locations` (a shared resource), but a user's _visit history_ (which locations they've created interactions at) is private to them.
- Admin heatmap aggregates at the location level — never per-user trails.
- Data deletion: cascade from `users` → contacts/interactions/lists. Locations are not deleted (they're shared).
- Retention: full data retained while subscription is active; 30 days post-cancellation, then hard delete.

### Observability

- Sentry: errors (web + native + API), tracing on API + web routes
- Vercel logs: structured JSON, retained 7 days
- PostHog: product events (contact_created, share_initiated, contact_favorited, etc.)
- Performance: Web Vitals via Vercel Analytics; native via Sentry performance

### Versioning

- API: URL-based (`/v1`, `/v2`). OpenAPI spec generated from route definitions; the request collection (Bruno) lives in `apps/api/requests/`.
- DB: Drizzle migrations checked into `packages/db/migrations`. CI fails if migration plan is non-additive on a release branch.
- Apps: SemVer at package level; deploy artifacts tagged with git SHA + version.

## 7. Open questions / decisions deferred

- **Search**: Postgres full-text vs Typesense vs Algolia. Postgres is enough for MVP scale; revisit if relevance becomes a problem.
- **Notifications**: do we want push notifications? Use case unclear yet — probably "X is near you" but needs product thought.
- **Pets field**: confirm scope — is it only name + species, or do we want photo + dob + vet?
- **Theme editor for "custom" themes**: paid feature, but UX not designed.
- **Artist-curated lists**: needs a creator surface — who creates, how do they upload, how do users discover? Likely v0.3 design exercise.
- **WhatsApp specifics**: deep-linking is fine; "connect a list to a WhatsApp group" probably means storing the group's invite URL per list. Confirm scope.
- **Account merge UX**: a contact you've promoted might already exist as another contact you've created. Need a merge flow eventually.
- **Geocoding rate limits**: Nominatim has aggressive usage limits — need a serverside cache (Upstash) and probably a paid geocoder for production.
- **Map tiles**: free OSM tile servers throttle; will need to either self-host tiles or use a paid tile provider (Mapbox/Stadia/Protomaps) past MVP.

## 8. What's _not_ in scope (yet)

- Group messaging / chat
- Social graph between Rando users
- Event scheduling
- Calendar integration
- Family sharing of contact lists
- Business contacts / CRM features
