import { defineConfig } from '@theholocron/cli'
import { compose, withCapabilities } from '@theholocron/cli/presets'

const { withMonorepo, withNode, withTypecheck } = withCapabilities

// Rando on Holocron, step 1 (epic #470, step #471): this file says what `rando.config.json` says, in Holocron's terms,
// and changes nothing that runs. `pnpm rando ...`, the workflows and the deploys are untouched; each later step
// replaces one of them and this file grows with it (#472 conventions, #473 CI, #474 secrets, #475 deploy, #476 the
// deletions). `rando.config.json` stays until step 6.
//
// The preset gives the GitHub source, CI and issues providers (Rando's `status:in-progress` and `status:in-review`
// labels are the ones it already names), strict protection on `main`, and the standard task set. The tasks are left
// as the preset has them until step 3 decides which workflow each one replaces.
const preset = compose(withNode(), withTypecheck(), withMonorepo())

export default defineConfig({
  ...preset,
  // Step 3 (#473): the tasks Holocron generates a workflow for. The preset's standard set is not taken whole: it
  // brings a dozen checks (the lint leaves, secret scan, CodeQL, the stale and label bots, the notifications) that
  // Rando either already has in its own workflows or has no Sentinel App or organization secrets for. A task is added
  // here when its workflow is replaced, one at a time; every other workflow is `# HAND-MAINTAINED` until then.
  //   - `typecheck`: replaces `typecheck.yml` (every workspace's `tsc --noEmit`, only when code changed: `affected`).
  //   - `build`, `test:unit`, `lint:code`: listed with `ci: false` only so `turbo.json`, which Holocron generates from this
  //     list, keeps their entries. No workflow, required check or `package.json` script is added for them: the existing
  //     workflows and scripts stay as they are until their own steps. The apps' own `turbo.json` (`extends: ["//"]`)
  //     adds what the generated root cannot say: the build's env list, `dev`, and a `test:unit` that does not wait
  //     for the app's own build (Holocron's default does; the unit tests need no build and no Clerk keys).
  tasks: [
    { name: 'typecheck', required: true, with: { affected: true } },
    { name: 'build', ci: false },
    { name: 'test:unit', ci: false },
    { name: 'lint:code', ci: false },
  ],
  // The Discord post of failed runs and deploys (`platform.notifications.yml`) needs the organization's webhook
  // secrets, which Rando has none of; it is not generated.
  notifications: { workflow: false },
  // Step 4 (#474, corrected in #488): the layers are `dev` (the standard development values), `local` (one person's
  // overrides, read first), `ci`, `preview` and `prod`, each the 1Password Environment
  // `rando-id/rando.id - <layer>` (`.github/MAINTAINING.md`, "1Password Environments"). `OP_SERVICE_ACCOUNT_TOKEN` is
  // the one GitHub secret the workflows read, set by hand: it is how they reach 1Password, so no sync can write it.
  doctor: { manualSecrets: ['OP_SERVICE_ACCOUNT_TOKEN'] },
  description: 'Rando.id — location-based contacts app',
  homepage: 'https://rando.id',
  repo: {
    ...preset.repo,
    name: 'rando-id/rando.id',
    defaultBranch: 'main',
    topics: ['nextjs', 'expo', 'react-native', 'turborepo', 'typescript'],
  },
  providers: {
    ...preset.providers,
    // Tokens come from the 1Password Environment `rando-id/rando.id - <layer>`, derived from the git remote and the
    // layer (step 4 makes the Environments), ahead of the keyring. `ci` is the layer `sync secrets` reads for the
    // Actions secrets.
    credentials: ['1password'],
    vault: ['1password', { layer: 'ci' }],
    secrets: 'github',
    // `rando.config.json`: `dns.kind` and `tunnel.kind` are `cloudflare`, the tunnel is named `rando-dev`.
    dns: 'cloudflare',
    tunnels: 'cloudflare',
    // The app signs in with Clerk. `db` is Neon, managed through Vercel, but the Neon plugin needs the project's
    // `projectId`, which `rando.config.json` does not hold, so `storage` is added in step 5 with it.
    auth: 'clerk',
    // `testing.api` is Postman, in the same workspace `rando api postman sync` writes to.
    tooling: ['postman', { workspaceId: '92182519-b2a9-4ca4-8997-2b250fd1cd47' }],
  },
  agent: 'claude',
})
