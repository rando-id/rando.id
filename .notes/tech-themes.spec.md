---
status: draft
issue: 670
---

# Switchable themes — holiday and seeded random

## Decision

Themes are data. A `ThemePack` (`packages/config/src/themes`) is the only thing a contributor writes to add a theme.
`packages/ui` turns every registered pack into Tamagui `light_<id>` / `dark_<id>` themes, and the web app switches
between them with one `<Theme name>` wrapper at the root.

## Pieces

- **Pipeline.** `buildThemes(packs)` in `packages/ui` maps a `ThemePack` palette onto Tamagui's theme slots
  (`background`, `color`, `borderColor`, hover/press steps, `accent`). `createTamagui` receives the default config's
  themes plus the generated ones. Adding a theme = copy `example.theme.ts`, register it in `THEME_PACKS`.
- **Holiday.** Seasonal packs carry `activeFrom` / `activeTo`; `getActiveSeasonalPacks(packs, now)` suggests the
  current one in the picker. The active holiday pack is always selectable and never uses a saved slot.
- **Seeded random.** `generateThemePack(seed)` derives a palette from a seed (hue rotation, fixed lightness bands) and
  nudges foreground lightness until WCAG AA contrast (4.5:1) holds against the background. Same seed, same theme, on
  every platform. Only the seed is stored.
- **Limits.** `FREE_THEME_LIMIT` (2) / `PAID_THEME_LIMIT` (5) are _saved slots_: how many themes a user keeps in
  their personal picker. Everything is previewable. A shuffled theme takes a slot only when saved.
- **Persistence.** Cookie `rando-theme` (`<packId>[:<seed>]`, plus `mode`) is the fast path: the root layout reads it
  so SSR renders the right theme with no flash. The account preference is the source of truth and overwrites the
  cookie on sign-in. A signed-out user only has the cookie.
- **Light / dark.** Mode (`light` | `dark` | `system`) is independent of the pack; every pack ships both palettes.

## Phasing

1. Pipeline + seeded generator + tests (`packages/config`, `packages/ui`).
2. Web: provider, cookie, picker, layout restyled to tokens (no `lightColors` inline styles).
3. Account sync: DB column, API route, `packages/api-client` contract, Bruno requests. May be its own PR.

## Out of scope

Native and admin adoption (they share `@rando/ui`, so they inherit the pipeline; their pickers are follow-ups). Payment
and what makes a user "paid".

## Open

- Theme pack ids are stored in preferences, so they are stable forever once shipped.
- Where the picker lives in the UI (header menu vs a settings page).
