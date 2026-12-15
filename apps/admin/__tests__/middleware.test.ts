import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Auth = {
  (): Promise<{ userId: string | null; sessionClaims?: Record<string, unknown> }>
  protect: () => Promise<void>
}
type Handler = (auth: Auth, req: { url: string }) => Promise<Response | undefined>

// The Clerk boundary is replaced: clerkMiddleware hands back the handler
// so the gate's own logic runs unmodified. The route matcher is a small
// regex stand-in with the same contract (pattern list in, predicate out).
vi.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware: (handler: Handler) => handler,
  createRouteMatcher: (patterns: string[]) => (req: { url: string }) =>
    patterns.some((p) => new RegExp(`^${p}$`).test(new URL(req.url).pathname)),
}))

function makeAuth(session: { userId: string | null; sessionClaims?: Record<string, unknown> }) {
  const protect = vi.fn(async () => {})
  const auth = Object.assign(async () => session, { protect }) as Auth
  return { auth, protect }
}

const req = (path: string) => ({ url: `https://admin.test${path}` })

let handler: Handler
beforeEach(async () => {
  vi.resetModules()
  handler = (await import('../middleware')).default as unknown as Handler
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('admin middleware', () => {
  it('lets the sign-in route through without checking the session', async () => {
    const { auth, protect } = makeAuth({ userId: null })
    expect(await handler(auth, req('/sign-in/factor-one'))).toBeUndefined()
    expect(protect).not.toHaveBeenCalled()
  })

  it('sends a signed-out visitor to Clerk', async () => {
    const { auth, protect } = makeAuth({ userId: null })
    expect(await handler(auth, req('/'))).toBeUndefined()
    expect(protect).toHaveBeenCalledOnce()
  })

  it('rejects a signed-in user when no allowlist is configured', async () => {
    vi.stubEnv('ADMIN_ALLOWED_EMAILS', '')
    const { auth } = makeAuth({ userId: 'u', sessionClaims: { email: 'a@x.com' } })
    const res = await handler(auth, req('/'))
    expect(res?.status).toBe(403)
    expect(await res?.json()).toEqual({ error: 'forbidden' })
  })

  it('rejects a signed-in user whose session has no email', async () => {
    vi.stubEnv('ADMIN_ALLOWED_EMAILS', 'a@x.com')
    const { auth } = makeAuth({ userId: 'u' })
    expect((await handler(auth, req('/')))?.status).toBe(403)
  })

  it('rejects an email that is not on the allowlist', async () => {
    vi.stubEnv('ADMIN_ALLOWED_EMAILS', 'a@x.com, b@x.com')
    const { auth } = makeAuth({ userId: 'u', sessionClaims: { email: 'c@x.com' } })
    expect((await handler(auth, req('/')))?.status).toBe(403)
  })

  it('admits an allowlisted email regardless of case and spacing', async () => {
    vi.stubEnv('ADMIN_ALLOWED_EMAILS', ' A@X.com ,b@x.com,')
    const { auth } = makeAuth({ userId: 'u', sessionClaims: { email: 'a@X.COM' } })
    expect(await handler(auth, req('/'))).toBeUndefined()
  })

  it('treats an unset allowlist as empty', async () => {
    delete process.env.ADMIN_ALLOWED_EMAILS
    const { auth } = makeAuth({ userId: 'u', sessionClaims: { email: 'a@x.com' } })
    expect((await handler(auth, req('/')))?.status).toBe(403)
  })

  it('exports a matcher that skips static assets and covers api routes', async () => {
    const { config } = await import('../middleware')
    expect(config.matcher).toEqual(['/((?!_next|.*\\..*).*)', '/(api|trpc)(.*)'])
  })
})
