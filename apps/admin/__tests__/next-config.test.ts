import { describe, expect, it } from 'vitest'
import config from '../next.config'

describe('admin next config', () => {
  it('applies the hardening headers to every route, with geolocation off', async () => {
    const rules = await config.headers?.()
    expect(rules).toHaveLength(1)
    expect(rules?.[0]?.source).toBe('/(.*)')
    const headers = Object.fromEntries((rules?.[0]?.headers ?? []).map((h) => [h.key, h.value]))
    expect(headers).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    })
  })

  it('transpiles the workspace packages it imports', () => {
    expect(config.transpilePackages).toContain('@rando/brand')
    expect(config.reactStrictMode).toBe(true)
  })
})
