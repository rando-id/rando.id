---
status: draft
issue: 715
---

# Themes in Holocron packages

## Decision

The generic parts of Rando's theme system move to Holocron and Rando consumes them. What is generic: the types, the
packs, the seeded generator, the colour helpers, the in-season windows, the Tamagui mapping, the cookie format, and the
picker and provider components. What stays in Rando: the saved-slot limits (`FREE_THEME_LIMIT` / `PAID_THEME_LIMIT`),
the account sync (API route, DB table, `packages/api-client` contract) and which packs a paid account may keep.

Holocron already has the base: `@theholocron/design-tokens` (`ThemePack`, `ThemePalette`, default theme, no UI library,
enforced by its `no-ui-library` test) and `@theholocron/holocron-adapter-tamagui` (`buildThemes`, a Tamagui config, a
provider). Rando's work in #674 to #677 and #713 grew a superset of them; this moves the superset upstream instead of
keeping two.

## Where things are today

| Rando (`packages/config/src/themes`, `packages/ui`, `apps/web/src/theme`)       | Holocron                                                      |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `ThemePalette` with 7 slots                                                     | `ThemePalette` with 10 (adds `contrast`, `success`, `danger`) |
| `ThemePack` adds `kind`, `activeFrom`, `activeTo`, `isPaid`                     | `ThemePack` is `id`, `name`, `light`, `dark`                  |
| ~45 packs (`default`, `holiday`, `everyday`), `example.theme.ts` template       | one default theme                                             |
| `generateThemePack(seed)`, `randomSeed`, `color.ts` (mix, contrast, readableOn) | nothing                                                       |
| `slots.ts` `paletteToSlots`, `packages/ui/src/themes.ts` `buildThemes`          | `buildThemes` in the Tamagui adapter                          |
| `prefs.ts` cookie parse/serialize, saved slots, limits                          | nothing                                                       |
| `ThemeProvider`, `ThemePicker`, `systemScheme` in `apps/web`                    | the adapter's `provider.tsx`                                  |

## Proposal

1. **Tokens (`@theholocron/design-tokens`).** Take the extra palette slots both ways: Rando packs gain `contrast`,
   `success` and `danger` (derived with `readableOn` and shared defaults, so no pack is hand-edited twice). Add the
   optional `kind`, `activeFrom`, `activeTo` and `isPaid` to `ThemePack`; they describe a pack, not Rando. Move the packs,
   `generateThemePack`, `randomSeed`, the colour helpers, `getActiveSeasonalPacks` and the `example` template here, with
   their tests (the WCAG AA contrast test over every registered pack is the guard for a contributed theme).
2. **Tamagui adapter.** Rando's `buildThemes` and `paletteToSlots` merge into the adapter's `buildThemes`, so
   `packages/ui` only calls it. Rando's `light_<id>` / `dark_<id>` names stay, because they are stored in no preference
   (only the pack id is).
3. **Picker and provider.** A Holocron component package takes `packs`, the current prefs, a `limit` and callbacks
   (`onChange`, `onSave`), and owns the system-mode handling (the `rando-scheme` cookie and blocking script from #711).
   The cookie name becomes a prop. `apps/web` supplies Rando's limit, the API sync, and its header placement.
4. **Prefs.** The cookie parse, serialize and `normalizePrefs` (tolerant validation, each saved theme once) move with the
   tokens. `checkPrefsUpdate` and the limit constants stay in Rando because they encode its tiers.
5. **Rando after the move.** `packages/config/src/themes` shrinks to the limits and the sync rules, re-exporting what the
   API needs. `THEME_PACKS` comes from Holocron; Rando adds no pack of its own unless it is Rando-specific.

## Phasing (a `gh stack`)

Each layer is a Holocron release followed by a Rando PR, so a layer cannot merge before its Holocron version exists.

1. Spec (this one). Merge before any code.
2. **Holocron:** design-tokens gains the slots, the pack fields, the packs, the generator, the helpers and tests.
   **Rando:** adopt it, delete the local copies (#715).
3. **Holocron:** the Tamagui adapter takes the merged `buildThemes`. **Rando:** `packages/ui` calls it.
4. **Holocron:** the picker and provider component. **Rando:** `apps/web` uses it (#716).
5. Clean-up: remove what is left unused, update the wiki and `example.theme.ts` pointer.

## Risks

- **Pack ids are stored forever** (in the cookie and the account). Renaming an id during the move would silently reset
  people's choice. The move must keep every id; a test pins the id list.
- **Version lockstep.** Rando pins Holocron through the workspace catalog, so each layer needs the Holocron release
  first. The stack can be built locally against a linked checkout, but it cannot merge until the release is out.
- **Scope in Holocron.** `design-tokens` forbids a UI library, so the picker cannot live there; it lives in the new
  `theme-component` package.
- **Palette change.** Adding three slots to every pack touches ~45 files; derive them, do not hand-pick.

## Out of scope

Account sync and the saved-slot rules (they stay in Rando), native and admin pickers, and any payment logic.

## Decisions on the open questions

- **Picker and provider:** a new `theme-component` package in the components repo. It depends on `design-tokens` for the
  types and packs, and holds no pack data of its own.
- **In-season rule:** stays in Rando. "A seasonal pack is free and never uses a slot" is a pricing rule, so `usesSlot`
  and the limits are Rando's. Holocron only exposes `getActiveSeasonalPacks` (which packs are in their window).
- **Packs:** one package, `design-tokens`, with separate exports (the default theme from the root, the packs from a
  `/packs` subpath), so a consumer that wants only the default does not import 45 palettes. If that proves awkward, the
  packs split into their own `theme-packs` package later without changing the ids.
