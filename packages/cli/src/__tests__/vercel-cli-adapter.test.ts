import type { spawnSync } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import { VercelCliAdapter } from '../adapters/vercel-cli'
import { ProviderApiError } from '../domain/errors'

type SpawnResult = ReturnType<typeof spawnSync>

function fakeSpawn(result: Partial<SpawnResult>) {
  const fn = vi.fn((..._args: unknown[]) => result as SpawnResult)
  return fn as unknown as typeof spawnSync & typeof fn
}

const input = { name: 'db', plan: 'free', envs: ['production', 'preview'] } as const

describe('VercelCliAdapter.installNeon', () => {
  it('passes name, plan, envs, token and scope as args', async () => {
    const spawn = fakeSpawn({ status: 0 })
    const adapter = new VercelCliAdapter({ spawn, binary: 'vc', token: 'tok', scope: 'team' })
    await adapter.installNeon(input)
    expect(spawn.mock.calls[0]?.[0]).toBe('vc')
    expect(spawn.mock.calls[0]?.[1]).toEqual([
      'install',
      'neon',
      '--name',
      'db',
      '--plan',
      'free',
      '-e',
      'production',
      '-e',
      'preview',
      '--token',
      'tok',
      '--scope',
      'team',
    ])
  })

  it('omits token and scope when unset and defaults the binary to vercel', async () => {
    const spawn = fakeSpawn({ status: 0 })
    await new VercelCliAdapter({ spawn }).installNeon(input)
    expect(spawn.mock.calls[0]?.[0]).toBe('vercel')
    const args = spawn.mock.calls[0]?.[1] as string[]
    expect(args).not.toContain('--token')
    expect(args).not.toContain('--scope')
  })

  it('wraps a spawn error', async () => {
    const spawn = fakeSpawn({ error: new Error('ENOENT') })
    const err = await new VercelCliAdapter({ spawn }).installNeon(input).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ProviderApiError)
    expect((err as ProviderApiError).status).toBe(0)
    expect((err as ProviderApiError).body).toMatch(/ENOENT/)
  })

  it('reports stderr on a non-zero exit', async () => {
    const spawn = fakeSpawn({ status: 3, stderr: ' boom \n', stdout: '' })
    const err = await new VercelCliAdapter({ spawn }).installNeon(input).catch((e: unknown) => e)
    expect((err as ProviderApiError).status).toBe(3)
    expect((err as ProviderApiError).body).toMatch(/boom/)
  })

  it('falls back to stdout, then to a placeholder', async () => {
    const a = await new VercelCliAdapter({
      spawn: fakeSpawn({ status: 1, stderr: '', stdout: 'out' }),
    })
      .installNeon(input)
      .catch((e: unknown) => e)
    expect((a as ProviderApiError).body).toMatch(/out/)
    const b = await new VercelCliAdapter({ spawn: fakeSpawn({ status: null }) })
      .installNeon(input)
      .catch((e: unknown) => e)
    expect((b as ProviderApiError).status).toBe(1)
    expect((b as ProviderApiError).body).toMatch(/\(no output\)/)
  })
})
