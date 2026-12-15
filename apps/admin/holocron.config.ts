import { defineConfig } from '@theholocron/cli'

// The admin app's own Holocron config (epic #470, step #475); see `apps/api/holocron.config.ts` for the arrangement.
// `deploy` names this app's `.env.example` keys.
const keys = [
  'NEXT_PUBLIC_RANDO_API_URL',
  'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'CLERK_SECRET_KEY',
  'ADMIN_ALLOWED_EMAILS',
]

export default defineConfig({
  repo: {
    secrets: {
      deploy: [
        { layer: 'prod', keys },
        { layer: 'preview', keys },
      ],
    },
  },
  providers: {
    // The Vercel project is `rando-admin`, named by `project` because the app's folder is `admin`, and its production
    // host is `admin.rando.id`. Its `staging-admin.rando-id.dev` host stays with `rando deploy`.
    deployment: [
      'vercel',
      { teamId: 'team_3Wcj4noSXN4b5ua9KleHrnV1', project: 'rando-admin', domain: 'admin.rando.id' },
    ],
  },
})
