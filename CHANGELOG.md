## [0.20.0](https://github.com/rando-id/rando.id/compare/v0.19.0...v0.20.0) (2026-12-25)

### Features

* **swift:** ✨ Contacts-style people list, 1Password config, swift:dev ([#743](https://github.com/rando-id/rando.id/issues/743)) ([ea2cca0](https://github.com/rando-id/rando.id/commit/ea2cca06f7f6b0da6603551b508e78366b529f77))
* **swift:** ✨ iCloud sync, idempotent API create + DELETE, and sync status ([#744](https://github.com/rando-id/rando.id/issues/744)) ([b49f0c4](https://github.com/rando-id/rando.id/commit/b49f0c436f16ac42a3a470510a6a0296b333399b)), references [#737](https://github.com/rando-id/rando.id/issues/737)
* **swift:** ✨ native iOS app with local-first contacts, map picker and lists ([#739](https://github.com/rando-id/rando.id/issues/739)) ([75a024e](https://github.com/rando-id/rando.id/commit/75a024e6b65beff2f6e93a306e7b0a255623423c))
* **swift:** ✨ polish detail header, map framing and location permission ([#742](https://github.com/rando-id/rando.id/issues/742)) ([9192a14](https://github.com/rando-id/rando.id/commit/9192a1465ad1ab8e300f7a314a0e68448ba017b2))
* **swift:** ✨ sign in with Clerk, welcome flow and account tab ([#740](https://github.com/rando-id/rando.id/issues/740)) ([9d4ba28](https://github.com/rando-id/rando.id/commit/9d4ba280cbb5ef28f80ae9a68d12f57b57bbc844))
* **swift:** ✨ sync contacts and lists with the Rando API ([#741](https://github.com/rando-id/rando.id/issues/741)) ([f38a002](https://github.com/rando-id/rando.id/commit/f38a002eb3cb2110e785a66229c9e6262c5a4009))

### Bug Fixes

* **native:** 🐛 declare @babel/types so the Expo bundle resolves under pnpm ([#738](https://github.com/rando-id/rando.id/issues/738)) ([543db55](https://github.com/rando-id/rando.id/commit/543db559605a60083a3d2f7c3b768c9d9500bcbd))

## [0.19.0](https://github.com/rando-id/rando.id/compare/v0.18.0...v0.19.0) (2026-12-25)

### Features

* **api:** adopt clerk-client verifyWebhook and uri-utils origin helpers ([#732](https://github.com/rando-id/rando.id/issues/732)) ([f5a0d18](https://github.com/rando-id/rando.id/commit/f5a0d1858c66f8251984885c088006b9c1b1b41e)), closes [#728](https://github.com/rando-id/rando.id/issues/728)

## [0.18.0](https://github.com/rando-id/rando.id/compare/v0.17.0...v0.18.0) (2026-12-25)

### Features

* **api:** adopt Holocron's request script, spec fetch and op-env action ([#735](https://github.com/rando-id/rando.id/issues/735)) ([b4439e1](https://github.com/rando-id/rando.id/commit/b4439e134ff9e8948dafaf1b94da171aca1e3a92)), references [#729](https://github.com/rando-id/rando.id/issues/729) [#714](https://github.com/rando-id/rando.id/issues/714) [#73](https://github.com/rando-id/rando.id/issues/73)

## [0.17.0](https://github.com/rando-id/rando.id/compare/v0.16.0...v0.17.0) (2026-12-25)

### Features

* **maps:** adopt maps-client and http-client's abort signal ([#734](https://github.com/rando-id/rando.id/issues/734)) ([e1abb9a](https://github.com/rando-id/rando.id/commit/e1abb9ad135c7dce87726f131509d1e8fa1c0fbc)), closes [#730](https://github.com/rando-id/rando.id/issues/730)

## [0.16.0](https://github.com/rando-id/rando.id/compare/v0.15.0...v0.16.0) (2026-12-25)

### Features

* **brand,native:** adopt brand-kit 2.2.0 and native icon-component icons ([#733](https://github.com/rando-id/rando.id/issues/733)) ([a8f99ae](https://github.com/rando-id/rando.id/commit/a8f99ae8ef607c011516dfd9df5fef10934f29fb)), closes [#731](https://github.com/rando-id/rando.id/issues/731)

## [0.15.0](https://github.com/rando-id/rando.id/compare/v0.14.0...v0.15.0) (2026-12-24)

### Features

* **config:** call vendors only through Holocron's clients ([#725](https://github.com/rando-id/rando.id/issues/725)) ([ffe7a8b](https://github.com/rando-id/rando.id/commit/ffe7a8b99dbf8c787373beff7860bb349755fe5a)), references [#721](https://github.com/rando-id/rando.id/issues/721) [#714](https://github.com/rando-id/rando.id/issues/714) [#724](https://github.com/rando-id/rando.id/issues/724)
* **web:** draw the star, back arrow and plus with Holocron's icons ([#726](https://github.com/rando-id/rando.id/issues/726)) ([349b622](https://github.com/rando-id/rando.id/commit/349b6227dac4a0295ff2482bb049fed6f550066c)), references [#719](https://github.com/rando-id/rando.id/issues/719) [#714](https://github.com/rando-id/rando.id/issues/714) [#725](https://github.com/rando-id/rando.id/issues/725)

### Refactoring

* **config:** build every vitest config on @theholocron/vitest-config ([#723](https://github.com/rando-id/rando.id/issues/723)) ([2f733df](https://github.com/rando-id/rando.id/commit/2f733df6a6df92f837e31adb8fdeaf2bc42c9f46)), references [#717](https://github.com/rando-id/rando.id/issues/717) [#714](https://github.com/rando-id/rando.id/issues/714) [#717](https://github.com/rando-id/rando.id/issues/717) [#720](https://github.com/rando-id/rando.id/issues/720) [#721](https://github.com/rando-id/rando.id/issues/721) [#719](https://github.com/rando-id/rando.id/issues/719)
* **config:** use errorMessage from @theholocron/misc-utils ([#724](https://github.com/rando-id/rando.id/issues/724)) ([561a3b2](https://github.com/rando-id/rando.id/commit/561a3b2e926a1c0be7f093f0494844c0fd643aa9)), references [#720](https://github.com/rando-id/rando.id/issues/720) [#714](https://github.com/rando-id/rando.id/issues/714) [#723](https://github.com/rando-id/rando.id/issues/723)

### Documentation

* **config:** spec for moving the themes into Holocron packages ([#722](https://github.com/rando-id/rando.id/issues/722)) ([96743eb](https://github.com/rando-id/rando.id/commit/96743ebf91c5b39afd1517783d4e6a255add3b82))

## [0.14.0](https://github.com/rando-id/rando.id/compare/v0.13.0...v0.14.0) (2026-12-23)

### Features

* **config:** add holiday and everyday theme packs ([#713](https://github.com/rando-id/rando.id/issues/713)) ([fc5d732](https://github.com/rando-id/rando.id/commit/fc5d73258de9046636d42f130ed5ed7abe53a24b)), closes [#707](https://github.com/rando-id/rando.id/issues/707)

## [0.13.0](https://github.com/rando-id/rando.id/compare/v0.12.0...v0.13.0) (2026-12-23)

### Features

* **api:** create the users row on the first authenticated request ([#710](https://github.com/rando-id/rando.id/issues/710)) ([a24b734](https://github.com/rando-id/rando.id/commit/a24b734ace723a088601757bc5ba005b8a353f70)), closes [#701](https://github.com/rando-id/rando.id/issues/701)

### Bug Fixes

* **web:** avoid a light-to-dark flash when the theme mode is system ([#711](https://github.com/rando-id/rando.id/issues/711)) ([4e53511](https://github.com/rando-id/rando.id/commit/4e53511359dc7250dd97b8438dc5d44c03b234fc)), closes [#704](https://github.com/rando-id/rando.id/issues/704)

### Documentation

* **db:** spec for a scrubbed parent of the preview databases ([#709](https://github.com/rando-id/rando.id/issues/709)) ([7943a36](https://github.com/rando-id/rando.id/commit/7943a3689fc4d79419119172374d55f1489ce0c5)), references [#702](https://github.com/rando-id/rando.id/issues/702)

### Chores

* **api:** group the Bruno requests into folders ([#700](https://github.com/rando-id/rando.id/issues/700)) ([379e030](https://github.com/rando-id/rando.id/commit/379e030c96fcfe5fab671d25e2ec633d803d586f)), closes [#699](https://github.com/rando-id/rando.id/issues/699)
* **db:** drop the unused auto_seasonal column ([#712](https://github.com/rando-id/rando.id/issues/712)) ([03b2252](https://github.com/rando-id/rando.id/commit/03b2252777a50f072660c2b632c8946c1e35df51)), closes [#705](https://github.com/rando-id/rando.id/issues/705)

## [0.12.0](https://github.com/rando-id/rando.id/compare/v0.11.1...v0.12.0) (2026-12-23)

### Features

* **api:** store the theme choice on the account ([#676](https://github.com/rando-id/rando.id/issues/676)) ([0dd7c31](https://github.com/rando-id/rando.id/commit/0dd7c31e1ee76b6d51ac4214e0578d5a67521424)), references [#670](https://github.com/rando-id/rando.id/issues/670) [#670](https://github.com/rando-id/rando.id/issues/670)
* **config:** theme packs, holiday themes and a seeded generator ([#674](https://github.com/rando-id/rando.id/issues/674)) ([1989910](https://github.com/rando-id/rando.id/commit/198991059d12a5994b09ab4a0d9a01dff325f941)), references [#670](https://github.com/rando-id/rando.id/issues/670) [#670](https://github.com/rando-id/rando.id/issues/670)
* **web:** sync the theme choice with the account ([#677](https://github.com/rando-id/rando.id/issues/677)) ([42f81bb](https://github.com/rando-id/rando.id/commit/42f81bb6d15561651a5523dde0f177ff4f9385a3)), closes [#670](https://github.com/rando-id/rando.id/issues/670), references [#670](https://github.com/rando-id/rando.id/issues/670)
* **web:** theme picker with a cookie-backed choice ([#675](https://github.com/rando-id/rando.id/issues/675)) ([a87f4d6](https://github.com/rando-id/rando.id/commit/a87f4d607f9d97a69c7dc2ab548a22ac0b27dd27)), references [#670](https://github.com/rando-id/rando.id/issues/670) [#670](https://github.com/rando-id/rando.id/issues/670)

## [0.11.1](https://github.com/rando-id/rando.id/compare/v0.11.0...v0.11.1) (2026-12-23)

### Bug Fixes

* **api:** make the Bruno base URL override apply in the app and skip unfilled secrets ([#698](https://github.com/rando-id/rando.id/issues/698)) ([4c7c0b9](https://github.com/rando-id/rando.id/commit/4c7c0b9d44537cecc5bca3333e73671ed423b4f9)), references [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.11.0](https://github.com/rando-id/rando.id/compare/v0.10.4...v0.11.0) (2026-12-23)

### Features

* **cli:** ask Clerk for a one-hour token from rando create token ([#697](https://github.com/rando-id/rando.id/issues/697)) ([6923f5b](https://github.com/rando-id/rando.id/commit/6923f5b9062408b28ac99a0a0912c2a0e7aa46ac)), references [#63](https://github.com/rando-id/rando.id/issues/63) [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.10.4](https://github.com/rando-id/rando.id/compare/v0.10.3...v0.10.4) (2026-12-23)

### Bug Fixes

* **api:** send the session token as a bearer header in the Bruno collection ([#696](https://github.com/rando-id/rando.id/issues/696)) ([307e3b0](https://github.com/rando-id/rando.id/commit/307e3b0864eb0326cc189ba23eebb6457612734c)), references [#63](https://github.com/rando-id/rando.id/issues/63) [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.10.3](https://github.com/rando-id/rando.id/compare/v0.10.2...v0.10.3) (2026-12-23)

### Bug Fixes

* **cli:** send an empty body for the session token call and print Clerk's reason ([#695](https://github.com/rando-id/rando.id/issues/695)) ([87343fa](https://github.com/rando-id/rando.id/commit/87343fa86f40c5e8abfbc195219279214f4553dd)), references [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.10.2](https://github.com/rando-id/rando.id/compare/v0.10.1...v0.10.2) (2026-12-23)

### Bug Fixes

* **cli:** read the test user from the Holocron CI Test User login ([#694](https://github.com/rando-id/rando.id/issues/694)) ([e0848a7](https://github.com/rando-id/rando.id/commit/e0848a7736c4f6343aa2a126a44d669a63d1fd8c)), references [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.10.1](https://github.com/rando-id/rando.id/compare/v0.10.0...v0.10.1) (2026-12-23)

### Bug Fixes

* **api:** run rando create token by path in holocron open requests ([#693](https://github.com/rando-id/rando.id/issues/693)) ([59086ae](https://github.com/rando-id/rando.id/commit/59086ae7273c120e6f4a05a169d405f5ea410282)), references [#63](https://github.com/rando-id/rando.id/issues/63) [#687](https://github.com/rando-id/rando.id/issues/687)

### CI

* **api:** open the Bruno workspace with secrets and a PR's API preview ([#692](https://github.com/rando-id/rando.id/issues/692)) ([f1e14d6](https://github.com/rando-id/rando.id/commit/f1e14d6d605cf7e737b9a7f992490ec03129e1e3)), references [#3426](https://github.com/rando-id/rando.id/issues/3426) [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.10.0](https://github.com/rando-id/rando.id/compare/v0.9.0...v0.10.0) (2026-12-23)

### Features

* **admin:** an admin-only /me/token route that returns the session token ([#689](https://github.com/rando-id/rando.id/issues/689)) ([d52d956](https://github.com/rando-id/rando.id/commit/d52d9566cba1dce6b3535be17bfbadf2402bfc44)), references [#688](https://github.com/rando-id/rando.id/issues/688) [#687](https://github.com/rando-id/rando.id/issues/687)

### Documentation

* **admin:** draft the spec for an API token route and script ([#688](https://github.com/rando-id/rando.id/issues/688)) ([017af96](https://github.com/rando-id/rando.id/commit/017af96592be5add5ba20cf30b075d77c141b906)), references [#687](https://github.com/rando-id/rando.id/issues/687)

## [0.9.0](https://github.com/rando-id/rando.id/compare/v0.8.2...v0.9.0) (2026-12-23)

### Features

* **cli:** rando create token prints a session token for the test user ([#690](https://github.com/rando-id/rando.id/issues/690)) ([e0dec37](https://github.com/rando-id/rando.id/commit/e0dec372ae2de1fa3b1d6f8dc0abea1aeb11d3c9)), references [#687](https://github.com/rando-id/rando.id/issues/687) [#688](https://github.com/rando-id/rando.id/issues/688)

### Chores

* **cli:** move scripts/ into the rando CLI and add a knip config ([#669](https://github.com/rando-id/rando.id/issues/669)) ([1e859fb](https://github.com/rando-id/rando.id/commit/1e859fb4e9c3456970a70292059e5c546dd6cf3a)), closes [#667](https://github.com/rando-id/rando.id/issues/667), references [#667](https://github.com/rando-id/rando.id/issues/667)
* **config:** 🔧 add validate:deps, move native to TypeScript 6, run CI on Node 26 ([#671](https://github.com/rando-id/rando.id/issues/671)) ([513ace0](https://github.com/rando-id/rando.id/commit/513ace0eec10cbda7f04955c9cc5be17547dd5b9)), closes [#662](https://github.com/rando-id/rando.id/issues/662), references [#662](https://github.com/rando-id/rando.id/issues/662) [theholocron/holocron#3418](https://github.com/theholocron/holocron/issues/3418) [theholocron/holocron#3419](https://github.com/theholocron/holocron/issues/3419)
* **config:** 🔧 require lint:unused and validate:deps, archive two superseded specs ([#673](https://github.com/rando-id/rando.id/issues/673)) ([6ae9b30](https://github.com/rando-id/rando.id/commit/6ae9b30ae8c1cc8a03085df39497a350f9b735b5)), references [#667](https://github.com/rando-id/rando.id/issues/667) [#662](https://github.com/rando-id/rando.id/issues/662) [#246](https://github.com/rando-id/rando.id/issues/246)
* **config:** 🔧 require the build check ([#681](https://github.com/rando-id/rando.id/issues/681)) ([b3c4964](https://github.com/rando-id/rando.id/commit/b3c496430e674ac2517115f1f4f73b1d15a44c4e)), references [#665](https://github.com/rando-id/rando.id/issues/665) [#673](https://github.com/rando-id/rando.id/issues/673)
* **config:** 🔧 run the deployed apps on Node 26 ([#672](https://github.com/rando-id/rando.id/issues/672)) ([05d5078](https://github.com/rando-id/rando.id/commit/05d50783f1ae803f549c1119b1889179f39aec62)), references [theholocron/holocron#3418](https://github.com/theholocron/holocron/issues/3418)
* **config:** add the package.json metadata and move the pnpm overrides ([#664](https://github.com/rando-id/rando.id/issues/664)) ([109c41a](https://github.com/rando-id/rando.id/commit/109c41add04fcc1e4734d425dde57c9f4109f2e6)), closes [#663](https://github.com/rando-id/rando.id/issues/663), references [#662](https://github.com/rando-id/rando.id/issues/662)
* **config:** clean up the root dotfiles and docs the audit found ([#668](https://github.com/rando-id/rando.id/issues/668)) ([6610617](https://github.com/rando-id/rando.id/commit/6610617d5b045c23f69311954412c6161756e928)), closes [#666](https://github.com/rando-id/rando.id/issues/666), references [#666](https://github.com/rando-id/rando.id/issues/666) [#246](https://github.com/rando-id/rando.id/issues/246) [#246](https://github.com/rando-id/rando.id/issues/246) [#572](https://github.com/rando-id/rando.id/issues/572) [#200](https://github.com/rando-id/rando.id/issues/200) [#240](https://github.com/rando-id/rando.id/issues/240)
* **config:** lay out the catalogs by group and bump pnpm to 10.34.4 ([#665](https://github.com/rando-id/rando.id/issues/665)) ([1df17e3](https://github.com/rando-id/rando.id/commit/1df17e3035128ec0d71e8c5df1699703de2d826b)), references [#662](https://github.com/rando-id/rando.id/issues/662)
* **config:** move the release and eslint configs to TypeScript ([#659](https://github.com/rando-id/rando.id/issues/659)) ([b1a8efa](https://github.com/rando-id/rando.id/commit/b1a8efac6c57c759bd67c7d044eaae137018db3e)), closes [#658](https://github.com/rando-id/rando.id/issues/658), references [#653](https://github.com/rando-id/rando.id/issues/653)
* **config:** use @theholocron/tsconfig and add a root tsconfig ([#661](https://github.com/rando-id/rando.id/issues/661)) ([0f69665](https://github.com/rando-id/rando.id/commit/0f6966520e03b54c8027a017c67404b5e189b051)), closes [#660](https://github.com/rando-id/rando.id/issues/660)

### CI

* **api:** add a deploy-preview-api label and let preview origins call the API ([#680](https://github.com/rando-id/rando.id/issues/680)) ([baf4107](https://github.com/rando-id/rando.id/commit/baf4107522e857cca069242cb2ccd76c8da57294)), references [#679](https://github.com/rando-id/rando.id/issues/679) [theholocron/holocron#3420](https://github.com/theholocron/holocron/issues/3420)
* **api:** run the Bruno collection against the PR's own API preview ([#684](https://github.com/rando-id/rando.id/issues/684)) ([a1b3797](https://github.com/rando-id/rando.id/commit/a1b3797af88a549b6376b214d4d9fe7ee127dca5)), references [#676](https://github.com/rando-id/rando.id/issues/676) [#679](https://github.com/rando-id/rando.id/issues/679) [#676](https://github.com/rando-id/rando.id/issues/676)
* **config:** exclude generated .snap files from the editorconfig check ([#683](https://github.com/rando-id/rando.id/issues/683)) ([2643bb5](https://github.com/rando-id/rando.id/commit/2643bb5624bed5293c210c9a828ec42bfa0aa1ed)), closes [#682](https://github.com/rando-id/rando.id/issues/682), references [#676](https://github.com/rando-id/rando.id/issues/676) [theholocron/holocron#3422](https://github.com/theholocron/holocron/issues/3422)
* **native:** 👷 bundle the native app in the build task ([#657](https://github.com/rando-id/rando.id/issues/657)) ([67e94cf](https://github.com/rando-id/rando.id/commit/67e94cf131947953edeadfd15d3c4edf1dc4d354)), closes [#653](https://github.com/rando-id/rando.id/issues/653) [#230](https://github.com/rando-id/rando.id/issues/230)

## [0.8.2](https://github.com/rando-id/rando.id/compare/v0.8.1...v0.8.2) (2026-12-22)

### Chores

* **config:** 🔧 declare the ruleset dismissalRestriction as off ([#654](https://github.com/rando-id/rando.id/issues/654)) ([15c8aa2](https://github.com/rando-id/rando.id/commit/15c8aa24bc42c25af3d4cd35100a6fdfed94d661)), closes [#536](https://github.com/rando-id/rando.id/issues/536)
* **deps:** ⬆️ bump Holocron to 6.29.3 and vercel-client to 2.18.1 ([#656](https://github.com/rando-id/rando.id/issues/656)) ([33ff2f7](https://github.com/rando-id/rando.id/commit/33ff2f7422b7940fbac1334f04b54af6c2bf03b6)), closes [#655](https://github.com/rando-id/rando.id/issues/655), references [theholocron/holocron#3414](https://github.com/theholocron/holocron/issues/3414) [#641](https://github.com/rando-id/rando.id/issues/641) [#641](https://github.com/rando-id/rando.id/issues/641)

## [0.8.1](https://github.com/rando-id/rando.id/compare/v0.8.0...v0.8.1) (2026-12-21)

### Bug Fixes

* **native:** 🐛 name the Babel config .cjs so expo export runs ([#653](https://github.com/rando-id/rando.id/issues/653)) ([5e3e98b](https://github.com/rando-id/rando.id/commit/5e3e98b5411a83a6a0f7e894f78e5d88877e8ef1)), closes [#636](https://github.com/rando-id/rando.id/issues/636)

### Chores

* **config:** 🔄 sync AGENTS.md with Holocron 6.29 (screenshots rule) ([#652](https://github.com/rando-id/rando.id/issues/652)) ([837c3d6](https://github.com/rando-id/rando.id/commit/837c3d6675ddfd306a9cb5f69d7988f1b62c3048)), references [#644](https://github.com/rando-id/rando.id/issues/644)

## [0.8.0](https://github.com/rando-id/rando.id/compare/v0.7.3...v0.8.0) (2026-12-21)

### Features

* **web:** 📸 first committed screenshots of the login, contacts and favorites pages ([#651](https://github.com/rando-id/rando.id/issues/651)) ([f1cb456](https://github.com/rando-id/rando.id/commit/f1cb456876700cd762e013002f0207678cdcf1df)), references [#644](https://github.com/rando-id/rando.id/issues/644)

## [0.7.3](https://github.com/rando-id/rando.id/compare/v0.7.2...v0.7.3) (2026-12-21)

### Chores

* **deps:** 🔗 bump Holocron to 6.29.1 for holocron screenshot ([#650](https://github.com/rando-id/rando.id/issues/650)) ([85ccaf2](https://github.com/rando-id/rando.id/commit/85ccaf2726180f6719a1db549eb27e51de69f38b)), references [theholocron/holocron#3407](https://github.com/theholocron/holocron/issues/3407) [#643](https://github.com/rando-id/rando.id/issues/643) [#644](https://github.com/rando-id/rando.id/issues/644)

## [0.7.2](https://github.com/rando-id/rando.id/compare/v0.7.1...v0.7.2) (2026-12-21)

### Bug Fixes

* **auth:** 🐛 pass signInUrl to clerkMiddleware so a signed-out visit reaches /login ([#649](https://github.com/rando-id/rando.id/issues/649)) ([9ca1039](https://github.com/rando-id/rando.id/commit/9ca103959a9d0e3dfa85f7e80bfc0e0b4ac3a581)), closes [#648](https://github.com/rando-id/rando.id/issues/648), references [#640](https://github.com/rando-id/rando.id/issues/640) [#640](https://github.com/rando-id/rando.id/issues/640)

## [0.7.1](https://github.com/rando-id/rando.id/compare/v0.7.0...v0.7.1) (2026-12-21)

### Bug Fixes

* **deploy:** 🐛 drop the postinstall typegen that broke the Vercel build ([#647](https://github.com/rando-id/rando.id/issues/647)) ([278e4b6](https://github.com/rando-id/rando.id/commit/278e4b6abf641a99024cc99fc925ef3d2b5d25dd)), closes [#646](https://github.com/rando-id/rando.id/issues/646), references [#640](https://github.com/rando-id/rando.id/issues/640) [#643](https://github.com/rando-id/rando.id/issues/643) [#643](https://github.com/rando-id/rando.id/issues/643)

## [0.7.0](https://github.com/rando-id/rando.id/compare/v0.6.1...v0.7.0) (2026-12-21)

### Features

* **dev:** ✨ screenshots of the web app's pages with holocron screenshot ([#645](https://github.com/rando-id/rando.id/issues/645)) ([4b242ed](https://github.com/rando-id/rando.id/commit/4b242ed5c0092ef12cea9f90415aadd94bae70d6)), closes [theholocron/holocron#3407](https://github.com/theholocron/holocron/issues/3407), references [Holocron#3401](https://github.com/Holocron/issues/3401) [#644](https://github.com/rando-id/rando.id/issues/644)

## [0.6.1](https://github.com/rando-id/rando.id/compare/v0.6.0...v0.6.1) (2026-12-21)

### Bug Fixes

* **dev:** 🐛 generate Next's type declarations on install ([#643](https://github.com/rando-id/rando.id/issues/643)) ([9502bf7](https://github.com/rando-id/rando.id/commit/9502bf7914ed17ee414cab8bb8715caaa8e534b2)), closes [#642](https://github.com/rando-id/rando.id/issues/642), references [#615](https://github.com/rando-id/rando.id/issues/615)

## [0.6.0](https://github.com/rando-id/rando.id/compare/v0.5.1...v0.6.0) (2026-12-21)

### Features

* **auth:** ✨ sign in on rando's own /login page, not Clerk's Account Portal ([#640](https://github.com/rando-id/rando.id/issues/640)) ([0d42faf](https://github.com/rando-id/rando.id/commit/0d42fafaf81abed278f8c4cd7c6a710f0deb4910)), closes [#639](https://github.com/rando-id/rando.id/issues/639)

### Chores

* 🔥 delete infrastructure/ and the hand-made main ruleset file ([#638](https://github.com/rando-id/rando.id/issues/638)) ([0c231a3](https://github.com/rando-id/rando.id/commit/0c231a30085ecb7141643c3687990c92cc8ae6ea)), closes [#637](https://github.com/rando-id/rando.id/issues/637)

## [0.5.1](https://github.com/rando-id/rando.id/compare/v0.5.0...v0.5.1) (2026-12-21)

### Chores

* **deps:** 🔗 move 11 more Dependabot alerts to patched releases ([#635](https://github.com/rando-id/rando.id/issues/635)) ([0d211ed](https://github.com/rando-id/rando.id/commit/0d211ed89e305a89c6c0a7fd28ff8033225b4502)), references [#619](https://github.com/rando-id/rando.id/issues/619) [#41](https://github.com/rando-id/rando.id/issues/41) [#165](https://github.com/rando-id/rando.id/issues/165) [#166](https://github.com/rando-id/rando.id/issues/166) [#241](https://github.com/rando-id/rando.id/issues/241) [#266](https://github.com/rando-id/rando.id/issues/266) [#268](https://github.com/rando-id/rando.id/issues/268) [#254](https://github.com/rando-id/rando.id/issues/254) [#311](https://github.com/rando-id/rando.id/issues/311) [#43](https://github.com/rando-id/rando.id/issues/43) [#12](https://github.com/rando-id/rando.id/issues/12) [#317](https://github.com/rando-id/rando.id/issues/317) [#199](https://github.com/rando-id/rando.id/issues/199) [#620](https://github.com/rando-id/rando.id/issues/620) [#620](https://github.com/rando-id/rando.id/issues/620) [#62](https://github.com/rando-id/rando.id/issues/62) [#129](https://github.com/rando-id/rando.id/issues/129) [#281](https://github.com/rando-id/rando.id/issues/281) [#282](https://github.com/rando-id/rando.id/issues/282) [#272](https://github.com/rando-id/rando.id/issues/272) [#620](https://github.com/rando-id/rando.id/issues/620)

## [0.5.0](https://github.com/rando-id/rando.id/compare/v0.4.1...v0.5.0) (2026-12-20)

### Features

* **admin:** ✨ read the signed-in user's email from Clerk when the token has no claim ([#634](https://github.com/rando-id/rando.id/issues/634)) ([af747aa](https://github.com/rando-id/rando.id/commit/af747aa2f5d7c9bb43efd9070a782bece2de0ab7)), references [#629](https://github.com/rando-id/rando.id/issues/629) [#629](https://github.com/rando-id/rando.id/issues/629)

## [0.4.1](https://github.com/rando-id/rando.id/compare/v0.4.0...v0.4.1) (2026-12-20)

### Chores

* **deps:** 🔗 bump Holocron to 6.27.1 and vercel-client to 2.16.0 ([#633](https://github.com/rando-id/rando.id/issues/633)) ([dab2b4d](https://github.com/rando-id/rando.id/commit/dab2b4dbd1ae6de2b1e65d0d11fc0be9bb9b6dc5)), references [#623](https://github.com/rando-id/rando.id/issues/623) [#597](https://github.com/rando-id/rando.id/issues/597)

## [0.4.0](https://github.com/rando-id/rando.id/compare/v0.3.1...v0.4.0) (2026-12-20)

### Features

* **dev:** ✨ start the local database and apply the schema in pnpm dev ([#632](https://github.com/rando-id/rando.id/issues/632)) ([282941c](https://github.com/rando-id/rando.id/commit/282941c07d112bbf0ccaa2ba076e359e7f31ca33)), references [#597](https://github.com/rando-id/rando.id/issues/597)

### Bug Fixes

* 🐛 log why the admin gate refuses a signed-in user ([#630](https://github.com/rando-id/rando.id/issues/630)) ([bb8563c](https://github.com/rando-id/rando.id/commit/bb8563cb63b25d7e0c22e94921cb1b2124b19411)), references [#627](https://github.com/rando-id/rando.id/issues/627) [#629](https://github.com/rando-id/rando.id/issues/629) [#629](https://github.com/rando-id/rando.id/issues/629) [#629](https://github.com/rando-id/rando.id/issues/629)

### Documentation

* 📝 correct the Cloudflare token comment and drop the last staging wording ([#631](https://github.com/rando-id/rando.id/issues/631)) ([cccda21](https://github.com/rando-id/rando.id/commit/cccda2178d666e06c8edfe939711047066161064)), references [#627](https://github.com/rando-id/rando.id/issues/627) [#597](https://github.com/rando-id/rando.id/issues/597) [#627](https://github.com/rando-id/rando.id/issues/627) [#597](https://github.com/rando-id/rando.id/issues/597)

## [0.3.1](https://github.com/rando-id/rando.id/compare/v0.3.0...v0.3.1) (2026-12-20)

### Bug Fixes

* 🐛 add the DNS records Clerk's production instance needs ([#627](https://github.com/rando-id/rando.id/issues/627)) ([2b8a0f6](https://github.com/rando-id/rando.id/commit/2b8a0f6b40d05c79e6edc8f779181a226b0d752e)), references [#623](https://github.com/rando-id/rando.id/issues/623) [#623](https://github.com/rando-id/rando.id/issues/623) [#597](https://github.com/rando-id/rando.id/issues/597)

## [0.3.0](https://github.com/rando-id/rando.id/compare/v0.2.1...v0.3.0) (2026-12-20)

### Features

* **deploy:** ✨ pass the preview zone's DNS token to the preview deploy and cleanup ([#626](https://github.com/rando-id/rando.id/issues/626)) ([bb71172](https://github.com/rando-id/rando.id/commit/bb711720e5a7d4a4293b3d0f20e9d39a386f5d68)), references [#622](https://github.com/rando-id/rando.id/issues/622) [#3389](https://github.com/rando-id/rando.id/issues/3389) [#3352](https://github.com/rando-id/rando.id/issues/3352)

## [0.2.1](https://github.com/rando-id/rando.id/compare/v0.2.0...v0.2.1) (2026-12-20)

### Bug Fixes

* 🐛 pin the apps to Node 22 on Vercel ([#625](https://github.com/rando-id/rando.id/issues/625)) ([3f57752](https://github.com/rando-id/rando.id/commit/3f577529bacf5a73591a50cd26e82647e5453ec2)), references [#624](https://github.com/rando-id/rando.id/issues/624) [#623](https://github.com/rando-id/rando.id/issues/623) [#597](https://github.com/rando-id/rando.id/issues/597) [#624](https://github.com/rando-id/rando.id/issues/624) [#623](https://github.com/rando-id/rando.id/issues/623) [#624](https://github.com/rando-id/rando.id/issues/624)

## [0.2.0](https://github.com/rando-id/rando.id/compare/v0.1.9...v0.2.0) (2026-12-20)

### Features

* **deploy:** ✨ give each pull request's preview its own host ([#621](https://github.com/rando-id/rando.id/issues/621)) ([717c49a](https://github.com/rando-id/rando.id/commit/717c49a18ccc74c5333b3016a074d5014a03ea0d)), references [#3352](https://github.com/rando-id/rando.id/issues/3352)

## [0.1.9](https://github.com/rando-id/rando.id/compare/v0.1.8...v0.1.9) (2026-12-20)

### Documentation

* 📝 retire the specs of the old rando tooling ([#618](https://github.com/rando-id/rando.id/issues/618)) ([8ad4c39](https://github.com/rando-id/rando.id/commit/8ad4c39c596e6003423491c552faa10823ae9313)), closes [#617](https://github.com/rando-id/rando.id/issues/617) [#206](https://github.com/rando-id/rando.id/issues/206) [#235](https://github.com/rando-id/rando.id/issues/235) [#241](https://github.com/rando-id/rando.id/issues/241) [#242](https://github.com/rando-id/rando.id/issues/242) [#244](https://github.com/rando-id/rando.id/issues/244) [#245](https://github.com/rando-id/rando.id/issues/245), references [#597](https://github.com/rando-id/rando.id/issues/597) [#617](https://github.com/rando-id/rando.id/issues/617) [#609](https://github.com/rando-id/rando.id/issues/609) [#597](https://github.com/rando-id/rando.id/issues/597) [#206](https://github.com/rando-id/rando.id/issues/206) [#235](https://github.com/rando-id/rando.id/issues/235) [#241](https://github.com/rando-id/rando.id/issues/241) [#242](https://github.com/rando-id/rando.id/issues/242) [#244](https://github.com/rando-id/rando.id/issues/244) [#245](https://github.com/rando-id/rando.id/issues/245) [#243](https://github.com/rando-id/rando.id/issues/243) [#243](https://github.com/rando-id/rando.id/issues/243) [#597](https://github.com/rando-id/rando.id/issues/597)
* 📝 rewrite CONTRIBUTING.md and bring README and AGENTS.md up to date ([#617](https://github.com/rando-id/rando.id/issues/617)) ([3b88f5c](https://github.com/rando-id/rando.id/commit/3b88f5cb38b345215263b8205cc0e74e0bf835d5)), references [#597](https://github.com/rando-id/rando.id/issues/597) [#616](https://github.com/rando-id/rando.id/issues/616) [#597](https://github.com/rando-id/rando.id/issues/597)
* 📝 rewrite MAINTAINING.md for how Rando deploys now ([#616](https://github.com/rando-id/rando.id/issues/616)) ([467fb6c](https://github.com/rando-id/rando.id/commit/467fb6c8583971c69f6b139aa21b2b483f515b14)), references [#597](https://github.com/rando-id/rando.id/issues/597) [#608](https://github.com/rando-id/rando.id/issues/608) [#611](https://github.com/rando-id/rando.id/issues/611) [#612](https://github.com/rando-id/rando.id/issues/612) [#597](https://github.com/rando-id/rando.id/issues/597)

### Chores

* 🔧 drop the staging leftovers from config and workflows ([#614](https://github.com/rando-id/rando.id/issues/614)) ([0c3e805](https://github.com/rando-id/rando.id/commit/0c3e805b6ed376d131d373a9221bdd7de61ca056)), references [#597](https://github.com/rando-id/rando.id/issues/597) [#588](https://github.com/rando-id/rando.id/issues/588) [#602](https://github.com/rando-id/rando.id/issues/602) [#597](https://github.com/rando-id/rando.id/issues/597)
* 🔧 stop tracking next-env.d.ts ([#615](https://github.com/rando-id/rando.id/issues/615)) ([7e50ab0](https://github.com/rando-id/rando.id/commit/7e50ab0c4b746e14c5a3135d39a12e0f059d3dd5)), references [#597](https://github.com/rando-id/rando.id/issues/597) [#597](https://github.com/rando-id/rando.id/issues/597)
* **deps:** 🔗 move the vulnerable transitive dependencies to their patched releases ([#619](https://github.com/rando-id/rando.id/issues/619)) ([5339b9e](https://github.com/rando-id/rando.id/commit/5339b9e16aacfe936452031a375ddc681eafc72f)), references [#597](https://github.com/rando-id/rando.id/issues/597) [#571](https://github.com/rando-id/rando.id/issues/571) [#620](https://github.com/rando-id/rando.id/issues/620) [#597](https://github.com/rando-id/rando.id/issues/597)

## [0.1.8](https://github.com/rando-id/rando.id/compare/v0.1.7...v0.1.8) (2026-12-19)

### Bug Fixes

* **db:** 🐛 commit the baseline migration the journal names ([#612](https://github.com/rando-id/rando.id/issues/612)) ([e263f65](https://github.com/rando-id/rando.id/commit/e263f654b9023915e2155d52caff62e6127c0f0d)), references [#470](https://github.com/rando-id/rando.id/issues/470)

### CI

* 👷 migrate the database before the API deploys ([#611](https://github.com/rando-id/rando.id/issues/611)) ([39f7cd6](https://github.com/rando-id/rando.id/commit/39f7cd6e5fb4046e5cab8eaebdb9426bafc7b9ea)), references [#612](https://github.com/rando-id/rando.id/issues/612) [#3383](https://github.com/rando-id/rando.id/issues/3383) [#470](https://github.com/rando-id/rando.id/issues/470)

## [0.1.7](https://github.com/rando-id/rando.id/compare/v0.1.6...v0.1.7) (2026-12-19)

### Refactoring

* ♻️ delete rando.config.json and the schema that described it ([#609](https://github.com/rando-id/rando.id/issues/609)) ([0bf15c9](https://github.com/rando-id/rando.id/commit/0bf15c9f81d7aa42a2726d24f54c5bf255d18880)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#597](https://github.com/rando-id/rando.id/issues/597) [#608](https://github.com/rando-id/rando.id/issues/608) [#608](https://github.com/rando-id/rando.id/issues/608) [#597](https://github.com/rando-id/rando.id/issues/597)
* ♻️ slim the rando CLI to sync db, copy db, create users and enable extension ([#608](https://github.com/rando-id/rando.id/issues/608)) ([9eba384](https://github.com/rando-id/rando.id/commit/9eba384899d513dfee84f10f85531be8af01dcb0)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#597](https://github.com/rando-id/rando.id/issues/597) [#597](https://github.com/rando-id/rando.id/issues/597)

### Chores

* 🔧 add .humans/setup.sh and replace scripts/bootstrap ([#607](https://github.com/rando-id/rando.id/issues/607)) ([3207e73](https://github.com/rando-id/rando.id/commit/3207e736322d49509d75f9b845c63c03d213ac74)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#597](https://github.com/rando-id/rando.id/issues/597) [#597](https://github.com/rando-id/rando.id/issues/597)

## [0.1.6](https://github.com/rando-id/rando.id/compare/v0.1.5...v0.1.6) (2026-12-19)

### Bug Fixes

* **api:** 🐛 log the cause of a failed webhook database write ([#606](https://github.com/rando-id/rando.id/issues/606)) ([87bb013](https://github.com/rando-id/rando.id/commit/87bb01337d5a8e651dbeeb660ab81a813fe0da0b)), references [#470](https://github.com/rando-id/rando.id/issues/470)

### Chores

* 🔥 remove the dead rando callers ([#604](https://github.com/rando-id/rando.id/issues/604)) ([28dea95](https://github.com/rando-id/rando.id/commit/28dea9548518b025364f25cfaa34f4bd5b92e2e5)), references [#597](https://github.com/rando-id/rando.id/issues/597) [#470](https://github.com/rando-id/rando.id/issues/470) [#470](https://github.com/rando-id/rando.id/issues/470)

## [0.1.5](https://github.com/rando-id/rando.id/compare/v0.1.4...v0.1.5) (2026-12-19)

### Refactoring

* ♻️ move the rando CLI to a top-level cli/ ([#605](https://github.com/rando-id/rando.id/issues/605)) ([03275f6](https://github.com/rando-id/rando.id/commit/03275f668ef473ae042cb02ea9f0579ea1591253)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#597](https://github.com/rando-id/rando.id/issues/597)

### Chores

* **config:** 🔧 doctor expects only HOLOCRON_OP_SERVICE_ACCOUNT_TOKEN ([#603](https://github.com/rando-id/rando.id/issues/603)) ([3d313fe](https://github.com/rando-id/rando.id/commit/3d313fec4231ff40a8d1c5c84f22ee4f0a1875d9)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#597](https://github.com/rando-id/rando.id/issues/597)

### CI

* 👷 🔥 remove the staging and production deploy workflows ([#588](https://github.com/rando-id/rando.id/issues/588)) ([5cd1b00](https://github.com/rando-id/rando.id/commit/5cd1b0079369c229c02d398e3b70c0af40ec3089)), closes [#587](https://github.com/rando-id/rando.id/issues/587), references [#470](https://github.com/rando-id/rando.id/issues/470)
* 👷 name the 1Password Environment in every op-env use ([#602](https://github.com/rando-id/rando.id/issues/602)) ([3a8f968](https://github.com/rando-id/rando.id/commit/3a8f968b82878416feef9951da2d17de09b6d138)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#599](https://github.com/rando-id/rando.id/issues/599)
* 👷 replace Postman with Bruno for the API integration tests ([#599](https://github.com/rando-id/rando.id/issues/599)) ([a869a4e](https://github.com/rando-id/rando.id/commit/a869a4eef2dd2a9eb648c5fd1c03f5d03190c173)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#595](https://github.com/rando-id/rando.id/issues/595) [#595](https://github.com/rando-id/rando.id/issues/595)

## [0.1.4](https://github.com/rando-id/rando.id/compare/v0.1.3...v0.1.4) (2026-12-19)

### Bug Fixes

* **api:** 🐛 read the Clerk webhook payload from the verified body ([#601](https://github.com/rando-id/rando.id/issues/601)) ([d597ab9](https://github.com/rando-id/rando.id/commit/d597ab994235ba5c44b5542c2c21beae53d9785b)), references [#470](https://github.com/rando-id/rando.id/issues/470)

## [0.1.3](https://github.com/rando-id/rando.id/compare/v0.1.2...v0.1.3) (2026-12-19)

### Bug Fixes

* **ci:** 🔒 mask the 1Password Environment values before they reach GITHUB_ENV ([#600](https://github.com/rando-id/rando.id/issues/600)) ([a92a978](https://github.com/rando-id/rando.id/commit/a92a978cb002e67d164348c34380a4c2920afff5)), references [#470](https://github.com/rando-id/rando.id/issues/470)

## [0.1.2](https://github.com/rando-id/rando.id/compare/v0.1.1...v0.1.2) (2026-12-19)

### Bug Fixes

* **deploy:** 🐛 drop the turbo-ignore ignoreCommand from the apps ([#598](https://github.com/rando-id/rando.id/issues/598)) ([0436cb5](https://github.com/rando-id/rando.id/commit/0436cb5d452bd16fdc509cf3bdefbdb9a3b0d879)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#597](https://github.com/rando-id/rando.id/issues/597) [#594](https://github.com/rando-id/rando.id/issues/594) [#588](https://github.com/rando-id/rando.id/issues/588)

### CI

* 👷 🌐 add the Cloudflare dns provider to the app configs ([#587](https://github.com/rando-id/rando.id/issues/587)) ([af4eb43](https://github.com/rando-id/rando.id/commit/af4eb43add7d51299787a29ea7ab10418e3b177b)), references [#470](https://github.com/rando-id/rando.id/issues/470)
* 👷 🌐 serve the main preview hosts from a preview branch ([#592](https://github.com/rando-id/rando.id/issues/592)) ([a855035](https://github.com/rando-id/rando.id/commit/a85503584a8ab6f9328dcfad8713cdb0b7229da0)), references [#470](https://github.com/rando-id/rando.id/issues/470) [theholocron/holocron#3378](https://github.com/theholocron/holocron/issues/3378) [#591](https://github.com/rando-id/rando.id/issues/591)
* 👷 inline the per-app pull request preview workflows ([#590](https://github.com/rando-id/rando.id/issues/590)) ([d2ee172](https://github.com/rando-id/rando.id/commit/d2ee17243a5c717c680116eee5a54319dafc521c)), references [#470](https://github.com/rando-id/rando.id/issues/470) [#3375](https://github.com/rando-id/rando.id/issues/3375) [#580](https://github.com/rando-id/rando.id/issues/580) [#587](https://github.com/rando-id/rando.id/issues/587) [#588](https://github.com/rando-id/rando.id/issues/588)
* 👷 read the preview 1Password Environment with its own service account ([#595](https://github.com/rando-id/rando.id/issues/595)) ([6c49fd4](https://github.com/rando-id/rando.id/commit/6c49fd43c30b3c541f4d09c1f2a4fdac9977c663)), references [#470](https://github.com/rando-id/rando.id/issues/470)
* 👷 run the integration tests against the main preview host ([#594](https://github.com/rando-id/rando.id/issues/594)) ([35aedea](https://github.com/rando-id/rando.id/commit/35aedea3aa268b6fef5c8c2eb4bf2235b396308f)), references [#470](https://github.com/rando-id/rando.id/issues/470)

## [0.1.1](https://github.com/rando-id/rando.id/compare/v0.1.0...v0.1.1) (2026-12-18)

### Chores

* **deps:** bump github/codeql-action/upload-sarif from 4.39.6 to 4.39.7 in the all-actions group ([#576](https://github.com/rando-id/rando.id/issues/576)) ([ef853ea](https://github.com/rando-id/rando.id/commit/ef853ea384533931aef6fc41127703d3f2d72272))

### CI

* **deploy:** 👷 add deploy-app and deploy-main beside the old deploy workflows ([#578](https://github.com/rando-id/rando.id/issues/578)) ([28aecee](https://github.com/rando-id/rando.id/commit/28aeceea2b5008a922209246c0958ee9d9dc4e72)), closes [#577](https://github.com/rando-id/rando.id/issues/577)
* **deploy:** 👷 give the preview of main stable hosts through branchDomains ([#582](https://github.com/rando-id/rando.id/issues/582)) ([a697819](https://github.com/rando-id/rando.id/commit/a697819c1858d44208468288b356706469106c4a)), closes [#581](https://github.com/rando-id/rando.id/issues/581), references [#3364](https://github.com/rando-id/rando.id/issues/3364)
* **deploy:** 👷 inline the release and deploy workflows so Environment secrets reach them ([#586](https://github.com/rando-id/rando.id/issues/586)) ([0c387cc](https://github.com/rando-id/rando.id/commit/0c387cc25f6a80ea6bb98b92301c6bef56f3212d)), closes [#585](https://github.com/rando-id/rando.id/issues/585), references [#3368](https://github.com/rando-id/rando.id/issues/3368) [#3370](https://github.com/rando-id/rando.id/issues/3370) [#3371](https://github.com/rando-id/rando.id/issues/3371) [#580](https://github.com/rando-id/rando.id/issues/580)
* **deploy:** 👷 replace deploy-preview.yml with Holocron's deploy-preview per app ([#580](https://github.com/rando-id/rando.id/issues/580)) ([6fe8630](https://github.com/rando-id/rando.id/commit/6fe8630cda2ef623f6c256e2c6a84a7736c931cd)), closes [#579](https://github.com/rando-id/rando.id/issues/579), references [#3352](https://github.com/rando-id/rando.id/issues/3352)
* **release:** 👷 release from main with semantic-release, like Holocron ([#573](https://github.com/rando-id/rando.id/issues/573)) ([99b8b7c](https://github.com/rando-id/rando.id/commit/99b8b7ca11ccffb8edd82794007661d8a5ffedb9)), closes [#572](https://github.com/rando-id/rando.id/issues/572)
