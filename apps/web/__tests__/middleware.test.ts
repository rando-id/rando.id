import { beforeEach, describe, expect, it, vi } from 'vitest'

type Auth = { protect: () => Promise<void> }
type Handler = (auth: Auth, req: { url: string }) => Promise<void>

// Clerk is the boundary: clerkMiddleware returns the handler so the
// route policy runs as written; the matcher is a regex stand-in with the
// same contract.
vi.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware: (handler: Handler) => handler,
  createRouteMatcher: (patterns: string[]) => (req: { url: string }) =>
    patterns.some((p) => new RegExp(`^${p}$`).test(new URL(req.url).pathname)),
}))

import middleware, { config } from '../middleware'

const handler = middleware as unknown as Handler
const protect = vi.fn(async () => {})
const run = (path: string) => handler({ protect }, { url: `https://rando.test${path}` })

beforeEach(() => protect.mockClear())

describe('web middleware', () => {
  it.each(['/', '/sign-in', '/sign-in/sso-callback', '/sign-up', '/sign-up/verify'])(
    'leaves %s public',
    async (path) => {
      await run(path)
      expect(protect).not.toHaveBeenCalled()
    },
  )

  it.each(['/contacts', '/contacts/new', '/lists/abc', '/favorites'])(
    'requires a session for %s',
    async (path) => {
      await run(path)
      expect(protect).toHaveBeenCalledOnce()
    },
  )

  it('skips static assets and covers api routes in its matcher', () => {
    expect(config.matcher).toEqual(['/((?!_next|.*\\..*).*)', '/(api|trpc)(.*)'])
  })
})
