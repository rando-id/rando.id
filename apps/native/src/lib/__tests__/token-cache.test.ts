import { beforeEach, describe, expect, it, vi } from 'vitest'

const getItemAsync = vi.fn()
const setItemAsync = vi.fn()
vi.mock('expo-secure-store', () => ({
  getItemAsync: (...a: unknown[]) => getItemAsync(...a),
  setItemAsync: (...a: unknown[]) => setItemAsync(...a),
}))

import { tokenCache } from '../token-cache'

describe('tokenCache', () => {
  beforeEach(() => {
    getItemAsync.mockReset()
    setItemAsync.mockReset()
  })

  it('reads a token from secure storage', async () => {
    getItemAsync.mockResolvedValue('jwt')
    expect(await tokenCache.getToken('__clerk_client_jwt')).toBe('jwt')
    expect(getItemAsync).toHaveBeenCalledWith('__clerk_client_jwt')
  })

  it('returns null when secure storage throws', async () => {
    getItemAsync.mockRejectedValue(new Error('keychain locked'))
    expect(await tokenCache.getToken('k')).toBeNull()
  })

  it('writes a token to secure storage', async () => {
    setItemAsync.mockResolvedValue(undefined)
    await tokenCache.saveToken('k', 'v')
    expect(setItemAsync).toHaveBeenCalledWith('k', 'v')
  })

  it('swallows a failed write', async () => {
    setItemAsync.mockRejectedValue(new Error('full'))
    await expect(tokenCache.saveToken('k', 'v')).resolves.toBeUndefined()
  })
})
