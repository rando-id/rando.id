import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { fixtureUser } from '../fixtures'
import * as fixturesBarrel from '../fixtures'
import { handlers } from '../handlers'
import * as handlersBarrel from '../handlers'
import * as entry from '../index'

describe('@rando/testing fixtures', () => {
  it('provides a stable free-tier user', () => {
    expect(fixtureUser).toEqual({
      id: '00000000-0000-0000-0000-000000000001',
      displayName: 'Test User',
      subscriptionTier: 'free',
    })
  })

  it('is re-exported from the entry points', () => {
    expect(fixturesBarrel.fixtureUser).toBe(fixtureUser)
    expect(entry.fixtureUser).toBe(fixtureUser)
  })
})

describe('@rando/testing handlers', () => {
  const server = setupServer(...handlers)
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())

  it('answers the health endpoint on any origin', async () => {
    for (const origin of ['http://localhost:4000', 'https://api.rando.id']) {
      const res = await fetch(`${origin}/v1/health`)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true })
    }
  })

  it('is re-exported from the entry points', () => {
    expect(handlersBarrel.handlers).toBe(handlers)
    expect(entry.handlers).toBe(handlers)
  })
})
