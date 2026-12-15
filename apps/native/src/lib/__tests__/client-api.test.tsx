import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getToken = vi.fn()
const useAuth = vi.fn()
const createApiClient = vi.fn()
vi.mock('@clerk/clerk-expo', () => ({ useAuth: () => useAuth() }))
vi.mock('@rando/api-client', () => ({
  createApiClient: (...a: unknown[]) => createApiClient(...a),
}))

describe('useApiClient', () => {
  beforeEach(() => {
    vi.resetModules()
    getToken.mockReset().mockResolvedValue('tok')
    useAuth.mockReset().mockReturnValue({ getToken })
    createApiClient.mockReset().mockImplementation(() => ({ id: Symbol('client') }))
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('points at localhost:4000 by default and forwards Clerk tokens', async () => {
    vi.stubEnv('EXPO_PUBLIC_RANDO_API_URL', '')
    delete process.env.EXPO_PUBLIC_RANDO_API_URL
    const { useApiClient } = await import('../client-api')
    renderHook(() => useApiClient())
    const opts = createApiClient.mock.calls[0]?.[0] as {
      baseUrl: string
      getToken: () => Promise<string | null>
    }
    expect(opts.baseUrl).toBe('http://localhost:4000')
    expect(await opts.getToken()).toBe('tok')
  })

  it('uses EXPO_PUBLIC_RANDO_API_URL when set', async () => {
    vi.stubEnv('EXPO_PUBLIC_RANDO_API_URL', 'https://api.rando.id')
    const { useApiClient } = await import('../client-api')
    renderHook(() => useApiClient())
    expect((createApiClient.mock.calls[0]?.[0] as { baseUrl: string }).baseUrl).toBe(
      'https://api.rando.id',
    )
  })

  it('keeps one client while getToken is stable and rebuilds when it changes', async () => {
    const { useApiClient } = await import('../client-api')
    const { result, rerender } = renderHook(() => useApiClient())
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
    expect(createApiClient).toHaveBeenCalledTimes(1)
    useAuth.mockReturnValue({ getToken: vi.fn() })
    rerender()
    expect(result.current).not.toBe(first)
    expect(createApiClient).toHaveBeenCalledTimes(2)
  })
})
